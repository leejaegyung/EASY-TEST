import { normalizeSettings, validateSettings, type Settings } from '../../shared/settings'
import { readJson, writeJsonAtomic } from './jsonFile'

export class SettingsValidationError extends Error {
  constructor(readonly errors: Record<string, string | undefined>) {
    super('설정 값 형식이 올바르지 않습니다')
  }
}

/** settings.json (평문). 비밀 값은 SecretStore에 둔다 */
export class SettingsStore {
  private cache: Settings | null = null

  constructor(private readonly path: string) {}

  get(): Settings {
    if (!this.cache) this.cache = normalizeSettings(readJson(this.path))
    return structuredClone(this.cache)
  }

  /** 정리·검사 후 저장하고, 저장된 값을 돌려준다 */
  save(input: unknown): Settings {
    const next = normalizeSettings(input)
    const errors = validateSettings(next)
    if (Object.keys(errors).length > 0) throw new SettingsValidationError(errors)
    writeJsonAtomic(this.path, next)
    this.cache = next
    return structuredClone(next)
  }
}
