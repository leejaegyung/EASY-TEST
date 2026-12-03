import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import type { ColumnDef } from '../../shared/columns'

/**
 * xlsx 읽기. exceljs는 셀 메모(comment) 경로가 절대 경로인 파일(openpyxl·일부 도구가 만든 파일)을
 * 읽다가 실패하므로, 가져오기에 필요 없는 메모 연결을 메모리에서 떼어 낸 뒤 읽는다.
 */
export async function loadWorkbook(data: Uint8Array | ArrayBuffer): Promise<ExcelJS.Workbook> {
  const zip = await JSZip.loadAsync(data)
  const rels = Object.keys(zip.files).filter((n) => /^xl\/worksheets\/_rels\/.+\.rels$/.test(n))
  for (const name of rels) {
    const xml = await zip.file(name)!.async('string')
    zip.file(
      name,
      xml.replace(/<Relationship\b[^>]*relationships\/(comments|vmlDrawing)"[^>]*\/>/g, '')
    )
  }
  const wb = new ExcelJS.Workbook()
  // exceljs 타입은 Node Buffer를 요구하지만 Uint8Array도 그대로 동작
  await wb.xlsx.load((await zip.generateAsync({ type: 'uint8array' })) as unknown as ArrayBuffer)
  return wb
}

export interface SheetRow {
  /** 엑셀 행 번호 (오류 안내용) */
  row: number
  values: Record<string, unknown>
}

/** 셀 값을 단순 값으로 (서식 있는 글자·링크·수식 결과 등) */
export function plainValue(v: ExcelJS.CellValue): unknown {
  if (v === null || v === undefined) return null
  if (v instanceof Date || typeof v !== 'object') return typeof v === 'string' ? v.trim() : v
  if ('richText' in v)
    return v.richText
      .map((t) => t.text)
      .join('')
      .trim()
  if ('hyperlink' in v) return typeof v.text === 'string' ? v.text.trim() : v.hyperlink
  if ('formula' in v || 'sharedFormula' in v)
    return plainValue((v as { result?: ExcelJS.CellValue }).result ?? null)
  if ('error' in v) return null
  return null
}

/**
 * 1행 = 필드 키. 2행이 한글 이름 줄이면 건너뛰고 그 아래부터 데이터.
 * 열 순서가 바뀌어도 키로 찾는다. 빈 행은 건너뛴다.
 */
export function readSheet(ws: ExcelJS.Worksheet | undefined, columns: ColumnDef[]): SheetRow[] {
  if (!ws) return []
  const keyByCol = new Map<number, string>()
  const known = new Set(columns.map((c) => c.key))
  ws.getRow(1).eachCell((cell, col) => {
    const key = String(plainValue(cell.value) ?? '')
      .trim()
      .toLowerCase()
    if (known.has(key)) keyByCol.set(col, key)
  })
  if (!keyByCol.size) return []

  const labelOf = new Map(columns.map((c) => [c.key, c.label]))
  const rows: SheetRow[] = []
  for (let r = 2; r <= ws.rowCount; r++) {
    const values: Record<string, unknown> = {}
    let filled = 0
    let labels = 0
    for (const [col, key] of keyByCol) {
      const v = plainValue(ws.getRow(r).getCell(col).value)
      values[key] = v
      if (v !== null && v !== '') filled++
      if (v === labelOf.get(key)) labels++
    }
    if (!filled) continue
    if (r === 2 && labels >= Math.ceil(filled / 2)) continue // 한글 이름 줄
    rows.push({ row: r, values })
  }
  return rows
}
