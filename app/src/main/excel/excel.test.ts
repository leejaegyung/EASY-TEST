import ExcelJS from 'exceljs'
import { readFileSync } from 'fs'
import type { DatabaseSync } from 'node:sqlite'
import { resolve } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { COMMENT_COLUMNS, ITEM_COLUMNS, RUN_COLUMNS } from '../../shared/columns'
import { openDatabase } from '../db/database'
import type { RepoContext } from '../repo/context'
import { DomainError } from '../repo/errors'
import { ActivityRepository } from '../repo/activityRepository'
import { ItemRepository } from '../repo/itemRepository'
import { nowIso } from '../../shared/id'
import { excelToIso, isoToExcel } from './dates'
import { ExcelService } from './excelService'
import { buildWorkbook, loadExportData } from './exporter'

const TEMPLATE = resolve(__dirname, '../../../../메일서버_테스트요청_템플릿.xlsx')

let user = { name: '팀원1', initials: 'sjs' }
let tick = 0
const ctx: RepoContext = {
  currentUser: () => user,
  // 앱과 같이 현지 오프셋 형식
  now: () => nowIso(new Date(Date.UTC(2026, 11, 3, 1, tick++)))
}

function fresh(): { db: DatabaseSync; excel: ExcelService } {
  const db = openDatabase(':memory:')
  return { db, excel: new ExcelService(db, ctx) }
}

/** 미리보기 + 반영 */
async function importInto(
  excel: ExcelService,
  data: Uint8Array
): Promise<ReturnType<ExcelService['apply']>> {
  const p = await excel.preview('t.xlsx', data)
  return excel.apply(p.token)
}

/** 시트 하나짜리 통합 문서를 손으로 만든다 (2행 한글 이름 없이, 열 순서 임의) */
async function sheetBook(
  sheets: Record<string, (string | number | Date | null)[][]>
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook()
  for (const [name, rows] of Object.entries(sheets)) wb.addWorksheet(name).addRows(rows)
  return new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer)
}

const allRows = (db: DatabaseSync, table: string, order: string): unknown[] =>
  db.prepare(`SELECT * FROM ${table} ORDER BY ${order}`).all()

let a: { db: DatabaseSync; excel: ExcelService }
beforeEach(() => {
  user = { name: '팀원1', initials: 'sjs' }
  tick = 0
  a = fresh()
})
afterEach(() => a.db.close())

describe('날짜', () => {
  it('엑셀 셀 시각은 이 PC 현지 시각으로 해석', () => {
    // exceljs는 셀 '2026-12-03 10:30'을 UTC 10:30인 Date로 준다
    const iso = excelToIso(new Date(Date.UTC(2026, 11, 3, 10, 30)))!
    const d = new Date(iso)
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([
      2026, 11, 3, 10, 30
    ])
  })
  it('내보낸 시각을 다시 읽으면 같은 순간', () => {
    const iso = '2026-12-03T14:05:09.123+09:00'
    expect(new Date(excelToIso(isoToExcel(iso))!).getTime()).toBe(new Date(iso).getTime())
  })
  it('문자로 적은 날짜', () => {
    expect(new Date(excelToIso('2026.12.03 09:05')!).getHours()).toBe(9)
    expect(new Date(excelToIso('2026-12-03')!).getDate()).toBe(3)
    expect(excelToIso('2026-02-30')).toBeNull()
    expect(excelToIso('어제')).toBeNull()
    expect(excelToIso('')).toBeNull()
  })
})

describe('1단계 템플릿 파일', () => {
  it('예시 행은 건너뛰고 config의 사용자는 추가', async () => {
    const p = await a.excel.preview('template.xlsx', readFileSync(TEMPLATE))
    expect(p.counts).toMatchObject({
      itemsAdded: 0,
      commentsAdded: 0,
      runsAdded: 0,
      exampleRows: 3
    })
    expect(p.counts.usersAdded).toBe(3)
    expect(p.counts.areasAdded).toBe(0) // 기본 영역과 같음
    expect(p.issues).toEqual([])
    a.excel.apply(p.token)
    expect(a.db.prepare('SELECT name, initials FROM users ORDER BY sort_order').all()).toEqual([
      { name: '팀원1', initials: 'sjs' },
      { name: '팀원2', initials: 'kim' },
      { name: '팀원3', initials: 'lee' }
    ])
  })
})

describe('내보내기 → 가져오기', () => {
  async function seed(db: DatabaseSync): Promise<string[]> {
    const items = new ItemRepository(db, ctx)
    const act = new ActivityRepository(db, ctx)
    const b = items.create({
      type: '버그',
      area: '메일 쓰기·발송',
      title: '첨부 25MB 초과 시 안내 없음',
      description: '1. 메일 쓰기\n2. 30MB 첨부',
      expected: '용량 초과 안내',
      actual: '로딩만 계속됨',
      priority: '상',
      assignee: '팀원2'
    })
    items.addAttachment(b.id, 'local:' + b.id + '/a.png')
    items.addAttachment(b.id, 'https://drive.google.com/file/d/x')
    const t = items.create({
      type: '기능테스트',
      area: '메일 읽기',
      title: '대용량 메일 열기',
      expected: '3초 이내',
      build: 'v0.9.2'
    })
    act.addComment(b.id, '재현됨\n두 번째 줄')
    act.addRun({ item_id: t.id, build: 'v0.9.2', result: 'Fail', note: '8초' })
    return [b.id, t.id]
  }

  it('모든 시트가 그대로 옮겨짐 (ID·번호·날짜·첨부·줄바꿈)', async () => {
    await seed(a.db)
    const file = await buildWorkbook(loadExportData(a.db))
    const b = fresh()
    const counts = await importInto(b.excel, file)
    expect(counts).toMatchObject({ itemsAdded: 2, commentsAdded: 1, runsAdded: 1 })
    expect(allRows(b.db, 'items', 'no')).toEqual(allRows(a.db, 'items', 'no'))
    expect(allRows(b.db, 'comments', 'comment_id')).toEqual(allRows(a.db, 'comments', 'comment_id'))
    expect(allRows(b.db, 'runs', 'run_id')).toEqual(allRows(a.db, 'runs', 'run_id'))
    b.db.close()
  })

  it('같은 파일을 다시 가져오면 바뀌는 것 없음', async () => {
    await seed(a.db)
    const file = await buildWorkbook(loadExportData(a.db))
    const before = allRows(a.db, 'items', 'no')
    const p = await a.excel.preview('t.xlsx', file)
    expect(p.counts).toMatchObject({
      itemsAdded: 0,
      itemsUpdated: 0,
      itemsUnchanged: 2,
      commentsAdded: 0,
      runsAdded: 0,
      activitySkipped: 2
    })
    a.excel.apply(p.token)
    expect(allRows(a.db, 'items', 'no')).toEqual(before)
  })

  it('파일 쪽 수정일시가 더 늦을 때만 덮어씀', async () => {
    const [bugId] = await seed(a.db)
    const file = await buildWorkbook(loadExportData(a.db))
    // 엑셀에서 제목을 고치고 수정일시를 하루 뒤로
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(file as unknown as ArrayBuffer)
    const ws = wb.getWorksheet('items')!
    const col = (k: string): number => ITEM_COLUMNS.findIndex((c) => c.key === k) + 1
    const row = ws.getRow(3)
    expect(row.getCell(col('id')).value).toBe(bugId)
    row.getCell(col('title')).value = '엑셀에서 고친 제목'
    row.getCell(col('updated_at')).value = new Date(Date.UTC(2026, 11, 4, 9, 0))
    ws.getRow(4).getCell(col('title')).value = '수정일시 그대로 → 무시'
    const edited = new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer)

    const counts = await importInto(a.excel, edited)
    expect(counts).toMatchObject({ itemsUpdated: 1, itemsUnchanged: 1 })
    const titles = a.db.prepare('SELECT title FROM items ORDER BY no').all()
    expect(titles).toEqual([{ title: '엑셀에서 고친 제목' }, { title: '대용량 메일 열기' }])
  })
})

describe('기존 엑셀(형식이 조금 다른 파일)', () => {
  it('열 순서가 달라도, 2행 한글 이름이 없어도 키로 읽음. 빈 값은 기본값', async () => {
    const file = await sheetBook({
      items: [
        ['title', 'type', 'area', 'status', 'created_at'],
        ['로그인 2단계 인증', '요청사항', '로그인·인증', '', '2025-11-20 13:00'],
        ['', '', '', '', ''],
        ['주소록 내보내기', '요청사항', '주소록', '종료', null]
      ]
    })
    const p = await a.excel.preview('old.xlsx', file)
    expect(p.issues).toEqual([])
    a.excel.apply(p.token)
    const rows = a.db
      .prepare(
        'SELECT id, no, title, status, priority, reporter, created_at FROM items ORDER BY no'
      )
      .all() as Record<string, unknown>[]
    expect(rows.map((r) => [r.no, r.title, r.status, r.priority, r.reporter])).toEqual([
      [1, '로그인 2단계 인증', '등록', '중', '팀원1'],
      [2, '주소록 내보내기', '종료', '중', '팀원1']
    ])
    expect(rows[0].id).toMatch(/^\d{8}-sjs-[0-9a-f]{4}$/)
    expect(new Date(String(rows[0].created_at)).getHours()).toBe(13)
  })

  it('예전 형식 ID는 새 ID로 바꾸고 코멘트·실행 이력도 따라감', async () => {
    const file = await sheetBook({
      items: [
        ['id', 'type', 'area', 'title', 'expected'],
        ['TC-001', '기능테스트', '검색', '제목 검색', '결과 표시']
      ],
      comments: [
        ['item_id', 'content', 'author'],
        ['TC-001', '확인 필요', '팀원3']
      ],
      runs: [
        ['item_id', 'build', 'result'],
        ['TC-001', 'v0.9.0', 'Pass']
      ]
    })
    const p = await a.excel.preview('old.xlsx', file)
    expect(p.issues).toHaveLength(1)
    expect(p.issues[0]).toMatchObject({ sheet: 'items', row: 2, level: 'warning' })
    expect(p.issues[0].message).toContain('TC-001')
    a.excel.apply(p.token)
    const item = a.db.prepare('SELECT id, result FROM items').get() as {
      id: string
      result: string
    }
    expect(item.result).toBe('미수행') // 결과 칸이 비면 미수행 (실행 이력은 이력일 뿐)
    expect(a.db.prepare('SELECT item_id, author FROM comments').get()).toEqual({
      item_id: item.id,
      author: '팀원3'
    })
    expect(a.db.prepare('SELECT item_id FROM runs').get()).toEqual({ item_id: item.id })
  })

  it('잘못된 행만 건너뛰고 나머지는 가져옴 (행 번호 안내)', async () => {
    const file = await sheetBook({
      items: [
        ['type', 'area', 'title'],
        ['버그', '메일 읽기', '정상'],
        ['결함', '메일 읽기', '유형 오류'],
        ['버그', '없는 영역', '영역 오류'],
        ['버그', '메일 읽기', '']
      ],
      comments: [
        ['item_id', 'content'],
        ['20991231-zzz-0000', '없는 항목']
      ],
      runs: [
        ['item_id', 'build', 'result'],
        ['20991231-zzz-0000', 'v1', '통과']
      ]
    })
    const p = await a.excel.preview('old.xlsx', file)
    expect(p.counts.itemsAdded).toBe(1)
    expect(p.issues.map((i) => [i.sheet, i.row, i.level])).toEqual([
      ['items', 3, 'error'],
      ['items', 4, 'error'],
      ['items', 5, 'error'],
      ['comments', 2, 'error'],
      ['runs', 2, 'error']
    ])
    // 기대·실제 결과가 비어도 옛 데이터는 받아 줌 (화면에서 고칠 때 검사)
    a.excel.apply(p.token)
    expect(a.db.prepare('SELECT count(*) AS n FROM items').get()).toEqual({ n: 1 })
  })

  it('번호가 겹치면 새 번호', async () => {
    new ItemRepository(a.db, ctx).create({ type: '요청사항', area: '검색', title: '기존' })
    const file = await sheetBook({
      items: [
        ['no', 'type', 'area', 'title'],
        [1, '요청사항', '검색', '번호 1 (겹침)'],
        [7, '요청사항', '검색', '번호 7']
      ]
    })
    await importInto(a.excel, file)
    expect(a.db.prepare('SELECT no, title FROM items ORDER BY no').all()).toEqual([
      { no: 1, title: '기존' },
      { no: 7, title: '번호 7' },
      { no: 8, title: '번호 1 (겹침)' }
    ])
  })

  it('config의 새 기능 영역은 추가되어 그 영역 항목도 받음', async () => {
    const file = await sheetBook({
      config: [['area'], ['기능 영역'], ['메일 읽기'], ['캘린더']],
      items: [
        ['type', 'area', 'title'],
        ['요청사항', '캘린더', '캘린더 연동']
      ]
    })
    const p = await a.excel.preview('x.xlsx', file)
    expect(p.counts).toMatchObject({ areasAdded: 1, itemsAdded: 1 })
    a.excel.apply(p.token)
    expect(a.db.prepare("SELECT 1 AS ok FROM areas WHERE name = '캘린더'").get()).toEqual({ ok: 1 })
  })
})

describe('미리보기·반영 절차', () => {
  it('엑셀이 아니거나 items 시트가 없으면 거부', async () => {
    await expect(a.excel.preview('x.xlsx', new TextEncoder().encode('hello'))).rejects.toThrow(
      DomainError
    )
    await expect(a.excel.preview('x.xlsx', await sheetBook({ Sheet1: [['a']] }))).rejects.toThrow(
      "'items' 시트"
    )
  })

  it('미리보기만으로는 DB가 바뀌지 않고, 토큰이 맞아야 반영', async () => {
    const file = await sheetBook({
      items: [
        ['type', 'area', 'title'],
        ['버그', '검색', 'x']
      ]
    })
    const p = await a.excel.preview('x.xlsx', file)
    expect(a.db.prepare('SELECT count(*) AS n FROM items').get()).toEqual({ n: 0 })
    expect(() => a.excel.apply('other')).toThrow(DomainError)
    a.excel.apply(p.token)
    expect(() => a.excel.apply(p.token)).toThrow(DomainError) // 두 번 반영 안 됨
    expect(a.db.prepare('SELECT count(*) AS n FROM items').get()).toEqual({ n: 1 })
  })

  it('사용자 설정이 없으면 가져오기 불가', async () => {
    user = { name: '', initials: '' }
    const file = await sheetBook({
      items: [
        ['type', 'area', 'title'],
        ['버그', '검색', 'x']
      ]
    })
    await expect(a.excel.preview('x.xlsx', file)).rejects.toMatchObject({
      error: { code: 'no_user' }
    })
  })
})

describe('내보낸 파일 모양', () => {
  it('1행 키, 2행 한글 이름, config 목록과 드롭다운', async () => {
    new ItemRepository(a.db, ctx).create({ type: '요청사항', area: '검색', title: 'x' })
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await buildWorkbook(loadExportData(a.db))) as unknown as ArrayBuffer)
    expect(wb.worksheets.map((w) => w.name)).toEqual(['items', 'comments', 'runs', 'config'])
    for (const [name, cols] of [
      ['items', ITEM_COLUMNS],
      ['comments', COMMENT_COLUMNS],
      ['runs', RUN_COLUMNS]
    ] as const) {
      const ws = wb.getWorksheet(name)!
      expect((ws.getRow(1).values as unknown[]).slice(1)).toEqual(cols.map((c) => c.key))
      expect((ws.getRow(2).values as unknown[]).slice(1)).toEqual(cols.map((c) => c.label))
    }
    const items = wb.getWorksheet('items')!
    expect(items.getCell('C3').value).toBe('요청사항')
    expect(items.getCell('Q3').numFmt).toBe('yyyy-mm-dd hh:mm')
    expect(items.getCell('C500').dataValidation).toMatchObject({
      type: 'list',
      formulae: ['config!$A$3:$A$52']
    })
    expect(wb.getWorksheet('config')!.getCell('B3').value).toBe('로그인·인증')
  })
})
