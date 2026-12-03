import ExcelJS from 'exceljs'
import type { DatabaseSync } from 'node:sqlite'
import {
  COMMENT_COLUMNS,
  CONFIG_COLUMNS,
  DATE_KEYS,
  ITEM_COLUMNS,
  RUN_COLUMNS,
  type ColumnDef
} from '../../shared/columns'
import {
  ITEM_STATUSES,
  ITEM_TYPES,
  PRIORITIES,
  TEST_RESULTS,
  type Item,
  type ItemComment,
  type TestRun
} from '../../shared/domain'
import { isoToExcel } from './dates'

// 1단계 템플릿(tools/make_template.py)과 같은 모양: 1행 키, 2행 한글 이름, 3행부터 데이터.
// 이 파일을 다시 가져오기 하면 그대로 읽힌다.

const FONT = 'Arial'
const HEAD_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } }
const LABEL_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFE5E7EB' }
}
const N_CFG = 50
const MAX_ROW = 2000

export interface ExportData {
  items: Item[]
  comments: ItemComment[]
  runs: TestRun[]
  areas: string[]
  users: { name: string; initials: string }[]
}

export function loadExportData(db: DatabaseSync): ExportData {
  const items = (
    db.prepare('SELECT * FROM items ORDER BY no').all() as Record<string, unknown>[]
  ).map((r) => ({ ...r, attachments: JSON.parse(String(r.attachments ?? '[]')) }) as Item)
  return {
    items,
    comments: db
      .prepare('SELECT * FROM comments ORDER BY created_at, comment_id')
      .all() as unknown as ItemComment[],
    runs: db
      .prepare('SELECT * FROM runs ORDER BY executed_at, run_id')
      .all() as unknown as TestRun[],
    areas: (
      db.prepare('SELECT name FROM areas ORDER BY sort_order').all() as { name: string }[]
    ).map((r) => r.name),
    users: db.prepare('SELECT name, initials FROM users ORDER BY sort_order').all() as unknown as {
      name: string
      initials: string
    }[]
  }
}

function addTable(
  wb: ExcelJS.Workbook,
  name: string,
  columns: ColumnDef[],
  rows: Record<string, unknown>[],
  freeze: { x: number; y: number }
): ExcelJS.Worksheet {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', xSplit: freeze.x, ySplit: 2 }] })
  ws.columns = columns.map((c) => ({ key: c.key, width: c.width }))
  const keyRow = ws.getRow(1)
  const labelRow = ws.getRow(2)
  columns.forEach((c, i) => {
    const k = keyRow.getCell(i + 1)
    k.value = c.key
    k.font = { name: FONT, size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
    k.fill = HEAD_FILL
    const l = labelRow.getCell(i + 1)
    l.value = c.label
    l.font = { name: FONT, size: 10, bold: true }
    l.fill = LABEL_FILL
  })
  for (const data of rows) {
    const values: Record<string, unknown> = {}
    for (const c of columns) {
      const v = data[c.key]
      values[c.key] = DATE_KEYS.includes(c.key) && typeof v === 'string' ? isoToExcel(v) : v
    }
    ws.addRow(values)
  }
  for (let r = 3; r <= ws.rowCount; r++) {
    const row = ws.getRow(r)
    row.font = { name: FONT, size: 10 }
    row.alignment = { wrapText: true, vertical: 'top' }
  }
  columns.forEach((c, i) => {
    if (DATE_KEYS.includes(c.key)) ws.getColumn(i + 1).numFmt = 'yyyy-mm-dd hh:mm'
  })
  return ws
}

function colLetter(columns: ColumnDef[], key: string): string {
  const n = columns.findIndex((c) => c.key === key) + 1
  return String.fromCharCode(64 + n) // 26열 이하
}

function addListValidation(
  ws: ExcelJS.Worksheet,
  columns: ColumnDef[],
  key: string,
  cfgKey: string,
  firstCfgRow = 3,
  strict = true
): void {
  const L = colLetter(columns, key)
  const C = colLetter(CONFIG_COLUMNS, cfgKey)
  const formula = `config!$${C}$${firstCfgRow}:$${C}$${2 + N_CFG}`
  // exceljs는 범위 주소에 검사 규칙을 걸 수 있다 (내부 처리)
  ;(
    ws as unknown as { dataValidations: { add(a: string, v: ExcelJS.DataValidation): void } }
  ).dataValidations.add(`${L}3:${L}${MAX_ROW}`, {
    type: 'list',
    allowBlank: true,
    formulae: [formula],
    showErrorMessage: strict,
    errorTitle: '목록 외 값',
    error: 'config 시트 목록에 있는 값만 입력할 수 있습니다.'
  })
}

export async function buildWorkbook(data: ExportData, now = new Date()): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'MailQA'
  wb.created = now

  const items = addTable(
    wb,
    'items',
    ITEM_COLUMNS,
    data.items.map((i) => ({ ...i, attachments: i.attachments.join('\n') })),
    { x: 5, y: 2 }
  )
  const comments = addTable(wb, 'comments', COMMENT_COLUMNS, data.comments as never, { x: 0, y: 2 })
  const runs = addTable(wb, 'runs', RUN_COLUMNS, data.runs as never, { x: 0, y: 2 })

  // config: 목록마다 한 열
  const lists: Record<string, readonly string[]> = {
    type: ITEM_TYPES,
    area: data.areas,
    result: TEST_RESULTS,
    status: ITEM_STATUSES,
    priority: PRIORITIES,
    users: data.users.map((u) => u.name),
    initials: data.users.map((u) => u.initials)
  }
  const rows: Record<string, unknown>[] = []
  const height = Math.max(...Object.values(lists).map((l) => l.length))
  for (let r = 0; r < height; r++) {
    rows.push(Object.fromEntries(CONFIG_COLUMNS.map((c) => [c.key, lists[c.key][r] ?? null])))
  }
  addTable(wb, 'config', CONFIG_COLUMNS, rows, { x: 0, y: 2 })

  for (const [k, cfg] of [
    ['type', 'type'],
    ['area', 'area'],
    ['result', 'result'],
    ['status', 'status'],
    ['priority', 'priority'],
    ['reporter', 'users'],
    ['assignee', 'users']
  ]) {
    addListValidation(items, ITEM_COLUMNS, k, cfg)
  }
  addListValidation(comments, COMMENT_COLUMNS, 'author', 'users', 3, false)
  // runs 결과에는 '미수행' 제외 (config 3행)
  addListValidation(runs, RUN_COLUMNS, 'result', 'result', 4)
  addListValidation(runs, RUN_COLUMNS, 'tester', 'users')

  const buf = await wb.xlsx.writeBuffer()
  return new Uint8Array(buf as ArrayBuffer)
}

/** 파일 이름 제안: 메일QA_20261203-1530.xlsx */
export function exportFileName(now = new Date()): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  return `메일QA_${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}.xlsx`
}
