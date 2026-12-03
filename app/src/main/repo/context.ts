import { INITIALS_PATTERN, nowIso } from '../../shared/id'
import { DomainError } from './errors'

/** 저장소 작업에 필요한 현재 사용자와 시계 (테스트에서 바꿔 끼운다) */
export interface RepoContext {
  /** 설정 화면의 사용자. 없으면 등록·수정 불가 */
  currentUser(): { name: string; initials: string }
  now(): string
}

export function requireUser(user: { name: string; initials: string }): {
  name: string
  initials: string
} {
  if (!user.name || !INITIALS_PATTERN.test(user.initials)) {
    throw new DomainError({
      code: 'no_user',
      message: '설정 화면에서 이름과 이니셜을 먼저 입력하세요'
    })
  }
  return user
}

export const systemClock = (): string => nowIso()
