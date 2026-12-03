import { app, shell, BrowserWindow, dialog, ipcMain, safeStorage } from 'electron'
import { join } from 'path'
import icon from '../../resources/icon.png?asset'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { IpcChannel, type AppInfo } from '../shared/ipc'
import { SettingsStore } from './settings/settingsStore'
import { SecretStore } from './settings/secretStore'
import { registerSettingsIpc } from './ipc/settingsIpc'
import type { DatabaseSync } from 'node:sqlite'
import { openDatabase } from './db/database'
import { getSchemaVersion } from './db/migrations'
import { registerDataIpc } from './ipc/dataIpc'
import { ItemRepository } from './repo/itemRepository'
import { ActivityRepository } from './repo/activityRepository'
import { ConfigRepository } from './repo/configRepository'
import { systemClock, type RepoContext } from './repo/context'
import { AttachmentStore } from './attachments/attachmentStore'
import { AttachmentService } from './attachments/attachmentService'
import { ExcelService } from './excel/excelService'
import { registerExcelIpc } from './ipc/excelIpc'
import { ATTACHMENTS_DIR, DataLocation } from './data/dataLocation'
import { registerDataLocationIpc } from './ipc/dataLocationIpc'

const APP_USER_MODEL_ID = 'com.gemiso.mailqa'

// E2E 테스트 등에서 실제 사용자 데이터와 분리할 때 사용
if (process.env['MAILQA_USER_DATA']) {
  app.setPath('userData', process.env['MAILQA_USER_DATA'])
}

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    autoHideMenuBar: true,
    title: '메일 QA 관리',
    icon, // 창 제목줄·작업표시줄 (개발 실행에서도 앱 아이콘이 보이도록)
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow.show())

  // 새 창은 열지 않고, http(s) 링크만 기본 브라우저로 연다 (Drive 첨부, 커밋 링크 등)
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })

  // 앱 화면 밖으로 이동하지 않도록 막는다
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env['ELECTRON_RENDERER_URL']
    if (!(is.dev && devUrl && url.startsWith(devUrl))) event.preventDefault()
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function registerIpcHandlers(db: DatabaseSync, location: DataLocation): void {
  const dataDir = location.dir
  const dbPath = location.info(dataDir).dbPath
  ipcMain.handle(IpcChannel.GetAppInfo, (): AppInfo => ({
    name: app.getName(),
    version: app.getVersion(),
    userDataPath: app.getPath('userData'),
    encryptionAvailable: safeStorage.isEncryptionAvailable(),
    dbPath,
    schemaVersion: getSchemaVersion(db)
  }))

  const userData = app.getPath('userData')
  const settings = new SettingsStore(join(userData, 'settings.json'))
  registerSettingsIpc(settings, new SecretStore(join(userData, 'secrets.json'), safeStorage))

  // 등록·수정자는 설정 화면의 사용자 (저장할 때마다 최신 값 사용)
  const ctx: RepoContext = { currentUser: () => settings.get().user, now: systemClock }
  const items = new ItemRepository(db, ctx)
  const attachmentStore = new AttachmentStore(join(dataDir, ATTACHMENTS_DIR))
  registerDataIpc({
    items,
    activity: new ActivityRepository(db, ctx),
    config: new ConfigRepository(db),
    attachmentStore,
    attachments: new AttachmentService(items, attachmentStore)
  })
  registerExcelIpc(new ExcelService(db, ctx))
  registerDataLocationIpc(db, location, dataDir)
}

/**
 * 데이터 폴더의 DB를 연다. 지정한 폴더를 열 수 없으면(네트워크 드라이브 끊김 등)
 * 다시 시도 / 기본 위치로 열기 / 종료 중에서 고르게 한다.
 */
function openDataOrAsk(location: DataLocation): DatabaseSync | null {
  for (;;) {
    const info = location.info()
    try {
      return openDatabase(info.dbPath)
    } catch (err) {
      const message = `${(err as Error).message}

파일: ${info.dbPath}`
      // 창이 뜨기 전이라 안내 창이 다른 창 뒤에 숨지 않게 앞으로 가져온다
      app.focus({ steal: true })
      if (info.isDefault) {
        dialog.showErrorBox('DB를 열 수 없습니다', message)
        return null
      }
      const choice = dialog.showMessageBoxSync({
        type: 'error',
        title: '데이터 폴더를 열 수 없습니다',
        message: '설정한 데이터 폴더를 열 수 없습니다',
        detail: `${message}

'기본 위치로 열기'를 누르면 기본 폴더(${info.defaultDir})의 데이터로 시작합니다. 설정한 폴더의 데이터는 그대로 남습니다.`,
        buttons: ['다시 시도', '기본 위치로 열기', '종료'],
        defaultId: 0,
        cancelId: 2,
        noLink: true
      })
      if (choice === 1) location.reset()
      else if (choice === 2) return null
    }
  }
}

// 두 번째 실행 시 새 창 대신 기존 창을 앞으로
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows()
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })

  app.whenReady().then(() => {
    electronApp.setAppUserModelId(APP_USER_MODEL_ID)

    // 개발 중 F12로 DevTools, 배포본에서는 Ctrl+R 새로고침 차단
    app.on('browser-window-created', (_, window) => {
      optimizer.watchWindowShortcuts(window)
    })

    const location = new DataLocation(app.getPath('userData'))
    const db = openDataOrAsk(location)
    if (!db) {
      app.exit(1)
      return
    }
    app.on('will-quit', () => db.close())

    registerIpcHandlers(db, location)
    createWindow()
  })

  app.on('window-all-closed', () => app.quit())
}
