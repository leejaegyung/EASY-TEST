import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SettingsStore, SettingsValidationError } from './settingsStore'
import { SecretStore, secretStatus, type Encryptor } from './secretStore'

// 실제 safeStorage 대신 쓰는 가짜 암호화 (뒤집기 + 접두어)
const fakeEncryptor = (available = true): Encryptor => ({
  isEncryptionAvailable: () => available,
  encryptString: (s) => Buffer.from('enc:' + [...s].reverse().join('')),
  decryptString: (b) => {
    const t = b.toString()
    if (!t.startsWith('enc:')) throw new Error('bad')
    return [...t.slice(4)].reverse().join('')
  }
})

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'mailqa-test-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('SettingsStore', () => {
  it('파일이 없으면 기본값, 저장 후 다시 열면 같은 값', () => {
    const path = join(dir, 'settings.json')
    expect(new SettingsStore(path).get().git.defaultBranch).toBe('main')

    new SettingsStore(path).save({ user: { name: '팀원1', initials: 'SJS' } })
    const reopened = new SettingsStore(path).get()
    expect(reopened.user).toEqual({ name: '팀원1', initials: 'sjs' })
  })

  it('형식 오류면 저장하지 않음', () => {
    const path = join(dir, 'settings.json')
    const store = new SettingsStore(path)
    expect(() => store.save({ git: { serverUrl: 'not a url' } })).toThrow(SettingsValidationError)
    expect(store.get().git.serverUrl).toBe('')
  })

  it('깨진 파일은 기본값으로 읽음', () => {
    const path = join(dir, 'settings.json')
    writeFileSync(path, '{ broken')
    expect(new SettingsStore(path).get().user.name).toBe('')
  })

  it('get()이 돌려준 객체를 바꿔도 저장소 값은 그대로', () => {
    const store = new SettingsStore(join(dir, 'settings.json'))
    store.get().user.name = '변경'
    expect(store.get().user.name).toBe('')
  })
})

describe('SecretStore', () => {
  it('암호화해서 저장하고 main에서만 복호화', () => {
    const path = join(dir, 'secrets.json')
    const store = new SecretStore(path, fakeEncryptor())
    store.set('git.accessToken', '  glpat-secret  ')

    expect(readFileSync(path, 'utf8')).not.toContain('glpat-secret')
    expect(new SecretStore(path, fakeEncryptor()).get('git.accessToken')).toBe('glpat-secret')
    expect(secretStatus(store)).toEqual({
      'drive.oauthClientSecret': false,
      'git.accessToken': true
    })
  })

  it('삭제', () => {
    const store = new SecretStore(join(dir, 'secrets.json'), fakeEncryptor())
    store.set('drive.oauthClientSecret', 'x')
    store.delete('drive.oauthClientSecret')
    expect(store.has('drive.oauthClientSecret')).toBe(false)
  })

  it('암호화를 못 쓰는 PC에서는 평문으로 저장하지 않고 실패', () => {
    const path = join(dir, 'secrets.json')
    const store = new SecretStore(path, fakeEncryptor(false))
    expect(() => store.set('git.accessToken', 'x')).toThrow()
    expect(store.has('git.accessToken')).toBe(false)
  })

  it('복호화할 수 없는 값은 null (다른 PC에서 복사한 파일 등)', () => {
    const path = join(dir, 'secrets.json')
    writeFileSync(
      path,
      JSON.stringify({ 'git.accessToken': Buffer.from('plain').toString('base64') })
    )
    expect(new SecretStore(path, fakeEncryptor()).get('git.accessToken')).toBeNull()
  })

  it('빈 값은 저장하지 않음', () => {
    const store = new SecretStore(join(dir, 'secrets.json'), fakeEncryptor())
    expect(() => store.set('git.accessToken', '   ')).toThrow()
  })
})
