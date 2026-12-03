import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  extractDriveFolderId,
  extractSpreadsheetId,
  isDriveConfigured,
  normalizeSettings,
  validateSettings
} from './settings'

const SHEET_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-xyz'

describe('Drive 주소에서 ID 추출', () => {
  it('구글 시트 주소', () => {
    expect(
      extractSpreadsheetId(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit#gid=0`)
    ).toBe(SHEET_ID)
  })
  it('ID만 넣으면 그대로', () => {
    expect(extractSpreadsheetId(`  ${SHEET_ID} `)).toBe(SHEET_ID)
  })
  it('폴더 주소 (folders/ 와 ?id= 형식)', () => {
    expect(
      extractDriveFolderId('https://drive.google.com/drive/folders/1FolderId_abc-123?usp=sharing')
    ).toBe('1FolderId_abc-123')
    expect(extractDriveFolderId('https://drive.google.com/open?id=1FolderId_abc-123')).toBe(
      '1FolderId_abc-123'
    )
  })
})

describe('normalizeSettings', () => {
  it('빈 값·잘못된 값이면 기본값', () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS)
    expect(normalizeSettings('broken')).toEqual(DEFAULT_SETTINGS)
  })

  it('공백 제거, 이니셜 소문자, 알 수 없는 필드 제거', () => {
    const s = normalizeSettings({
      user: { name: ' 팀원1 ', initials: 'SJS', extra: 1 },
      hacked: true
    })
    expect(s.user).toEqual({ name: '팀원1', initials: 'sjs' })
    expect(s).not.toHaveProperty('hacked')
  })

  it('저장소 주소 전체를 붙여 넣으면 서버와 경로로 나눔', () => {
    const s = normalizeSettings({
      git: { repository: 'https://git.example.com/mail/mail-server.git' }
    })
    expect(s.git.serverUrl).toBe('https://git.example.com')
    expect(s.git.repository).toBe('mail/mail-server')
  })

  it('서버 주소 끝 슬래시 제거, 알 수 없는 provider는 기본값', () => {
    const s = normalizeSettings({ git: { serverUrl: 'https://git.example.com/', provider: 'svn' } })
    expect(s.git.serverUrl).toBe('https://git.example.com')
    expect(s.git.provider).toBe('gitlab')
  })
})

describe('validateSettings', () => {
  it('기본값(미설정)은 통과', () => {
    expect(validateSettings(DEFAULT_SETTINGS)).toEqual({})
  })

  it('형식 오류를 필드별로 알려줌', () => {
    const s = normalizeSettings({
      user: { initials: 'a' },
      drive: { spreadsheetId: 'short', oauthClientId: 'abc' },
      git: { serverUrl: 'ftp://x', repository: 'noslash' }
    })
    expect(Object.keys(validateSettings(s)).sort()).toEqual([
      'drive.oauthClientId',
      'drive.spreadsheetId',
      'git.repository',
      'git.serverUrl',
      'user.initials'
    ])
  })

  it('올바른 값은 통과', () => {
    const s = normalizeSettings({
      user: { name: '팀원1', initials: 'sjs' },
      drive: {
        spreadsheetId: SHEET_ID,
        attachmentsFolderId: '1FolderId_abc-123',
        oauthClientId: '123-abc.apps.googleusercontent.com'
      },
      git: {
        provider: 'gitea',
        serverUrl: 'http://192.168.0.10:3000',
        repository: 'mail/mail-server'
      }
    })
    expect(validateSettings(s)).toEqual({})
  })
})

describe('isDriveConfigured', () => {
  const s = normalizeSettings({
    drive: { spreadsheetId: SHEET_ID, oauthClientId: '1.apps.googleusercontent.com' }
  })
  it('클라이언트 시크릿까지 있어야 설정 완료', () => {
    expect(
      isDriveConfigured(s, { 'drive.oauthClientSecret': false, 'git.accessToken': false })
    ).toBe(false)
    expect(
      isDriveConfigured(s, { 'drive.oauthClientSecret': true, 'git.accessToken': false })
    ).toBe(true)
  })
})
