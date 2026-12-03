import { SECRET_KEYS, type SecretKey, type SecretStatus } from '../../shared/settings'
import { readJson, writeJsonAtomic } from './jsonFile'

/** Electron safeStorage와 같은 모양. 테스트에서는 가짜 구현을 넣는다 */
export interface Encryptor {
  isEncryptionAvailable(): boolean
  encryptString(plain: string): Buffer
  decryptString(encrypted: Buffer): string
}

/**
 * 토큰·시크릿 저장소 (secrets.json, 값은 safeStorage 암호문 base64).
 * Windows에서는 DPAPI로 현재 Windows 사용자만 복호화할 수 있다.
 * 앱 내부(main)용 키도 함께 둘 수 있도록 키 타입을 열어 둔다 (예: 3-2 OAuth refresh token).
 */
export class SecretStore<K extends string = SecretKey> {
  constructor(
    private readonly path: string,
    private readonly encryptor: Encryptor
  ) {}

  private readAll(): Record<string, string> {
    const data = readJson(this.path)
    return data && typeof data === 'object' ? (data as Record<string, string>) : {}
  }

  has(key: K): boolean {
    return typeof this.readAll()[key] === 'string'
  }

  /** main 프로세스 안에서만 호출 (동기화 모듈 등). renderer로 보내지 않는다 */
  get(key: K): string | null {
    const value = this.readAll()[key]
    if (typeof value !== 'string') return null
    try {
      return this.encryptor.decryptString(Buffer.from(value, 'base64'))
    } catch {
      return null // 다른 PC·계정에서 복사된 파일 등 복호화 불가
    }
  }

  set(key: K, plain: string): void {
    if (!this.encryptor.isEncryptionAvailable()) {
      throw new Error('이 PC에서 암호화 저장을 사용할 수 없어 비밀 값을 저장하지 않았습니다')
    }
    const value = plain.trim()
    if (!value) throw new Error('빈 값은 저장할 수 없습니다')
    const all = this.readAll()
    all[key] = this.encryptor.encryptString(value).toString('base64')
    writeJsonAtomic(this.path, all)
  }

  delete(key: K): void {
    const all = this.readAll()
    if (!(key in all)) return
    delete all[key]
    writeJsonAtomic(this.path, all)
  }
}

export function secretStatus(store: SecretStore<string>): SecretStatus {
  return Object.fromEntries(SECRET_KEYS.map((k) => [k, store.has(k)])) as SecretStatus
}
