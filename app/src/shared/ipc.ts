// main ↔ preload ↔ renderer 사이의 IPC 계약.
// 채널 이름과 타입은 이 파일 한 곳에서만 정의한다.
import type { SecretKey, SecretStatus, Settings, SettingsErrors } from './settings'

export const IpcChannel = {
  GetAppInfo: 'app:get-info',
  GetSettings: 'settings:get',
  SaveSettings: 'settings:save',
  GetSecretStatus: 'secrets:status',
  SetSecret: 'secrets:set',
  DeleteSecret: 'secrets:delete'
} as const

export interface AppInfo {
  name: string
  version: string
  /** 앱 데이터 위치 (%APPDATA%\<앱이름>) */
  userDataPath: string
  /** 이 PC에서 비밀 값 암호화 저장 가능 여부 */
  encryptionAvailable: boolean
}

export type SaveSettingsResult =
  { ok: true; settings: Settings } | { ok: false; errors: SettingsErrors }

export type SecretResult = { ok: true; status: SecretStatus } | { ok: false; message: string }

/** preload가 window.api로 노출하는 API */
export interface RendererApi {
  getAppInfo(): Promise<AppInfo>
  getSettings(): Promise<Settings>
  saveSettings(settings: Settings): Promise<SaveSettingsResult>
  getSecretStatus(): Promise<SecretStatus>
  /** 비밀 값은 쓰기만 가능하고 다시 읽을 수 없다 */
  setSecret(key: SecretKey, value: string): Promise<SecretResult>
  deleteSecret(key: SecretKey): Promise<SecretResult>
}
