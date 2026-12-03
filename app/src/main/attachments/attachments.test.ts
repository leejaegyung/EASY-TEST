import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import type { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../db/database'
import { ItemRepository } from '../repo/itemRepository'
import { DomainError } from '../repo/errors'
import { AttachmentStore, sanitizeFileName } from './attachmentStore'
import { AttachmentService } from './attachmentService'
import { parseAttachment, screenshotName } from '../../shared/attachments'

const ID = '20261203-sjs-4f2a'
const bytes = (s: string): Uint8Array => new TextEncoder().encode(s)
// 1x1 PNG
const PNG = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  ),
  (c) => c.charCodeAt(0)
)

let dir: string
let store: AttachmentStore
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'mailqa-att-'))
  store = new AttachmentStore(join(dir, 'attachments'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const codeOf = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    if (e instanceof DomainError) return e.error.code
    throw e
  }
  return 'ok'
}

describe('sanitizeFileName', () => {
  it.each([
    ['../../evil.txt', 'evil.txt'],
    ['C:\\Windows\\system.ini', 'system.ini'],
    ['a<b>c:d"e|f?g*.log', 'a_b_c_d_e_f_g_.log'],
    ['CON.txt', '_CON.txt'],
    ['  .hidden. ', 'hidden'],
    ['', 'file'],
    ['메일 원본.eml', '메일 원본.eml']
  ])('%s → %s', (input, out) => expect(sanitizeFileName(input)).toBe(out))

  it('긴 이름은 확장자를 살려 자름', () => {
    const n = sanitizeFileName('a'.repeat(300) + '.eml')
    expect(n.length).toBe(120)
    expect(n.endsWith('.eml')).toBe(true)
  })
})

describe('AttachmentStore', () => {
  it('저장 → 참조 반환, 같은 이름은 번호를 붙임', () => {
    const r1 = store.save(ID, 'log.txt', bytes('a'))
    const r2 = store.save(ID, 'log.txt', bytes('b'))
    expect(r1).toBe(`local:${ID}/log.txt`)
    expect(r2).toBe(`local:${ID}/log (1).txt`)
    expect(readFileSync(store.resolve(r2)!, 'utf8')).toBe('b')
  })

  it('실행 파일·빈 파일·잘못된 데이터·잘못된 항목 ID 거부', () => {
    expect(codeOf(() => store.save(ID, 'setup.exe', bytes('x')))).toBe('validation')
    expect(codeOf(() => store.save(ID, 'run.PS1', bytes('x')))).toBe('validation')
    expect(codeOf(() => store.save(ID, 'a.txt', new Uint8Array()))).toBe('validation')
    expect(codeOf(() => store.save(ID, 'a.txt', 'not bytes'))).toBe('validation')
    expect(codeOf(() => store.save('../x', 'a.txt', bytes('x')))).toBe('validation')
  })

  it('25MB 초과 거부', () => {
    expect(codeOf(() => store.save(ID, 'big.log', new Uint8Array(25 * 1024 * 1024 + 1)))).toBe(
      'validation'
    )
  })

  it('저장소 밖을 가리키는 참조는 해석하지 않음', () => {
    writeFileSync(join(dir, 'secret.txt'), 'x')
    expect(store.resolve(`local:${ID}/../../secret.txt`)).toBeNull()
    expect(store.resolve(`local:../secret.txt`)).toBeNull()
    expect(store.resolve(`local:${ID}/sub/a.txt`)).toBeNull()
    expect(store.resolve('C:\\Windows\\win.ini')).toBeNull()
    expect(store.resolve(123)).toBeNull()
  })

  it('이미지만 미리보기 data URL', () => {
    const img = store.save(ID, 'shot.png', PNG)
    const txt = store.save(ID, 'a.txt', bytes('x'))
    expect(store.preview(img)).toMatch(/^data:image\/png;base64,/)
    expect(store.preview(txt)).toBeNull()
  })
})

describe('AttachmentService', () => {
  let db: DatabaseSync
  let items: ItemRepository
  let service: AttachmentService
  let t = 0
  beforeEach(() => {
    db = openDatabase(':memory:')
    items = new ItemRepository(db, {
      currentUser: () => ({ name: '팀원1', initials: 'sjs' }),
      now: () => new Date(Date.UTC(2026, 11, 3, 1, t++)).toISOString()
    })
    service = new AttachmentService(items, store)
  })
  afterEach(() => db.close())

  const newItem = (): string =>
    items.create({ type: '요청사항', area: '기타', title: '첨부 테스트' }).id

  it('추가하면 파일 저장 + 목록 추가 + updated_at 갱신', () => {
    const id = newItem()
    const before = items.get(id)!
    const after = service.add(id, 'mail.eml', bytes('From: a'))
    expect(after.attachments).toEqual([`local:${id}/mail.eml`])
    expect(after.updated_at > before.updated_at).toBe(true)
    expect(store.exists(after.attachments[0])).toBe(true)
  })

  it('제거하면 목록과 파일 모두 삭제', () => {
    const id = newItem()
    const ref = service.add(id, 'a.log', bytes('x')).attachments[0]
    const path = store.resolve(ref)!
    expect(service.remove(id, ref).attachments).toEqual([])
    expect(existsSync(path)).toBe(false)
  })

  it('다른 항목의 파일은 그 항목 ID로 지울 수 없음', () => {
    const a = newItem()
    const b = newItem()
    const ref = service.add(a, 'a.log', bytes('x')).attachments[0]
    service.remove(b, ref)
    expect(store.exists(ref)).toBe(true)
    expect(items.get(a)!.attachments).toEqual([ref])
  })

  it('없는 항목이면 파일을 만들지 않음', () => {
    expect(codeOf(() => service.add('20261203-sjs-0000', 'a.log', bytes('x')))).toBe('not_found')
    expect(existsSync(join(dir, 'attachments', '20261203-sjs-0000'))).toBe(false)
  })

  it('목록 추가가 실패하면 저장한 파일을 지움 (고아 파일 방지)', () => {
    const id = newItem()
    for (let i = 0; i < 50; i++) service.add(id, `f${i}.txt`, bytes('x'))
    expect(codeOf(() => service.add(id, 'over.txt', bytes('x')))).toBe('validation')
    expect(store.exists(`local:${id}/over.txt`)).toBe(false)
  })
})

describe('참조 표시', () => {
  it('로컬·링크 이름', () => {
    expect(parseAttachment(`local:${ID}/메일 원본.eml`)).toMatchObject({
      kind: 'local',
      name: '메일 원본.eml'
    })
    expect(parseAttachment('https://drive.google.com/file/d/abc/view')).toMatchObject({
      kind: 'link'
    })
  })

  it('스크린샷 파일명', () => {
    expect(screenshotName(new Date(2026, 11, 3, 9, 5, 7))).toBe('screenshot-20261203-090507.png')
  })
})
