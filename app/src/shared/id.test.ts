import { describe, expect, it } from 'vitest'
import { formatIdDate, generateId, isValidId, nowIso } from './id'

describe('generateId', () => {
  const now = new Date(2026, 11, 3, 0, 5) // 로컬 2026-12-03 00:05

  it('YYYYMMDD-이니셜-4자리hex 형식', () => {
    const id = generateId('sjs', { now })
    expect(id).toMatch(/^20261203-sjs-[0-9a-f]{4}$/)
    expect(isValidId(id)).toBe(true)
  })

  it('이니셜은 소문자로 맞춤', () => {
    expect(generateId(' SJS ', { now, random: () => '00ab' })).toBe('20261203-sjs-00ab')
  })

  it('이니셜 형식이 틀리면 오류', () => {
    expect(() => generateId('', { now })).toThrow()
    expect(() => generateId('a', { now })).toThrow()
    expect(() => generateId('홍길동', { now })).toThrow()
  })

  it('이미 있는 ID면 다시 뽑음', () => {
    const seq = ['aaaa', 'aaaa', 'bbbb']
    const taken = new Set(['20261203-sjs-aaaa'])
    const id = generateId('sjs', { now, random: () => seq.shift()!, exists: (i) => taken.has(i) })
    expect(id).toBe('20261203-sjs-bbbb')
  })

  it('계속 겹치면 무한 반복하지 않고 오류', () => {
    expect(() => generateId('sjs', { now, exists: () => true, maxAttempts: 5 })).toThrow()
  })

  it('난수 부분이 고르게 나옴 (1000개 중 중복 거의 없음)', () => {
    const ids = new Set(Array.from({ length: 1000 }, () => generateId('sjs', { now })))
    expect(ids.size).toBeGreaterThan(980)
  })
})

describe('날짜', () => {
  it('formatIdDate는 로컬 날짜', () => {
    expect(formatIdDate(new Date(2026, 0, 5, 23, 59))).toBe('20260105')
  })

  it('nowIso는 로컬 오프셋이 붙은 ISO 8601, 같은 시각을 가리킴', () => {
    const d = new Date(Date.UTC(2026, 11, 3, 1, 30, 0, 7))
    const iso = nowIso(d)
    expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}[+-]\d{2}:\d{2}$/)
    expect(new Date(iso).getTime()).toBe(d.getTime())
  })
})

describe('isValidId', () => {
  it.each([
    ['20261203-sjs-4f2a', true],
    ['20261203-SJS-4f2a', false],
    ['20261203-sjs-4f2', false],
    ['2026123-sjs-4f2a', false],
    ['1', false]
  ])('%s → %s', (id, ok) => expect(isValidId(id)).toBe(ok))
})
