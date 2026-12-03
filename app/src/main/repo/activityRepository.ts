import type { DatabaseSync } from 'node:sqlite'
import type { ItemComment, TestRun } from '../../shared/domain'
import { generateId } from '../../shared/id'
import { LIMITS, validateRun, type RunInput } from '../../shared/items'
import { transaction } from '../db/database'
import { requireUser, type RepoContext } from './context'
import { DomainError, invalid, notFound } from './errors'

/** 항목에 딸린 기록: 코멘트와 테스트 실행 이력. 둘 다 추가만 하고 고치거나 지우지 않는다 */
export class ActivityRepository {
  constructor(
    private readonly db: DatabaseSync,
    private readonly ctx: RepoContext
  ) {}

  listComments(itemId: string): ItemComment[] {
    return this.db
      .prepare('SELECT * FROM comments WHERE item_id = ? ORDER BY created_at, comment_id')
      .all(itemId) as unknown as ItemComment[]
  }

  addComment(itemId: unknown, content: unknown): ItemComment {
    const user = requireUser(this.ctx.currentUser())
    const text = typeof content === 'string' ? content.trim() : ''
    if (!text) throw invalid({ content: '내용을 입력하세요' })
    if (text.length > LIMITS.comment) throw invalid({ content: `${LIMITS.comment}자 이내` })
    const item = this.requireItem(itemId)

    const comment: ItemComment = {
      comment_id: generateId(user.initials, {
        exists: (id) => !!this.db.prepare('SELECT 1 FROM comments WHERE comment_id = ?').get(id)
      }),
      item_id: item.id,
      author: user.name,
      created_at: this.ctx.now(),
      content: text
    }
    this.db
      .prepare(
        'INSERT INTO comments (comment_id, item_id, author, created_at, content) VALUES (?, ?, ?, ?, ?)'
      )
      .run(comment.comment_id, comment.item_id, comment.author, comment.created_at, comment.content)
    return comment
  }

  listRuns(itemId: string): TestRun[] {
    return this.db
      .prepare('SELECT * FROM runs WHERE item_id = ? ORDER BY executed_at DESC, run_id DESC')
      .all(itemId) as unknown as TestRun[]
  }

  /** 빌드 선택지: 실행 이력과 항목의 대상 빌드에 쓰인 값, 최근 사용 순 */
  listBuilds(limit = 30): string[] {
    const rows = this.db
      .prepare(
        `SELECT build, max(at) AS last FROM (
           SELECT build, executed_at AS at FROM runs
           UNION ALL
           SELECT build, created_at AS at FROM items WHERE type = '기능테스트'
         )
         WHERE build <> ''
         GROUP BY build
         ORDER BY last DESC
         LIMIT ?`
      )
      .all(limit) as { build: string }[]
    return rows.map((r) => r.build)
  }

  /** 한 빌드에서 항목별 가장 최근 실행 (같은 빌드를 이어서 테스트할 때) */
  latestRunsForBuild(build: string): TestRun[] {
    return this.db
      .prepare(
        `SELECT run_id, item_id, build, result, env, tester, executed_at, note FROM (
           SELECT r.*, row_number() OVER (
             PARTITION BY item_id ORDER BY executed_at DESC, run_id DESC) AS rn
           FROM runs r WHERE build = ?
         ) WHERE rn = 1
         ORDER BY executed_at`
      )
      .all(build) as unknown as TestRun[]
  }

  /**
   * 테스트 실행 결과 기록. 기능테스트 항목에만 가능하며,
   * 항목의 result를 이번 결과로 바꾸고 updated_at을 갱신한다 (같은 트랜잭션).
   */
  addRun(raw: unknown): { run: TestRun; itemUpdatedAt: string } {
    const user = requireUser(this.ctx.currentUser())
    const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    const str = (v: unknown): string | undefined => (typeof v === 'string' ? v.trim() : undefined)
    const input: RunInput = {
      item_id: str(src.item_id) ?? '',
      build: str(src.build) ?? '',
      result: src.result as RunInput['result'],
      env: str(src.env) ?? '',
      note: str(src.note) ?? ''
    }
    const errors = validateRun(input)
    if (Object.keys(errors).length) throw invalid(errors)
    const item = this.requireItem(input.item_id)
    if (item.type !== '기능테스트') {
      throw new DomainError({
        code: 'validation',
        message: '실행 결과는 기능테스트 항목에만 기록합니다',
        fields: {}
      })
    }

    return transaction(this.db, () => {
      const now = this.ctx.now()
      const run: TestRun = {
        run_id: generateId(user.initials, {
          exists: (id) => !!this.db.prepare('SELECT 1 FROM runs WHERE run_id = ?').get(id)
        }),
        item_id: item.id,
        build: input.build,
        result: input.result,
        env: input.env ?? '',
        tester: user.name,
        executed_at: now,
        note: input.note ?? ''
      }
      this.db
        .prepare(
          `INSERT INTO runs (run_id, item_id, build, result, env, tester, executed_at, note)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(run.run_id, run.item_id, run.build, run.result, run.env, run.tester, now, run.note)
      this.db
        .prepare('UPDATE items SET result = ?, updated_at = ? WHERE id = ?')
        .run(run.result, now, item.id)
      return { run, itemUpdatedAt: now }
    })
  }

  private requireItem(itemId: unknown): { id: string; type: string } {
    const row =
      typeof itemId === 'string'
        ? (this.db.prepare('SELECT id, type FROM items WHERE id = ?').get(itemId) as
            { id: string; type: string } | undefined)
        : undefined
    if (!row) throw notFound('항목')
    return row
  }
}
