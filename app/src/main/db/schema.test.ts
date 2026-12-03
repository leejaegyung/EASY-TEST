import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import type { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase, transaction } from './database'
import { getSchemaVersion, LATEST_VERSION, migrate, type Migration } from './migrations'
import {
  DEFAULT_AREAS,
  ITEM_STATUSES,
  ITEM_TYPES,
  PRIORITIES,
  RUN_RESULTS,
  TEST_RESULTS
} from '../../shared/domain'

let db: DatabaseSync
beforeEach(() => {
  db = openDatabase(':memory:')
})
afterEach(() => db.close())

const columns = (table: string): string[] =>
  (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name)

const T = '2026-12-03T10:30:00.000+09:00'
function insertItem(over: Record<string, unknown> = {}): void {
  const row = {
    id: '20261203-sjs-4f2a',
    type: '버그',
    area: '메일 쓰기·발송',
    title: '첨부 25MB 초과 시 안내 없음',
    reporter: '팀원1',
    created_at: T,
    updated_at: T,
    ...over
  }
  const keys = Object.keys(row)
  db.prepare(
    `INSERT INTO items (${keys.join(',')}) VALUES (${keys.map((k) => '@' + k).join(',')})`
  ).run(row as Record<string, string | number | null>)
}

// 엑셀 템플릿 생성 스크립트에서 시트별 필드 키 목록을 읽는다
function templateKeys(listName: string): string[] {
  const py = readFileSync(resolve(__dirname, '../../../../tools/make_template.py'), 'utf8')
  const block = py.match(new RegExp(`^${listName} = \\[([\\s\\S]*?)^\\]`, 'm'))
  if (!block) throw new Error(`${listName} not found in make_template.py`)
  return [...block[1].matchAll(/^\s*\("([a-z_]+)",/gm)].map((m) => m[1])
}

describe('스키마', () => {
  it('최신 버전까지 적용됨', () => {
    expect(getSchemaVersion(db)).toBe(LATEST_VERSION)
  })

  it('컬럼이 엑셀 템플릿(tools/make_template.py)과 같은 순서로 일치', () => {
    expect(columns('items')).toEqual(templateKeys('COLS'))
    expect(columns('comments')).toEqual(templateKeys('COMMENT_COLS'))
    expect(columns('runs')).toEqual(templateKeys('RUN_COLS'))
  })

  it('기능 영역 초안이 들어 있음', () => {
    const rows = db.prepare('SELECT name FROM areas ORDER BY sort_order').all() as {
      name: string
    }[]
    expect(rows.map((r) => r.name)).toEqual([...DEFAULT_AREAS])
  })

  it('기본값: status=등록, priority=중, attachments=[]', () => {
    insertItem()
    expect(db.prepare('SELECT status, priority, attachments, result FROM items').get()).toEqual({
      status: '등록',
      priority: '중',
      attachments: '[]',
      result: null
    })
  })
})

describe('고정 목록 CHECK가 shared/domain.ts 와 일치', () => {
  const cases: [string, readonly string[]][] = [
    ['type', ITEM_TYPES],
    ['status', ITEM_STATUSES],
    ['priority', PRIORITIES],
    ['result', TEST_RESULTS]
  ]
  it.each(cases)('items.%s: 목록 값은 허용, 그 외는 거부', (col, values) => {
    values.forEach((v, i) =>
      insertItem({ id: `20261203-sjs-${String(i).padStart(4, '0')}`, [col]: v })
    )
    expect(() => insertItem({ id: '20261203-sjs-ffff', [col]: '없는값' })).toThrow(/CHECK/)
  })

  it('runs.result: Pass/Fail/Blocked만 (미수행 불가)', () => {
    insertItem()
    const add = (runId: string, result: string): void => {
      db.prepare(
        `INSERT INTO runs (run_id, item_id, build, result, tester, executed_at)
         VALUES (?, '20261203-sjs-4f2a', 'v0.9.2', ?, '팀원1', ?)`
      ).run(runId, result, T)
    }
    RUN_RESULTS.forEach((r, i) => add(`20261203-sjs-000${i}`, r))
    expect(() => add('20261203-sjs-0009', '미수행')).toThrow(/CHECK/)
  })
})

describe('무결성', () => {
  it('없는 항목에 코멘트·실행 이력을 달 수 없음 (외래 키)', () => {
    expect(() =>
      db
        .prepare(
          `INSERT INTO comments (comment_id, item_id, author, created_at, content)
           VALUES ('20261203-kim-0001', '20261203-xxx-0000', '팀원2', ?, '내용')`
        )
        .run(T)
    ).toThrow(/FOREIGN KEY/)
  })

  it('코멘트가 달린 항목은 삭제 불가 (항목은 삭제 대신 반려)', () => {
    insertItem()
    db.prepare(
      `INSERT INTO comments (comment_id, item_id, author, created_at, content)
       VALUES ('20261203-kim-0001', '20261203-sjs-4f2a', '팀원2', ?, '확인')`
    ).run(T)
    expect(() => db.exec('DELETE FROM items')).toThrow(/FOREIGN KEY/)
  })

  it('빈 제목, 잘못된 attachments, STRICT 타입 위반 거부', () => {
    expect(() => insertItem({ title: '   ' })).toThrow(/CHECK/)
    expect(() => insertItem({ attachments: '{"a":1}' })).toThrow(/CHECK/)
    expect(() => insertItem({ no: 'abc' })).toThrow()
  })

  it('사용자 이니셜 중복 불가', () => {
    db.prepare("INSERT INTO users VALUES ('팀원1', 'sjs', 1)").run()
    expect(() => db.prepare("INSERT INTO users VALUES ('팀원9', 'sjs', 2)").run()).toThrow(/UNIQUE/)
  })

  it('transaction(): 중간에 실패하면 모두 되돌림', () => {
    expect(() =>
      transaction(db, () => {
        insertItem()
        insertItem() // 같은 ID → 실패
      })
    ).toThrow()
    expect(db.prepare('SELECT count(*) c FROM items').get()).toEqual({ c: 0 })
  })
})

describe('마이그레이션', () => {
  let dir: string
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'mailqa-db-'))
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  it('파일 DB: 다시 열어도 데이터 유지, 재적용 없음', () => {
    const path = join(dir, 'sub', 'mailqa.db')
    const first = openDatabase(path)
    insertItemInto(first)
    first.close()

    const again = openDatabase(path)
    expect(getSchemaVersion(again)).toBe(LATEST_VERSION)
    expect(again.prepare('SELECT count(*) c FROM items').get()).toEqual({ c: 1 })
    expect(again.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'wal' })
    again.close()
  })

  it('실패한 마이그레이션은 되돌리고 버전도 올리지 않음', () => {
    const broken: Migration = {
      version: LATEST_VERSION + 1,
      description: 'broken',
      up: (d) => {
        d.exec('CREATE TABLE temp_x (a TEXT)')
        d.exec('THIS IS NOT SQL')
      }
    }
    expect(() => migrate(db, [broken])).toThrow(/마이그레이션/)
    expect(getSchemaVersion(db)).toBe(LATEST_VERSION)
    expect(columns('temp_x')).toEqual([])
  })

  it('앱보다 새 버전 DB면 열지 않음 (구버전 앱이 데이터 손상 방지)', () => {
    db.exec(`PRAGMA user_version = ${LATEST_VERSION + 5}`)
    expect(() => migrate(db)).toThrow(/최신 버전/)
  })
})

function insertItemInto(target: DatabaseSync): void {
  target
    .prepare(
      `INSERT INTO items (id, type, area, title, reporter, created_at, updated_at)
       VALUES ('20261203-sjs-4f2a', '버그', '기타', '제목', '팀원1', ?, ?)`
    )
    .run(T, T)
}
