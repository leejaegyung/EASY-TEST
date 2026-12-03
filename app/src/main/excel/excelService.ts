import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type ExcelJS from 'exceljs'
import type { ExportResult, ImportCounts, ImportPreview } from '../../shared/excel'
import type { RepoContext } from '../repo/context'
import { DomainError } from '../repo/errors'
import { buildWorkbook, loadExportData } from './exporter'
import { applyImport, planImport } from './importer'
import { loadWorkbook } from './readSheets'

const fail = (message: string): DomainError =>
  new DomainError({ code: 'validation', message, fields: { file: message } })

/** 가져오기는 '미리보기 → 확인 → 반영' 두 단계. 미리보기한 파일을 반영 때까지 메모리에 둔다 */
export class ExcelService {
  private pending: { token: string; wb: ExcelJS.Workbook } | null = null

  constructor(
    private readonly db: DatabaseSync,
    private readonly ctx: RepoContext
  ) {}

  async preview(fileName: string, data: Uint8Array): Promise<ImportPreview> {
    let wb: ExcelJS.Workbook
    try {
      wb = await loadWorkbook(data)
    } catch {
      throw fail('엑셀(.xlsx) 파일을 읽을 수 없습니다')
    }
    if (!wb.getWorksheet('items')) {
      throw fail("'items' 시트가 없습니다. 템플릿 형식의 파일인지 확인하세요")
    }
    const plan = planImport(wb, this.db, this.ctx)
    const token = randomUUID()
    this.pending = { token, wb }
    return { token, fileName, counts: plan.counts, issues: plan.issues }
  }

  /** 미리보기 이후 DB가 바뀌었을 수 있으므로 반영 직전에 다시 계획한다 */
  apply(token: unknown): ImportCounts {
    if (!this.pending || this.pending.token !== token) {
      throw fail('가져오기를 처음부터 다시 진행하세요')
    }
    const plan = planImport(this.pending.wb, this.db, this.ctx)
    const counts = applyImport(plan, this.db)
    this.pending = null
    return counts
  }

  cancel(): void {
    this.pending = null
  }

  async exportAll(): Promise<{ data: Uint8Array; summary: Omit<ExportResult, 'fileName'> }> {
    const d = loadExportData(this.db)
    return {
      data: await buildWorkbook(d),
      summary: { items: d.items.length, comments: d.comments.length, runs: d.runs.length }
    }
  }
}
