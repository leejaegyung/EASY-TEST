import type { ApiError } from '../../shared/result'

/** 사용자에게 그대로 보여줄 수 있는 예상된 실패. IPC 계층에서 ApiResult로 바뀐다 */
export class DomainError extends Error {
  constructor(readonly error: ApiError) {
    super(error.message)
  }
}

export const notFound = (what: string): DomainError =>
  new DomainError({ code: 'not_found', message: `${what}을(를) 찾을 수 없습니다` })

export const invalid = (fields: Record<string, string | undefined>): DomainError =>
  new DomainError({ code: 'validation', message: '입력 값을 확인해 주세요', fields })
