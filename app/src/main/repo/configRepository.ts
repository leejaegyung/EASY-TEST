import type { DatabaseSync } from 'node:sqlite'
import type { Area, TeamUser } from '../../shared/domain'
import { INITIALS_PATTERN } from '../../shared/id'
import { transaction } from '../db/database'
import { invalid } from './errors'

/**
 * config 시트 목록(기능 영역, 사용자). 3단계 동기화에서는 시트 값으로 통째로 바꾼다.
 * 목록에서 빠진 값을 쓰는 기존 항목은 그대로 둔다 (항목 쪽 값은 바꾸지 않음).
 */
export class ConfigRepository {
  constructor(private readonly db: DatabaseSync) {}

  listAreas(): Area[] {
    return this.db
      .prepare('SELECT name, sort_order FROM areas ORDER BY sort_order, name')
      .all() as unknown as Area[]
  }

  listUsers(): TeamUser[] {
    return this.db
      .prepare('SELECT name, initials, sort_order FROM users ORDER BY sort_order, name')
      .all() as unknown as TeamUser[]
  }

  replaceAreas(names: unknown): Area[] {
    const list = uniqueTrimmed(names)
    if (!list.length) throw invalid({ areas: '기능 영역이 최소 1개 필요합니다' })
    transaction(this.db, () => {
      this.db.exec('DELETE FROM areas')
      const ins = this.db.prepare('INSERT INTO areas (name, sort_order) VALUES (?, ?)')
      list.forEach((n, i) => ins.run(n, i + 1))
    })
    return this.listAreas()
  }

  replaceUsers(users: unknown): TeamUser[] {
    const src = Array.isArray(users) ? users : []
    const list = src.map((u) => ({
      name: typeof u?.name === 'string' ? u.name.trim() : '',
      initials: typeof u?.initials === 'string' ? u.initials.trim().toLowerCase() : ''
    }))
    const errors: Record<string, string> = {}
    list.forEach((u, i) => {
      if (!u.name) errors[`users.${i}.name`] = '이름을 입력하세요'
      if (!INITIALS_PATTERN.test(u.initials))
        errors[`users.${i}.initials`] = '영문 소문자·숫자 2~5자'
    })
    const dup = (key: 'name' | 'initials'): void => {
      const seen = new Set<string>()
      list.forEach((u, i) => {
        if (seen.has(u[key])) errors[`users.${i}.${key}`] = '중복'
        seen.add(u[key])
      })
    }
    dup('name')
    dup('initials')
    if (Object.keys(errors).length) throw invalid(errors)

    transaction(this.db, () => {
      this.db.exec('DELETE FROM users')
      const ins = this.db.prepare('INSERT INTO users (name, initials, sort_order) VALUES (?, ?, ?)')
      list.forEach((u, i) => ins.run(u.name, u.initials, i + 1))
    })
    return this.listUsers()
  }
}

function uniqueTrimmed(values: unknown): string[] {
  if (!Array.isArray(values)) return []
  const out: string[] = []
  for (const v of values) {
    const s = typeof v === 'string' ? v.trim() : ''
    if (s && !out.includes(s)) out.push(s)
  }
  return out
}
