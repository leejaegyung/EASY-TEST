// 앱 설정 (사용자, Google Drive, Git) — main·renderer 공용 타입과 순수 함수.
// 비밀 값(토큰·시크릿)은 여기에 두지 않고 SecretKey로 따로 관리한다.

export const GIT_PROVIDERS = ['gitlab', 'gitea', 'github', 'other'] as const
export type GitProvider = (typeof GIT_PROVIDERS)[number]

export const GIT_PROVIDER_LABELS: Record<GitProvider, string> = {
  gitlab: 'GitLab',
  gitea: 'Gitea',
  github: 'GitHub / GitHub Enterprise',
  other: '기타'
}

export interface UserSettings {
  /** 화면 표시 이름 (config 시트 users 목록과 같은 값) */
  name: string
  /** ID 생성용 이니셜 (영문 소문자·숫자 2~5자) */
  initials: string
}

export interface DriveSettings {
  /** 데이터 원본 구글 시트 ID */
  spreadsheetId: string
  /** 첨부 파일 상위 폴더 ID */
  attachmentsFolderId: string
  /** Google Cloud OAuth 클라이언트 ID (데스크톱 앱 유형) */
  oauthClientId: string
}

export interface GitSettings {
  provider: GitProvider
  /** 서버 주소 (예: https://git.gemiso.com) */
  serverUrl: string
  /** 저장소 경로 (예: mail/mail-server) */
  repository: string
  /** 커밋 목록을 읽을 기본 브랜치 */
  defaultBranch: string
}

export interface Settings {
  user: UserSettings
  drive: DriveSettings
  git: GitSettings
}

export const DEFAULT_SETTINGS: Settings = {
  user: { name: '', initials: '' },
  drive: { spreadsheetId: '', attachmentsFolderId: '', oauthClientId: '' },
  git: { provider: 'gitlab', serverUrl: '', repository: '', defaultBranch: 'main' }
}

/** 화면에서 입력할 수 있는 비밀 값 */
export const SECRET_KEYS = ['drive.oauthClientSecret', 'git.accessToken'] as const
export type SecretKey = (typeof SECRET_KEYS)[number]
/** 비밀 값은 renderer로 내보내지 않고 저장 여부만 알려준다 */
export type SecretStatus = Record<SecretKey, boolean>

export function isSecretKey(value: unknown): value is SecretKey {
  return typeof value === 'string' && (SECRET_KEYS as readonly string[]).includes(value)
}

/** 구글 시트 주소를 붙여 넣어도 ID만 남긴다 */
export function extractSpreadsheetId(input: string): string {
  const v = input.trim()
  const m = v.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/)
  return m ? m[1] : v
}

/** Drive 폴더 주소를 붙여 넣어도 ID만 남긴다 */
export function extractDriveFolderId(input: string): string {
  const v = input.trim()
  const m = v.match(/\/folders\/([a-zA-Z0-9_-]+)/) ?? v.match(/[?&]id=([a-zA-Z0-9_-]+)/)
  return m ? m[1] : v
}

/** 저장소 주소 전체를 붙여 넣으면 서버 주소와 경로로 나눈다 */
export function splitRepositoryUrl(
  input: string
): { serverUrl: string; repository: string } | null {
  const m = input.trim().match(/^(https?:\/\/[^/]+)\/(.+?)(?:\.git)?\/?$/i)
  return m ? { serverUrl: m[1], repository: m[2] } : null
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * 저장 전 정리. 알 수 없는 필드는 버리고, 빠진 필드는 기본값으로 채운다.
 * renderer에서 온 값과 파일에서 읽은 값 모두 이 함수를 거친다.
 */
export function normalizeSettings(raw: unknown): Settings {
  const r = (raw ?? {}) as Partial<Record<keyof Settings, Record<string, unknown>>>
  const user = r.user ?? {}
  const drive = r.drive ?? {}
  const git = r.git ?? {}

  let serverUrl = asString(git.serverUrl).replace(/\/+$/, '')
  let repository = asString(git.repository)
    .replace(/^\/+|\/+$/g, '')
    .replace(/\.git$/i, '')
  const split = splitRepositoryUrl(repository)
  if (split) ({ serverUrl, repository } = split)

  const provider = GIT_PROVIDERS.find((p) => p === git.provider) ?? DEFAULT_SETTINGS.git.provider

  return {
    user: {
      name: asString(user.name),
      initials: asString(user.initials).toLowerCase()
    },
    drive: {
      spreadsheetId: extractSpreadsheetId(asString(drive.spreadsheetId)),
      attachmentsFolderId: extractDriveFolderId(asString(drive.attachmentsFolderId)),
      oauthClientId: asString(drive.oauthClientId)
    },
    git: {
      provider,
      serverUrl,
      repository,
      defaultBranch: asString(git.defaultBranch) || DEFAULT_SETTINGS.git.defaultBranch
    }
  }
}

export type SettingsErrors = Partial<Record<string, string>>

/** 입력 형식 검사. 빈 값은 '아직 설정 안 함'으로 보고 허용한다. 키는 'user.initials' 형식 */
export function validateSettings(s: Settings): SettingsErrors {
  const errors: SettingsErrors = {}
  if (s.user.initials && !/^[a-z0-9]{2,5}$/.test(s.user.initials)) {
    errors['user.initials'] = '영문 소문자·숫자 2~5자'
  }
  if (s.drive.spreadsheetId && !/^[a-zA-Z0-9_-]{20,}$/.test(s.drive.spreadsheetId)) {
    errors['drive.spreadsheetId'] = '구글 시트 주소 또는 ID를 붙여 넣으세요'
  }
  if (s.drive.attachmentsFolderId && !/^[a-zA-Z0-9_-]{10,}$/.test(s.drive.attachmentsFolderId)) {
    errors['drive.attachmentsFolderId'] = 'Drive 폴더 주소 또는 ID를 붙여 넣으세요'
  }
  if (s.drive.oauthClientId && !s.drive.oauthClientId.endsWith('.apps.googleusercontent.com')) {
    errors['drive.oauthClientId'] = '…apps.googleusercontent.com 으로 끝나는 클라이언트 ID'
  }
  if (s.git.serverUrl && !/^https?:\/\/[^\s/]+(:\d+)?(\/[^\s]*)?$/i.test(s.git.serverUrl)) {
    errors['git.serverUrl'] = 'http:// 또는 https:// 로 시작하는 주소'
  }
  if (s.git.repository && !/^[\w.-]+(\/[\w.-]+)+$/.test(s.git.repository)) {
    errors['git.repository'] = '그룹/저장소 형식 (예: mail/mail-server)'
  }
  if (!/^[\w./-]+$/.test(s.git.defaultBranch)) {
    errors['git.defaultBranch'] = '브랜치 이름 형식이 아닙니다'
  }
  return errors
}

/** 연결 정보가 모두 들어갔는지 (3단계 동기화 시작 조건) */
export function isDriveConfigured(s: Settings, secrets: SecretStatus): boolean {
  return Boolean(
    s.drive.spreadsheetId && s.drive.oauthClientId && secrets['drive.oauthClientSecret']
  )
}

export function isGitConfigured(s: Settings): boolean {
  return Boolean(s.git.serverUrl && s.git.repository)
}
