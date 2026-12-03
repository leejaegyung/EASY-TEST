import { ipcMain } from 'electron'
import { IpcChannel, type SaveSettingsResult, type SecretResult } from '../../shared/ipc'
import { isSecretKey } from '../../shared/settings'
import { SettingsValidationError, type SettingsStore } from '../settings/settingsStore'
import { secretStatus, type SecretStore } from '../settings/secretStore'

const MAX_SECRET_LENGTH = 4096

// renderer에서 온 값은 신뢰하지 않는다: 키·형식·길이를 main에서 다시 검사
export function registerSettingsIpc(settings: SettingsStore, secrets: SecretStore): void {
  ipcMain.handle(IpcChannel.GetSettings, () => settings.get())

  ipcMain.handle(IpcChannel.SaveSettings, (_e, input: unknown): SaveSettingsResult => {
    try {
      return { ok: true, settings: settings.save(input) }
    } catch (err) {
      if (err instanceof SettingsValidationError) return { ok: false, errors: err.errors }
      throw err
    }
  })

  ipcMain.handle(IpcChannel.GetSecretStatus, () => secretStatus(secrets))

  ipcMain.handle(IpcChannel.SetSecret, (_e, key: unknown, value: unknown): SecretResult => {
    if (!isSecretKey(key)) return { ok: false, message: '알 수 없는 항목입니다' }
    if (typeof value !== 'string' || value.length > MAX_SECRET_LENGTH) {
      return { ok: false, message: '값 형식이 올바르지 않습니다' }
    }
    try {
      secrets.set(key, value)
      return { ok: true, status: secretStatus(secrets) }
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle(IpcChannel.DeleteSecret, (_e, key: unknown): SecretResult => {
    if (!isSecretKey(key)) return { ok: false, message: '알 수 없는 항목입니다' }
    secrets.delete(key)
    return { ok: true, status: secretStatus(secrets) }
  })
}
