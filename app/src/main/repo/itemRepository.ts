import type { DatabaseSync, SQLInputValue } from 'node:sqlite'
import type { Item } from '../../shared/domain'
import { generateId } from '../../shared/id'
import {
  LIMITS,
  type ITEM_SORT_FIELDS,
  normalizePatch,
  sanitizeFilter,
  validateItem,
  type ItemFilter,
  type ItemInput,
  type ItemPatch
} from '../../shared/items'
import { transaction } from '../db/database'
import type { RepoContext } from './context'
import { requireUser } from './context'
import { DomainError, invalid, notFound } from './errors'

type Row = Omit<Item, 'attachments'> & { attachments: string }

const toItem = (row: Row): Item => ({ ...row, attachments: JSON.parse(row.attachments) })

const SORT_SQL: Record<(typeof ITEM_SORT_FIELDS)[number], string> = {
  no: 'no',
  created_at: 'created_at',
  updated_at: 'updated_at',
  priority: "CASE priority WHEN '상' THEN 1 WHEN '중' THEN 2 ELSE 3 END",
  status:
    "CASE status WHEN '등록' THEN 1 WHEN '확인' THEN 2 WHEN '진행' THEN 3 WHEN '검증대기' THEN 4 " +
    "WHEN '보류' THEN 5 WHEN '종료' THEN 6 ELSE 7 END"
}

const escapeLike = (s: string): string => s.replace(/[\\%_]/g, (c) => '\\' + c)

export class ItemRepository {
  constructor(
    private readonly db: DatabaseSync,
    private readonly ctx: RepoContext
  ) {}

  get(id: string): Item | null {
    const row = this.db.prepare('SELECT * FROM items WHERE id = ?').get(id) as Row | undefined
    return row ? toItem(row) : null
  }

  list(rawFilter: unknown = {}): Item[] {
    const filter: ItemFilter = sanitizeFilter(rawFilter)
    const where: string[] = []
    const params: SQLInputValue[] = []
    const inList = (col: string, values?: string[]): void => {
      if (!values?.length) return
      where.push(`${col} IN (${values.map(() => '?').join(',')})`)
      params.push(...values)
    }
    inList('type', filter.types)
    inList('area', filter.areas)
    inList('status', filter.statuses)
    if (filter.assignee === null) where.push('assignee IS NULL')
    else if (typeof filter.assignee === 'string') {
      where.push('assignee = ?')
      params.push(filter.assignee)
    }
    const q = filter.query?.trim()
    if (q) {
      where.push(
        "(title LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\' OR id LIKE ? ESCAPE '\\')"
      )
      const like = `%${escapeLike(q)}%`
      params.push(like, like, like)
    }

    const sortField = filter.sort?.field ?? 'no'
    const dir = filter.sort?.dir === 'asc' ? 'ASC' : 'DESC'
    const sql =
      'SELECT * FROM items' +
      (where.length ? ` WHERE ${where.join(' AND ')}` : '') +
      ` ORDER BY ${SORT_SQL[sortField]} ${dir}, created_at ${dir}, id ${dir}`
    return (this.db.prepare(sql).all(...params) as Row[]).map(toItem)
  }

  create(rawInput: unknown): Item {
    const user = requireUser(this.ctx.currentUser())
    const input = normalizePatch(rawInput) as ItemInput
    const now = this.ctx.now()
    const draft = {
      type: input.type,
      area: input.area,
      title: input.title,
      description: input.description ?? '',
      expected: input.expected ?? '',
      actual: input.actual ?? '',
      env: input.env ?? '',
      build: input.build ?? '',
      result: input.type === '기능테스트' ? ('미수행' as const) : null,
      status: '등록' as const,
      priority: input.priority ?? ('중' as const),
      assignee: input.assignee ?? null,
      attachments: input.attachments ?? []
    }
    const errors = validateItem(draft, this.areaNames())
    if (Object.keys(errors).length) throw invalid(errors)

    return transaction(this.db, () => {
      const id = generateId(user.initials, { exists: (i) => this.exists(i) })
      const { next } = this.db
        .prepare('SELECT coalesce(max(no), 0) + 1 AS next FROM items')
        .get() as { next: number }
      this.db
        .prepare(
          `INSERT INTO items (id, no, type, area, title, description, expected, actual, env, build,
             result, status, priority, reporter, assignee, attachments, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          next,
          draft.type,
          draft.area,
          draft.title,
          draft.description,
          draft.expected,
          draft.actual,
          draft.env,
          draft.build,
          draft.result,
          draft.status,
          draft.priority,
          user.name,
          draft.assignee,
          JSON.stringify(draft.attachments),
          now,
          now
        )
      return this.get(id)!
    })
  }

  /**
   * 수정. expectedUpdatedAt은 화면이 불러온 시점의 updated_at.
   * 그 사이 다른 사람(또는 동기화)이 바꿨으면 덮어쓰지 않고 conflict로 알린다.
   */
  update(id: string, rawPatch: unknown, expectedUpdatedAt: string): Item {
    requireUser(this.ctx.currentUser())
    const current = this.get(id)
    if (!current) throw notFound('항목')
    if (current.updated_at !== expectedUpdatedAt) throw this.conflict(current)

    const patch: ItemPatch = normalizePatch(rawPatch)
    const next = { ...current, ...patch }
    // 유형이 바뀌면 결과 칸을 맞춘다
    if (next.type !== '기능테스트') next.result = null
    else if (next.result === null || next.result === undefined) next.result = '미수행'

    const errors = validateItem(next, this.areaNamesWith(current.area))
    if (Object.keys(errors).length) throw invalid(errors)

    const changed =
      (Object.keys(patch) as (keyof ItemPatch)[]).some(
        (k) => JSON.stringify(current[k]) !== JSON.stringify(next[k])
      ) || current.result !== next.result
    if (!changed) return current

    const now = this.ctx.now()
    const res = this.db
      .prepare(
        `UPDATE items SET type = ?, area = ?, title = ?, description = ?, expected = ?, actual = ?,
           env = ?, build = ?, result = ?, status = ?, priority = ?, assignee = ?, attachments = ?,
           updated_at = ?
         WHERE id = ? AND updated_at = ?`
      )
      .run(
        next.type,
        next.area,
        next.title,
        next.description,
        next.expected,
        next.actual,
        next.env,
        next.build,
        next.result,
        next.status,
        next.priority,
        next.assignee,
        JSON.stringify(next.attachments),
        now,
        id,
        expectedUpdatedAt
      )
    if (res.changes === 0) throw this.conflict(this.get(id)!)
    return this.get(id)!
  }

  /**
   * 첨부 추가·제거. 첨부는 서로 겹치지 않는 추가·삭제라 updated_at 확인 없이 바로 반영하고,
   * 바뀐 항목(새 updated_at 포함)을 돌려준다. 화면은 이 값으로 기준 시각을 갱신한다.
   */
  addAttachment(id: string, ref: string): Item {
    requireUser(this.ctx.currentUser())
    return transaction(this.db, () => {
      const item = this.get(id)
      if (!item) throw notFound('항목')
      if (item.attachments.length >= LIMITS.attachments) {
        throw invalid({ attachments: `첨부는 ${LIMITS.attachments}개까지입니다` })
      }
      this.writeAttachments(id, [...item.attachments, ref])
      return this.get(id)!
    })
  }

  removeAttachment(id: string, ref: string): Item {
    requireUser(this.ctx.currentUser())
    return transaction(this.db, () => {
      const item = this.get(id)
      if (!item) throw notFound('항목')
      if (!item.attachments.includes(ref)) return item
      this.writeAttachments(
        id,
        item.attachments.filter((a) => a !== ref)
      )
      return this.get(id)!
    })
  }

  private writeAttachments(id: string, list: string[]): void {
    this.db
      .prepare('UPDATE items SET attachments = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(list), this.ctx.now(), id)
  }

  exists(id: string): boolean {
    return !!this.db.prepare('SELECT 1 FROM items WHERE id = ?').get(id)
  }

  private conflict(current: Item): DomainError {
    return new DomainError({
      code: 'conflict',
      message: '다른 곳에서 먼저 수정되었습니다. 최신 내용을 확인한 뒤 다시 저장하세요',
      current
    })
  }

  private areaNames(): string[] {
    return (this.db.prepare('SELECT name FROM areas').all() as { name: string }[]).map(
      (r) => r.name
    )
  }

  /** 목록에서 빠진 영역이라도 기존 항목이 쓰던 값은 그대로 저장할 수 있게 */
  private areaNamesWith(existing: string): string[] {
    return [...this.areaNames(), existing]
  }
}
