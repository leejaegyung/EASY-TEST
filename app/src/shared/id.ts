// 항목·코멘트·실행 이력 ID: YYYYMMDD-이니셜-4자리hex (예: 20261203-sjs-4f2a)
// 여러 명이 동시에 등록해도 겹치지 않도록 순번 대신 사용한다.
// 엑셀 README 시트의 ID 생성기와 같은 형식.

export const ID_PATTERN = /^\d{8}-[a-z0-9]{2,5}-[0-9a-f]{4}$/
export const INITIALS_PATTERN = /^[a-z0-9]{2,5}$/

export function isValidId(id: string): boolean {
  return ID_PATTERN.test(id)
}

/** 로컬 날짜 기준 YYYYMMDD (KST PC에서 자정 직후에도 한국 날짜) */
export function formatIdDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}${m}${d}`
}

function randomHex4(): string {
  const buf = new Uint16Array(1)
  globalThis.crypto.getRandomValues(buf)
  return buf[0].toString(16).padStart(4, '0')
}

export interface GenerateIdOptions {
  now?: Date
  /** 이미 쓰인 ID인지 확인. 겹치면 다시 뽑는다 */
  exists?: (id: string) => boolean
  random?: () => string
  maxAttempts?: number
}

export function generateId(initials: string, options: GenerateIdOptions = {}): string {
  const ini = initials.trim().toLowerCase()
  if (!INITIALS_PATTERN.test(ini)) {
    throw new Error('이니셜은 영문 소문자·숫자 2~5자여야 합니다 (설정 화면에서 입력)')
  }
  const { now = new Date(), exists = () => false, random = randomHex4, maxAttempts = 20 } = options
  const prefix = `${formatIdDate(now)}-${ini}-`
  for (let i = 0; i < maxAttempts; i++) {
    const id = prefix + random()
    if (!exists(id)) return id
  }
  // 하루 한 사람이 65,536개 중 대부분을 써야 도달하는 상황
  throw new Error('사용 가능한 ID를 만들지 못했습니다')
}

/** 현재 시각을 로컬 시간대 오프셋이 붙은 ISO 8601로 (예: 2026-12-03T10:30:00.000+09:00) */
export function nowIso(date: Date = new Date()): string {
  const offsetMin = -date.getTimezoneOffset()
  const sign = offsetMin >= 0 ? '+' : '-'
  const abs = Math.abs(offsetMin)
  const pad = (n: number, w = 2): string => String(n).padStart(w, '0')
  const local = new Date(date.getTime() + offsetMin * 60_000)
  return (
    `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}` +
    `T${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}:${pad(local.getUTCSeconds())}` +
    `.${pad(local.getUTCMilliseconds(), 3)}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  )
}
