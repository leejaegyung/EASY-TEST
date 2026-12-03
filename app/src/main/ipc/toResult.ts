import type { ApiResult } from '../../shared/result'
import { DomainError } from '../repo/errors'

/** 핸들러 실행 결과를 ApiResult로 감싼다. 예상 못 한 오류는 내부 내용을 숨기고 로그로 남긴다 */
export function toResult<T>(fn: () => T): ApiResult<T> {
  try {
    return { ok: true, data: fn() }
  } catch (err) {
    if (err instanceof DomainError) return { ok: false, error: err.error }
    console.error('[ipc] unexpected error', err)
    return { ok: false, error: { code: 'internal', message: '처리 중 오류가 발생했습니다' } }
  }
}

export async function toResultAsync<T>(fn: () => Promise<T>): Promise<ApiResult<T>> {
  try {
    return { ok: true, data: await fn() }
  } catch (err) {
    if (err instanceof DomainError) return { ok: false, error: err.error }
    console.error('[ipc] unexpected error', err)
    return { ok: false, error: { code: 'internal', message: '처리 중 오류가 발생했습니다' } }
  }
}
