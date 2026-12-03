import { BrowserWindow, app, dialog, ipcMain } from 'electron'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { IpcChannel } from '../../shared/ipc'
import type { ExcelService } from '../excel/excelService'
import { exportFileName } from '../excel/exporter'
import { DomainError } from '../repo/errors'
import { toResult, toResultAsync } from './toResult'

const MAX_IMPORT_BYTES = 50 * 1024 * 1024
const XLSX_FILTER = [{ name: 'Excel 통합 문서', extensions: ['xlsx'] }]

// 파일 경로는 main에서만 다룬다 (renderer는 선택 창을 띄워 달라고만 요청)
export function registerExcelIpc(excel: ExcelService): void {
  const owner = (e: Electron.IpcMainInvokeEvent): BrowserWindow | undefined =>
    BrowserWindow.fromWebContents(e.sender) ?? undefined

  ipcMain.handle(IpcChannel.ExcelImportPick, (e) =>
    toResultAsync(async () => {
      const win = owner(e)
      const opts: Electron.OpenDialogOptions = {
        title: '가져올 엑셀 파일',
        filters: XLSX_FILTER,
        properties: ['openFile']
      }
      const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
      const path = r.filePaths[0]
      if (r.canceled || !path) return null
      if ((await stat(path)).size > MAX_IMPORT_BYTES) {
        const message = '50MB가 넘는 파일은 가져올 수 없습니다'
        throw new DomainError({ code: 'validation', message, fields: { file: message } })
      }
      return excel.preview(basename(path), await readFile(path))
    })
  )
  ipcMain.handle(IpcChannel.ExcelImportApply, (_e, token: unknown) =>
    toResult(() => excel.apply(token))
  )
  ipcMain.handle(IpcChannel.ExcelImportCancel, () => excel.cancel())

  ipcMain.handle(IpcChannel.ExcelExport, (e) =>
    toResultAsync(async () => {
      const win = owner(e)
      const opts: Electron.SaveDialogOptions = {
        title: '엑셀로 내보내기',
        defaultPath: join(app.getPath('documents'), exportFileName()),
        filters: XLSX_FILTER
      }
      const r = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
      if (r.canceled || !r.filePath) return null
      const { data, summary } = await excel.exportAll()
      try {
        await writeFile(r.filePath, data)
      } catch (err) {
        const busy = (err as NodeJS.ErrnoException).code === 'EBUSY'
        throw new DomainError({
          code: 'internal',
          message: busy
            ? '파일이 엑셀에서 열려 있어 저장할 수 없습니다. 닫고 다시 시도하세요'
            : '파일을 저장할 수 없습니다'
        })
      }
      return { fileName: basename(r.filePath), ...summary }
    })
  )
}
