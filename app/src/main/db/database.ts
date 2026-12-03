import { mkdirSync } from 'fs'
import { dirname } from 'path'
import { DatabaseSync } from 'node:sqlite'
import { migrate } from './migrations'

/**
 * 로컬 DB(SQLite, Electron/Node 내장 node:sqlite)를 열고 스키마를 최신으로 맞춘다.
 * path에 ':memory:'를 주면 메모리 DB (테스트용).
 */
export function openDatabase(path: string): DatabaseSync {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  try {
    db.exec('PRAGMA foreign_keys = ON')
    db.exec('PRAGMA busy_timeout = 5000')
    if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL')
    migrate(db)
    return db
  } catch (err) {
    db.close()
    throw err
  }
}

/** 여러 문장을 한 트랜잭션으로. 예외가 나면 모두 되돌린다 */
export function transaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}
