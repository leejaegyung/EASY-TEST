import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'fs'
import type { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../db/database'
import { DomainError } from '../repo/errors'
import { DataLocation } from './dataLocation'

let root: string
let home: string
let loc: DataLocation
let db: DatabaseSync

const count = (path: string): number => {
  const d = openDatabase(path)
  try {
    return (
      d.prepare('SELECT count(*) AS n FROM areas WHERE name = ?').get('테스트 영역') as {
        n: number
      }
    ).n
  } finally {
    d.close()
  }
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'mailqa-loc-'))
  home = join(root, 'appdata')
  loc = new DataLocation(home)
  db = openDatabase(join(home, 'mailqa.db'))
  db.prepare('INSERT INTO areas (name, sort_order) VALUES (?, 99)').run('테스트 영역')
  mkdirSync(join(home, 'attachments', 'A1'), { recursive: true })
  writeFileSync(join(home, 'attachments', 'A1', 'shot.png'), 'png')
})
afterEach(() => {
  db.close()
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
})

describe('DataLocation', () => {
  it('기본은 앱 데이터 폴더', () => {
    expect(loc.dir).toBe(home)
    expect(loc.info()).toMatchObject({ isDefault: true, dbPath: join(home, 'mailqa.db') })
  })

  it('copy: DB(커밋 안 된 WAL 내용 포함)와 첨부를 복사, 원래 데이터는 남김', () => {
    const target = join(root, 'shared', 'MailQA')
    expect(loc.check(target)).toMatchObject({ problem: null, hasData: false, writable: true })
    expect(loc.move(db, target, 'copy')).toEqual({ backup: null })
    expect(loc.dir).toBe(target)
    expect(new DataLocation(home).dir).toBe(target) // 파일에 기록됨 (다시 시작 후)
    expect(count(join(target, 'mailqa.db'))).toBe(1)
    expect(readFileSync(join(target, 'attachments', 'A1', 'shot.png'), 'utf8')).toBe('png')
    expect(existsSync(join(home, 'mailqa.db'))).toBe(true)
    expect(existsSync(join(home, 'attachments', 'A1', 'shot.png'))).toBe(true)
  })

  it('copy: 대상에 DB가 있으면 백업 이름으로 보관 후 덮어씀', () => {
    const target = join(root, 'other')
    openDatabase(join(target, 'mailqa.db')).close()
    expect(loc.check(target).hasData).toBe(true)
    const { backup } = loc.move(db, target, 'copy')
    expect(backup).toMatch(/mailqa-backup-\d{8}-\d{6}\.db$/)
    expect(existsSync(backup!)).toBe(true)
    expect(count(join(target, 'mailqa.db'))).toBe(1)
    expect(count(backup!)).toBe(0)
  })

  it('use: 그 폴더의 데이터를 그대로 사용 (복사하지 않음)', () => {
    const target = join(root, 'pc2')
    openDatabase(join(target, 'mailqa.db')).close()
    loc.move(db, target, 'use')
    expect(loc.dir).toBe(target)
    expect(count(join(target, 'mailqa.db'))).toBe(0)
    expect(existsSync(join(target, 'attachments'))).toBe(false)
  })

  it('use: 데이터가 없거나 열 수 없는 DB면 거부하고 위치를 바꾸지 않음', () => {
    const empty = join(root, 'empty')
    expect(() => loc.move(db, empty, 'use')).toThrow('데이터(mailqa.db)가 없습니다')
    const broken = join(root, 'broken')
    mkdirSync(broken)
    writeFileSync(join(broken, 'mailqa.db'), 'not a database')
    expect(() => loc.move(db, broken, 'use')).toThrow(DomainError)
    // 앱보다 새 버전 DB
    const newer = join(root, 'newer')
    const d = openDatabase(join(newer, 'mailqa.db'))
    d.exec('PRAGMA user_version = 999')
    d.close()
    expect(() => loc.move(db, newer, 'use')).toThrow('열 수 없습니다')
    expect(loc.dir).toBe(home)
  })

  it('옮길 수 없는 폴더: 지금 폴더, 첨부 폴더 안, 파일, 상대 경로', () => {
    expect(loc.check(home).problem).toBe('지금 쓰는 폴더입니다')
    expect(loc.check(join(home, 'attachments', 'x')).problem).toContain('첨부 폴더 안')
    writeFileSync(join(root, 'file.txt'), '')
    expect(loc.check(join(root, 'file.txt')).problem).toBe('폴더가 아닙니다')
    expect(loc.check('relative\\dir').problem).toBe('전체 경로가 필요합니다')
    expect(() => loc.move(db, home, 'copy')).toThrow(DomainError)
  })

  it('동기화 폴더 표시', () => {
    expect(loc.check(join(root, 'OneDrive - 회사', 'MailQA')).syncFolder).toBe(true)
    expect(loc.check(join(root, 'Google Drive', 'MailQA')).syncFolder).toBe(true)
    expect(loc.check(join(root, 'data')).syncFolder).toBe(false)
  })

  it('기본 위치로 되돌리기: copy, 기본 폴더의 옛 DB는 백업', () => {
    const target = join(root, 'd')
    loc.move(db, target, 'copy')
    db.close()
    db = openDatabase(join(target, 'mailqa.db'))
    db.prepare('INSERT INTO areas (name, sort_order) VALUES (?, 100)').run('새 위치에서 추가')
    const { backup } = loc.move(db, home, 'copy')
    expect(loc.dir).toBe(home)
    expect(backup).not.toBeNull()
    expect(readFileSync(join(home, 'location.json'), 'utf8')).toContain('null')
    expect(readdirSync(home).filter((f) => f.startsWith('mailqa-backup-')).length).toBeGreaterThan(
      0
    )
  })

  it('reset: 지정 위치를 버리고 기본으로', () => {
    loc.move(db, join(root, 'e'), 'copy')
    loc.reset()
    expect(loc.dir).toBe(home)
  })
})
