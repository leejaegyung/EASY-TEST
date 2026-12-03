import { BrowserWindow, app, dialog, ipcMain, shell } from 'electron'
import type { DatabaseSync } from 'node:sqlite'
import { IpcChannel } from '../../shared/ipc'
import type { DataLocation } from '../data/dataLocation'
import { DomainError } from '../repo/errors'
import { toResult, toResultAsync } from './toResult'

/**
 * 데이터 폴더 조회·변경. 변경은 다시 시작해야 적용되므로, 적용 직후 앱을 다시 띄운다
 * (그 사이에 기록한 내용이 옛 위치에만 남지 않도록).
 */
export function registerDataLocationIpc(
  db: DatabaseSync,
  location: DataLocation,
  activeDir: string
): void {
  let restarting = false

  ipcMain.handle(IpcChannel.DataLocationGet, () => toResult(() => location.info(activeDir)))

  ipcMain.handle(IpcChannel.DataLocationPick, (e) =>
    toResultAsync(async () => {
      const win = BrowserWindow.fromWebContents(e.sender)
      const opts: Electron.OpenDialogOptions = {
        title: '데이터 폴더 선택',
        defaultPath: activeDir,
        properties: ['openDirectory', 'createDirectory']
      }
      const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
      const dir = r.filePaths[0]
      return r.canceled || !dir ? null : location.check(dir, activeDir)
    })
  )

  ipcMain.handle(IpcChannel.DataLocationCheckDefault, () =>
    toResult(() => location.check(location.defaultDir, activeDir))
  )

  ipcMain.handle(IpcChannel.DataLocationApply, (_e, dir: unknown, mode: unknown) =>
    toResult(() => {
      if (restarting) {
        throw new DomainError({ code: 'internal', message: '다시 시작하는 중입니다' })
      }
      if (typeof dir !== 'string' || (mode !== 'copy' && mode !== 'use')) {
        throw new DomainError({ code: 'internal', message: '요청 형식이 올바르지 않습니다' })
      }
      const result = location.move(db, dir, mode)
      restarting = true
      // 응답을 보낸 뒤 다시 시작 (E2E에서는 테스트가 직접 다시 띄운다)
      if (!process.env['MAILQA_NO_RELAUNCH']) {
        setTimeout(() => {
          db.close()
          app.relaunch()
          app.exit(0)
        }, 600)
      }
      return result
    })
  )

  ipcMain.handle(IpcChannel.DataLocationOpenFolder, () =>
    toResultAsync(async () => {
      const err = await shell.openPath(activeDir)
      if (err) throw new DomainError({ code: 'internal', message: `폴더를 열 수 없습니다: ${err}` })
      return null
    })
  )
}
