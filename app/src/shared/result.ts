// IPC 응답 형식. 예상된 실패(입력 오류·충돌 등)는 예외 대신 값으로 돌려준다.
import type { Item } from './domain'
import type { FieldErrors } from './items'

export type ApiError =
  | { code: 'validation'; message: string; fields: FieldErrors }
  | { code: 'not_found'; message: string }
  /** 다른 사람이 먼저 수정함. current = 지금 저장된 값 */
  | { code: 'conflict'; message: string; current: Item }
  /** 설정에 이름·이니셜이 없음 */
  | { code: 'no_user'; message: string }
  | { code: 'internal'; message: string }

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError }
