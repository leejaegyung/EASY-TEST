import {
  accessSync,
  constants,
  cpSync,
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync
} from 'fs'
import type { DatabaseSync } from 'node:sqlite'
import { isAbsolute, join, relative, resolve } from 'path'
import type { DataFolderCheck, DataLocationInfo, DataMoveMode } from '../../shared/dataLocation'
import { openDatabase } from '../db/database'
import { DomainError } from '../repo/errors'
import { readJson, writeJsonAtomic } from '../settings/jsonFile'

export const DB_FILE = 'mailqa.db'
export const ATTACHMENTS_DIR = 'attachments'

const fail = (message: string): DomainError =>
  new DomainError({ code: 'validation', message, fields: { dataDir: message } })

/** 클라우드 동기화 폴더 (여러 PC에서 동시에 열면 SQLite 파일이 깨질 수 있음) */
const SYNC_FOLDER =
  /[\\/](OneDrive( - [^\\/]+)?|Google Drive|내 드라이브|My Drive|Dropbox|iCloudDrive)([\\/]|$)/i

const samePath = (a: string, b: string): boolean =>
  resolve(a).toLowerCase() === resolve(b).toLowerCase()
const isInside = (child: string, parent: string): boolean => {
  const r = relative(resolve(parent), resolve(child))
  return !!r && !r.startsWith('..') && !isAbsolute(r)
}

const stamp = (d = new Date()): string => {
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

/**
 * 데이터 폴더(DB + 첨부) 위치. 기본은 앱 데이터 폴더(%APPDATA%\MailQA).
 * 바꾼 위치는 앱 데이터 폴더의 location.json에 기록하고, 다시 시작할 때 적용한다.
 */
export class DataLocation {
  private readonly file: string

  constructor(readonly defaultDir: string) {
    this.file = join(defaultDir, 'location.json')
  }

  /** 지정된 폴더 (없으면 기본 폴더) */
  get dir(): string {
    const saved = readJson(this.file) as { dataDir?: unknown } | undefined
    const d = saved?.dataDir
    return typeof d === 'string' && isAbsolute(d) ? d : this.defaultDir
  }

  info(dir = this.dir): DataLocationInfo {
    return {
      dir,
      isDefault: samePath(dir, this.defaultDir),
      defaultDir: this.defaultDir,
      dbPath: join(dir, DB_FILE),
      attachmentsDir: join(dir, ATTACHMENTS_DIR)
    }
  }

  /** 기본 폴더로 되돌림 (지정 위치를 열 수 없을 때) */
  reset(): void {
    writeJsonAtomic(this.file, { dataDir: null })
  }

  /** 옮길 폴더 검사 (선택 창에서 고른 직후 화면에 보여 줄 내용) */
  check(target: string, current = this.dir): DataFolderCheck {
    const dir = resolve(target)
    const out: DataFolderCheck = {
      dir,
      isDefault: samePath(dir, this.defaultDir),
      isCurrent: samePath(dir, current),
      hasData: existsSync(join(dir, DB_FILE)),
      writable: false,
      syncFolder: SYNC_FOLDER.test(dir),
      problem: null
    }
    if (!isAbsolute(target)) out.problem = '전체 경로가 필요합니다'
    else if (out.isCurrent) out.problem = '지금 쓰는 폴더입니다'
    else if (isInside(dir, join(current, ATTACHMENTS_DIR)))
      out.problem = '첨부 폴더 안으로는 옮길 수 없습니다'
    else if (existsSync(dir) && !statSync(dir).isDirectory()) out.problem = '폴더가 아닙니다'
    if (out.problem) return out

    try {
      mkdirSync(dir, { recursive: true })
      const probe = join(dir, `.mailqa-write-test-${process.pid}`)
      writeFileSync(probe, '')
      unlinkSync(probe)
      if (out.hasData) accessSync(join(dir, DB_FILE), constants.R_OK | constants.W_OK)
      out.writable = true
    } catch {
      out.problem = '이 폴더에 쓸 수 없습니다 (권한 또는 드라이브 연결 확인)'
    }
    return out
  }

  /**
   * 위치 변경. 반영은 다시 시작한 뒤부터.
   *  - copy: 지금 데이터를 새 폴더로 복사 (그 폴더에 DB가 있으면 백업 이름으로 바꿔 둠).
   *          원래 폴더의 데이터는 지우지 않는다.
   *  - use:  새 폴더에 있는 데이터를 그대로 사용 (다른 PC·이전 위치의 데이터)
   */
  move(db: DatabaseSync, target: string, mode: DataMoveMode): { backup: string | null } {
    const current = this.dir
    const c = this.check(target, current)
    if (c.problem) throw fail(c.problem)
    const dbPath = join(c.dir, DB_FILE)
    let backup: string | null = null

    if (mode === 'use') {
      if (!c.hasData) throw fail('이 폴더에는 데이터(mailqa.db)가 없습니다')
      try {
        openDatabase(dbPath).close() // 열리는지, 스키마가 맞는지 확인 (필요하면 최신으로)
      } catch (err) {
        throw fail(`이 폴더의 데이터를 열 수 없습니다: ${(err as Error).message}`)
      }
    } else if (mode === 'copy') {
      if (c.hasData) {
        backup = join(c.dir, `mailqa-backup-${stamp()}.db`)
        renameSync(dbPath, backup)
        for (const ext of ['-wal', '-shm']) {
          if (existsSync(dbPath + ext)) renameSync(dbPath + ext, backup + ext)
        }
      }
      try {
        // 열려 있는 DB도 일관된 상태로 복사 (WAL 내용 포함)
        db.prepare('VACUUM INTO ?').run(dbPath)
        const from = join(current, ATTACHMENTS_DIR)
        if (existsSync(from)) cpSync(from, join(c.dir, ATTACHMENTS_DIR), { recursive: true })
      } catch (err) {
        rmSync(dbPath, { force: true })
        if (backup) renameSync(backup, dbPath)
        throw fail(`복사하지 못했습니다: ${(err as Error).message}`)
      }
    } else {
      throw fail('알 수 없는 방식입니다')
    }

    writeJsonAtomic(this.file, { dataDir: c.isDefault ? null : c.dir })
    return { backup }
  }
}
