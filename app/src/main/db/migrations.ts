import type { DatabaseSync } from 'node:sqlite'
import { DEFAULT_AREAS } from '../../shared/domain'

/**
 * 스키마 마이그레이션. 한 번 배포한 마이그레이션은 절대 고치지 않고, 변경은 새 버전으로 추가한다.
 * 적용 버전은 PRAGMA user_version 에 기록된다.
 * 고정 목록(CHECK)은 shared/domain.ts 와 같아야 하며 schema.test.ts 가 이를 검사한다.
 */
export interface Migration {
  version: number
  description: string
  up: (db: DatabaseSync) => void
}

const V1_SCHEMA = /* sql */ `
CREATE TABLE items (
  id          TEXT PRIMARY KEY,
  no          INTEGER,
  type        TEXT NOT NULL CHECK (type IN ('기능테스트', '요청사항', '버그')),
  area        TEXT NOT NULL,
  title       TEXT NOT NULL CHECK (length(trim(title)) > 0),
  description TEXT NOT NULL DEFAULT '',
  expected    TEXT NOT NULL DEFAULT '',
  actual      TEXT NOT NULL DEFAULT '',
  env         TEXT NOT NULL DEFAULT '',
  build       TEXT NOT NULL DEFAULT '',
  result      TEXT CHECK (result IN ('미수행', 'Pass', 'Fail', 'Blocked')),
  status      TEXT NOT NULL DEFAULT '등록'
              CHECK (status IN ('등록', '확인', '진행', '검증대기', '종료', '보류', '반려')),
  priority    TEXT NOT NULL DEFAULT '중' CHECK (priority IN ('상', '중', '하')),
  reporter    TEXT NOT NULL,
  assignee    TEXT,
  attachments TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(attachments) AND json_type(attachments) = 'array'),
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
) STRICT;

CREATE INDEX idx_items_status   ON items (status);
CREATE INDEX idx_items_type     ON items (type);
CREATE INDEX idx_items_area     ON items (area);
CREATE INDEX idx_items_assignee ON items (assignee);
CREATE INDEX idx_items_updated  ON items (updated_at);

CREATE TABLE comments (
  comment_id TEXT PRIMARY KEY,
  item_id    TEXT NOT NULL REFERENCES items (id) ON DELETE RESTRICT,
  author     TEXT NOT NULL,
  created_at TEXT NOT NULL,
  content    TEXT NOT NULL CHECK (length(trim(content)) > 0)
) STRICT;

CREATE INDEX idx_comments_item ON comments (item_id, created_at);

CREATE TABLE runs (
  run_id      TEXT PRIMARY KEY,
  item_id     TEXT NOT NULL REFERENCES items (id) ON DELETE RESTRICT,
  build       TEXT NOT NULL CHECK (length(trim(build)) > 0),
  result      TEXT NOT NULL CHECK (result IN ('Pass', 'Fail', 'Blocked')),
  env         TEXT NOT NULL DEFAULT '',
  tester      TEXT NOT NULL,
  executed_at TEXT NOT NULL,
  note        TEXT NOT NULL DEFAULT ''
) STRICT;

CREATE INDEX idx_runs_item  ON runs (item_id, executed_at);
CREATE INDEX idx_runs_build ON runs (build);

-- config 시트의 목록 값 (기능 영역, 사용자)
CREATE TABLE areas (
  name       TEXT PRIMARY KEY,
  sort_order INTEGER NOT NULL
) STRICT;

CREATE TABLE users (
  name       TEXT PRIMARY KEY,
  initials   TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL
) STRICT;
`

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    description: '항목·코멘트·실행 이력·기능 영역·사용자 테이블',
    up(db) {
      db.exec(V1_SCHEMA)
      const insert = db.prepare('INSERT INTO areas (name, sort_order) VALUES (?, ?)')
      DEFAULT_AREAS.forEach((name, i) => insert.run(name, i + 1))
    }
  }
]

export const LATEST_VERSION = Math.max(...MIGRATIONS.map((m) => m.version))

export function getSchemaVersion(db: DatabaseSync): number {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number }
  return row.user_version
}

/** 아직 적용하지 않은 마이그레이션을 버전마다 트랜잭션으로 적용. 실패하면 그 버전은 되돌린다 */
export function migrate(db: DatabaseSync, migrations: Migration[] = MIGRATIONS): number {
  const current = getSchemaVersion(db)
  const latest = Math.max(0, ...migrations.map((m) => m.version))
  if (current > latest) {
    throw new Error(
      `DB 스키마(v${current})가 앱(v${latest})보다 새 버전입니다. 앱을 최신 버전으로 업데이트하세요.`
    )
  }
  const pending = migrations
    .filter((m) => m.version > current)
    .sort((a, b) => a.version - b.version)
  for (const m of pending) {
    db.exec('BEGIN IMMEDIATE')
    try {
      m.up(db)
      db.exec(`PRAGMA user_version = ${m.version}`)
      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw new Error(`DB 마이그레이션 v${m.version} 실패: ${(err as Error).message}`, {
        cause: err
      })
    }
  }
  return getSchemaVersion(db)
}
