import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  isDriveConfigured,
  isGitConfigured,
  type SecretKey,
  type SecretStatus,
  type Settings
} from '../../../shared/settings'
import type { SaveSettingsResult } from '../../../shared/ipc'

/** 저장된 설정의 단일 원본. 화면의 입력 중인 값(draft)은 SettingsView가 가진다 */
export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<Settings | null>(null)
  const secrets = ref<SecretStatus | null>(null)

  const driveReady = computed(
    () => !!settings.value && !!secrets.value && isDriveConfigured(settings.value, secrets.value)
  )
  const gitReady = computed(() => !!settings.value && isGitConfigured(settings.value))

  async function load(): Promise<void> {
    const [s, st] = await Promise.all([window.api.getSettings(), window.api.getSecretStatus()])
    settings.value = s
    secrets.value = st
  }

  async function save(next: Settings): Promise<SaveSettingsResult> {
    // Proxy를 IPC로 넘기면 복제 오류가 나므로 순수 객체로 변환
    const result = await window.api.saveSettings(JSON.parse(JSON.stringify(next)))
    if (result.ok) settings.value = result.settings
    return result
  }

  /** 성공하면 null, 실패하면 오류 메시지 */
  async function setSecret(key: SecretKey, value: string): Promise<string | null> {
    const result = await window.api.setSecret(key, value)
    if (!result.ok) return result.message
    secrets.value = result.status
    return null
  }

  async function deleteSecret(key: SecretKey): Promise<string | null> {
    const result = await window.api.deleteSecret(key)
    if (!result.ok) return result.message
    secrets.value = result.status
    return null
  }

  return { settings, secrets, driveReady, gitReady, load, save, setSecret, deleteSecret }
})
