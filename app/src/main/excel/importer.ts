import type { DatabaseSync } from 'node:sqlite'
import type ExcelJS from 'exceljs'
import { COMMENT_COLUMNS, CONFIG_COLUMNS, ITEM_COLUMNS, RUN_COLUMNS } from '../../shared/columns'
import {
  ITEM_TYPES,
  RUN_RESULTS,
  type Item,
  type ItemComment,
  type TestRun
} from '../../shared/domain'
import type { ImportCounts, ImportIssue } from '../../shared/excel'
import { INITIALS_PATTERN, generateId, isValidId } from '../../shared/id'
import { LIMITS, validateItem } from '../../shared/items'
import { transaction } from '../db/database'
import { requireUser, type RepoContext } from '../repo/context'
import { compareSeconds, excelToIso } from './dates'
import { readSheet, type SheetRow } from './readSheets'

/** 템플릿 3행 예시 (실사용 전에 지우라고 안내하지만 남아 있으면 건너뜀) */
const EXAMPLE = {
  itemId: '20261203-sjs-4f2a',
  itemTitle: '첨부 25MB 초과 시 발송 실패 메시지 없음',
  commentId: '20261203-kim-a71c',
  runId: '20261203-sjs-b20e'
}

export interface ImportPlan {
  items: { action: 'add' | 'update'; item: Item; row: number }[]
  comments: ItemComment[]
  runs: TestRun[]
  areas: string[]
  users: { name: string; initials: string }[]
  counts: ImportCounts
  issues: ImportIssue[]
}

const ITEM_LABEL = new Map(ITEM_COLUMNS.map((c) => [c.key, c.label]))

const text = (v: unknown): string =>
  v === null || v === undefined ? '' : v instanceof Date ? v.toISOString() : String(v).trim()

/**
 * 파일을 분석해 반영 계획을 만든다 (DB는 바꾸지 않음).
 * 같은 ID가 DB에 있으면 파일 쪽 updated_at이 더 늦을 때만 갱신한다.
 */
export function planImport(wb: ExcelJS.Workbook, db: DatabaseSync, ctx: RepoContext): ImportPlan {
  const user = requireUser(ctx.currentUser())
  const now = ctx.now()
  const issues: ImportIssue[] = []
  const counts: ImportCounts = {
    itemsAdded: 0,
    itemsUpdated: 0,
    itemsUnchanged: 0,
    commentsAdded: 0,
    runsAdded: 0,
    activitySkipped: 0,
    areasAdded: 0,
    usersAdded: 0,
    exampleRows: 0
  }
  const issue = (
    sheet: string,
    row: number,
    message: string,
    level: ImportIssue['level']
  ): void => {
    issues.push({ sheet, row, message, level })
  }
  const has = (table: string, col: string, id: string): boolean =>
    !!db.prepare(`SELECT 1 FROM ${table} WHERE ${col} = ?`).get(id)

  // ── config: 기능 영역·사용자 (없는 것만 추가) ─────────────
  const existingAreas = new Set(
    (db.prepare('SELECT name FROM areas').all() as { name: string }[]).map((r) => r.name)
  )
  const existingUsers = db.prepare('SELECT name, initials FROM users').all() as {
    name: string
    initials: string
  }[]
  const areas: string[] = []
  const users: { name: string; initials: string }[] = []
  for (const { row, values } of readSheet(wb.getWorksheet('config'), CONFIG_COLUMNS)) {
    const area = text(values.area)
    if (area && !existingAreas.has(area) && !areas.includes(area)) areas.push(area)
    const name = text(values.users)
    const initials = text(values.initials).toLowerCase()
    if (!name) continue
    if (!INITIALS_PATTERN.test(initials)) {
      issue('config', row, `사용자 '${name}'의 이니셜 형식이 올바르지 않아 건너뜀`, 'warning')
      continue
    }
    const all = [...existingUsers, ...users]
    if (all.some((u) => u.name === name || u.initials === initials)) continue
    users.push({ name, initials })
  }
  counts.areasAdded = areas.length
  counts.usersAdded = users.length
  const allAreas = [...existingAreas, ...areas]

  // ── items ─────────────────────────────────────────────
  const planned = new Set<string>()
  const idMap = new Map<string, string>() // 파일의 옛 ID → 새 ID
  const newId = (exists: (id: string) => boolean): string =>
    generateId(user.initials, { exists: (id) => planned.has(id) || exists(id) })
  const items: ImportPlan['items'] = []
  const seenIds = new Set<string>()

  for (const { row, values: v } of readSheet(wb.getWorksheet('items'), ITEM_COLUMNS)) {
    const rawId = text(v.id)
    if (rawId === EXAMPLE.itemId && text(v.title) === EXAMPLE.itemTitle) {
      counts.exampleRows++
      continue
    }
    if (rawId && seenIds.has(rawId)) {
      issue('items', row, `ID ${rawId}가 파일 안에서 중복되어 건너뜀`, 'error')
      continue
    }
    if (rawId) seenIds.add(rawId)

    let id = rawId
    if (!isValidId(rawId)) {
      id = newId((i) => has('items', 'id', i))
      if (rawId) {
        idMap.set(rawId, id)
        issue('items', row, `ID '${rawId}' 형식이 달라 새 ID ${id} 부여`, 'warning')
      }
    }

    const type = text(v.type) as Item['type']
    const createdAt = excelToIso(v.created_at) ?? now
    const resultText = text(v.result)
    const item: Item = {
      id,
      no: typeof v.no === 'number' && Number.isInteger(v.no) && v.no > 0 ? v.no : null,
      type,
      area: text(v.area),
      title: text(v.title),
      description: text(v.description),
      expected: text(v.expected),
      actual: text(v.actual),
      env: text(v.env),
      build: text(v.build),
      result: type === '기능테스트' ? ((resultText || '미수행') as Item['result']) : null,
      status: (text(v.status) || '등록') as Item['status'],
      priority: (text(v.priority) || '중') as Item['priority'],
      reporter: text(v.reporter) || user.name,
      assignee: text(v.assignee) || null,
      attachments: text(v.attachments)
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean),
      created_at: createdAt,
      updated_at: excelToIso(v.updated_at) ?? createdAt
    }
    if (!(ITEM_TYPES as readonly string[]).includes(type)) {
      issue('items', row, `유형 '${type}'을(를) 알 수 없어 건너뜀`, 'error')
      continue
    }
    const errors = validateItem(item, allAreas, { conditional: false })
    if (Object.keys(errors).length) {
      const detail = Object.entries(errors)
        .map(([k, m]) => `${ITEM_LABEL.get(k) ?? k}: ${m}`)
        .join(', ')
      issue('items', row, `건너뜀 (${detail})`, 'error')
      continue
    }

    const existing = db.prepare('SELECT updated_at FROM items WHERE id = ?').get(id) as
      { updated_at: string } | undefined
    if (existing) {
      if (compareSeconds(item.updated_at, existing.updated_at) > 0) {
        items.push({ action: 'update', item, row })
        counts.itemsUpdated++
      } else {
        counts.itemsUnchanged++
      }
    } else {
      items.push({ action: 'add', item, row })
      counts.itemsAdded++
    }
    planned.add(id)
  }

  const itemExists = (id: string): boolean => planned.has(id) || has('items', 'id', id)
  const mapItemId = (raw: string): string => idMap.get(raw) ?? raw

  // ── comments ─────────────────────────────────────────
  const comments: ItemComment[] = []
  const commentIds = new Set<string>()
  for (const { row, values: v } of readSheet(wb.getWorksheet('comments'), COMMENT_COLUMNS)) {
    const rawId = text(v.comment_id)
    if (rawId === EXAMPLE.commentId && text(v.item_id) === EXAMPLE.itemId) {
      counts.exampleRows++
      continue
    }
    const itemId = mapItemId(text(v.item_id))
    const content = text(v.content)
    if (!itemExists(itemId)) {
      issue('comments', row, `항목 ${text(v.item_id) || '(빈 값)'}이(가) 없어 건너뜀`, 'error')
      continue
    }
    if (!content || content.length > LIMITS.comment) {
      issue('comments', row, '내용이 비었거나 너무 길어 건너뜀', 'error')
      continue
    }
    if (isValidId(rawId) && (has('comments', 'comment_id', rawId) || commentIds.has(rawId))) {
      counts.activitySkipped++
      continue
    }
    const id = isValidId(rawId)
      ? rawId
      : generateId(user.initials, {
          exists: (i) => commentIds.has(i) || has('comments', 'comment_id', i)
        })
    commentIds.add(id)
    comments.push({
      comment_id: id,
      item_id: itemId,
      author: text(v.author) || user.name,
      created_at: excelToIso(v.created_at) ?? now,
      content
    })
  }
  counts.commentsAdded = comments.length

  // ── runs ─────────────────────────────────────────────
  const runs: TestRun[] = []
  const runIds = new Set<string>()
  for (const { row, values: v } of readSheet(wb.getWorksheet('runs'), RUN_COLUMNS)) {
    const rawId = text(v.run_id)
    if (rawId === EXAMPLE.runId && text(v.item_id) === EXAMPLE.itemId) {
      counts.exampleRows++
      continue
    }
    const itemId = mapItemId(text(v.item_id))
    const result = text(v.result)
    const build = text(v.build)
    if (!itemExists(itemId)) {
      issue('runs', row, `항목 ${text(v.item_id) || '(빈 값)'}이(가) 없어 건너뜀`, 'error')
      continue
    }
    if (!(RUN_RESULTS as readonly string[]).includes(result) || !build) {
      issue('runs', row, '빌드가 비었거나 결과가 Pass·Fail·Blocked가 아니어서 건너뜀', 'error')
      continue
    }
    if (isValidId(rawId) && (has('runs', 'run_id', rawId) || runIds.has(rawId))) {
      counts.activitySkipped++
      continue
    }
    const id = isValidId(rawId)
      ? rawId
      : generateId(user.initials, { exists: (i) => runIds.has(i) || has('runs', 'run_id', i) })
    runIds.add(id)
    runs.push({
      run_id: id,
      item_id: itemId,
      build,
      result: result as TestRun['result'],
      env: text(v.env),
      tester: text(v.tester) || user.name,
      executed_at: excelToIso(v.executed_at) ?? now,
      note: text(v.note)
    })
  }
  counts.runsAdded = runs.length

  return { items, comments, runs, areas, users, counts, issues }
}

/** 계획을 한 트랜잭션으로 반영. 중간에 실패하면 아무것도 바뀌지 않는다 */
export function applyImport(plan: ImportPlan, db: DatabaseSync): ImportCounts {
  transaction(db, () => {
    const maxOrder = (table: string): number =>
      (db.prepare(`SELECT coalesce(max(sort_order), 0) AS m FROM ${table}`).get() as { m: number })
        .m
    let order = maxOrder('areas')
    const insArea = db.prepare('INSERT INTO areas (name, sort_order) VALUES (?, ?)')
    for (const a of plan.areas) insArea.run(a, ++order)
    order = maxOrder('users')
    const insUser = db.prepare('INSERT INTO users (name, initials, sort_order) VALUES (?, ?, ?)')
    for (const u of plan.users) insUser.run(u.name, u.initials, ++order)

    // 파일의 번호를 먼저 쓰고, 비었거나 이미 쓰인 번호는 그 뒤에 가장 큰 번호 다음부터
    const usedNos = new Set(
      (db.prepare('SELECT no FROM items WHERE no IS NOT NULL').all() as { no: number }[]).map(
        (r) => r.no
      )
    )
    const noOf = new Map<string, number>()
    for (const { action, item } of plan.items) {
      if (action === 'add' && item.no !== null && !usedNos.has(item.no)) {
        usedNos.add(item.no)
        noOf.set(item.id, item.no)
      }
    }
    let nextNo = Math.max(0, ...usedNos)
    for (const { action, item } of plan.items) {
      if (action === 'add' && !noOf.has(item.id)) noOf.set(item.id, ++nextNo)
    }
    const insItem = db.prepare(
      `INSERT INTO items (id, no, type, area, title, description, expected, actual, env, build,
         result, status, priority, reporter, assignee, attachments, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    const updItem = db.prepare(
      `UPDATE items SET type = ?, area = ?, title = ?, description = ?, expected = ?, actual = ?,
         env = ?, build = ?, result = ?, status = ?, priority = ?, reporter = ?, assignee = ?,
         attachments = ?, updated_at = ?
       WHERE id = ?`
    )
    for (const { action, item: i } of plan.items) {
      const common = [i.type, i.area, i.title, i.description, i.expected, i.actual, i.env, i.build]
      if (action === 'add') {
        insItem.run(
          i.id,
          noOf.get(i.id)!,
          ...common,
          i.result,
          i.status,
          i.priority,
          i.reporter,
          i.assignee,
          JSON.stringify(i.attachments),
          i.created_at,
          i.updated_at
        )
      } else {
        updItem.run(
          ...common,
          i.result,
          i.status,
          i.priority,
          i.reporter,
          i.assignee,
          JSON.stringify(i.attachments),
          i.updated_at,
          i.id
        )
      }
    }
    const insComment = db.prepare(
      'INSERT INTO comments (comment_id, item_id, author, created_at, content) VALUES (?, ?, ?, ?, ?)'
    )
    for (const c of plan.comments) {
      insComment.run(c.comment_id, c.item_id, c.author, c.created_at, c.content)
    }
    const insRun = db.prepare(
      `INSERT INTO runs (run_id, item_id, build, result, env, tester, executed_at, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    for (const r of plan.runs) {
      insRun.run(r.run_id, r.item_id, r.build, r.result, r.env, r.tester, r.executed_at, r.note)
    }
  })
  return plan.counts
}

export type { SheetRow }
