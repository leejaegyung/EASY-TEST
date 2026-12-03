import { app, shell, BrowserWindow, ipcMain, safeStorage } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { IpcChannel, type AppInfo } from '../shared/ipc'
import { SettingsStore } from './settings/settingsStore'
import { SecretStore } from './settings/secretStore'
import { registerSettingsIpc } from './ipc/settingsIpc'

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

function registerIpcHandlers(): void {
  ipcMain.handle(IpcChannel.GetAppInfo, (): AppInfo => ({
    name: app.getName(),
    version: app.getVersion(),
    userDataPath: app.getPath('userData'),
    encryptionAvailable: safeStorage.isEncryptionAvailable()
  }))

  const userData = app.getPath('userData')
  registerSettingsIpc(
    new SettingsStore(join(userData, 'settings.json')),
    new SecretStore(join(userData, 'secrets.json'), safeStorage)
  )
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

    registerIpcHandlers()
    createWindow()
  })

  app.on('window-all-closed', () => app.quit())
}
