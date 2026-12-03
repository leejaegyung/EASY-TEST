import type { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../db/database'
import { toResult } from '../ipc/toResult'
import type { ApiError } from '../../shared/result'
import { ActivityRepository } from './activityRepository'
import { ConfigRepository } from './configRepository'
import type { RepoContext } from './context'
import { DomainError } from './errors'
import { ItemRepository } from './itemRepository'

let db: DatabaseSync
let user: { name: string; initials: string }
let tick: number
let items: ItemRepository
let activity: ActivityRepository
let config: ConfigRepository

// 호출할 때마다 1분씩 흐르는 시계
const ctx: RepoContext = {
  currentUser: () => user,
  now: () => new Date(Date.UTC(2026, 11, 3, 1, tick++)).toISOString()
}

beforeEach(() => {
  db = openDatabase(':memory:')
  user = { name: '팀원1', initials: 'sjs' }
  tick = 0
  items = new ItemRepository(db, ctx)
  activity = new ActivityRepository(db, ctx)
  config = new ConfigRepository(db)
})
afterEach(() => db.close())

const bug = {
  type: '버그',
  area: '메일 쓰기·발송',
  title: '첨부 25MB 초과 시 안내 없음',
  expected: '용량 초과 안내',
  actual: '로딩만 계속됨'
}
const test = {
  type: '기능테스트',
  area: '메일 쓰기·발송',
  title: '대용량 첨부 발송',
  expected: '정상 발송'
}

/** DomainError를 꺼내 코드·필드 확인용으로 돌려준다 */
function errorOf(fn: () => unknown): ApiError {
  try {
    fn()
  } catch (err) {
    if (err instanceof DomainError) return err.error
    throw err
  }
  throw new Error('오류가 나지 않았습니다')
}

describe('ItemRepository.create', () => {
  it('ID·순번·기본값·등록자를 채움', () => {
    const a = items.create(bug)
    expect(a.id).toMatch(/^\d{8}-sjs-[0-9a-f]{4}$/)
    expect(a).toMatchObject({
      no: 1,
      status: '등록',
      priority: '중',
      result: null,
      reporter: '팀원1',
      assignee: null,
      attachments: [],
      description: ''
    })
    expect(a.created_at).toBe(a.updated_at)
    expect(items.create(bug).no).toBe(2)
  })

  it('기능테스트는 result=미수행으로 시작', () => {
    expect(items.create(test).result).toBe('미수행')
  })

  it('입력에 status·reporter·id를 넣어도 무시', () => {
    const a = items.create({ ...bug, status: '종료', reporter: '남', id: 'x', no: 99 })
    expect(a).toMatchObject({ status: '등록', reporter: '팀원1', no: 1 })
    expect(a.id).not.toBe('x')
  })

  it('앞뒤 공백 제거, 빈 담당자는 null', () => {
    const a = items.create({ ...bug, title: '  제목  ', assignee: '  ' })
    expect(a.title).toBe('제목')
    expect(a.assignee).toBeNull()
  })

  it('설정에 사용자가 없으면 no_user', () => {
    user = { name: '', initials: '' }
    expect(errorOf(() => items.create(bug)).code).toBe('no_user')
  })

  it('필드별 검사 오류', () => {
    const e = errorOf(() => items.create({ type: '버그', area: '없는 영역', title: '' }))
    expect(e.code).toBe('validation')
    expect(Object.keys((e as { fields: object }).fields).sort()).toEqual([
      'actual',
      'area',
      'expected',
      'title'
    ])
  })

  it('잘못된 유형·우선순위·첨부 형식 거부', () => {
    const e = errorOf(() =>
      items.create({ ...bug, type: '잡담', priority: '최상', attachments: 'a.png' })
    )
    expect(Object.keys((e as { fields: object }).fields)).toEqual(
      expect.arrayContaining(['type', 'priority', 'attachments'])
    )
  })
})

describe('ItemRepository.list', () => {
  beforeEach(() => {
    items.create({ ...bug, title: '100% 재현 버그', priority: '하' })
    items.create({ ...test, assignee: '팀원2', priority: '상' })
    items.create({ type: '요청사항', area: '주소록', title: '주소록 가져오기', priority: '중' })
  })

  it('기본 정렬: 번호 내림차순 (최근 등록이 위)', () => {
    expect(items.list().map((i) => i.no)).toEqual([3, 2, 1])
  })

  it('유형·영역·담당자 필터', () => {
    expect(items.list({ types: ['버그', '요청사항'] }).map((i) => i.no)).toEqual([3, 1])
    expect(items.list({ areas: ['주소록'] }).map((i) => i.no)).toEqual([3])
    expect(items.list({ assignee: '팀원2' }).map((i) => i.no)).toEqual([2])
    expect(items.list({ assignee: null }).map((i) => i.no)).toEqual([3, 1])
  })

  it('검색: 제목·ID, %는 글자 그대로', () => {
    expect(items.list({ query: '100%' }).map((i) => i.no)).toEqual([1])
    expect(items.list({ query: '%' }).map((i) => i.no)).toEqual([1])
    const id = items.list({ query: '주소록' })[0].id
    expect(items.list({ query: id.slice(-4) }).map((i) => i.id)).toContain(id)
  })

  it('우선순위 정렬은 상 > 중 > 하', () => {
    expect(items.list({ sort: { field: 'priority', dir: 'asc' } }).map((i) => i.priority)).toEqual([
      '상',
      '중',
      '하'
    ])
  })

  it('형식이 틀린 조건은 무시 (SQL로 들어가지 않음)', () => {
    expect(
      items.list({
        types: 'x',
        statuses: ['없음'],
        sort: { field: 'id; DROP TABLE items', dir: 'asc' }
      })
    ).toHaveLength(3)
    expect(items.list('garbage')).toHaveLength(3)
  })
})

describe('ItemRepository.update', () => {
  it('수정하면 updated_at 갱신', () => {
    const a = items.create(bug)
    const b = items.update(a.id, { status: '확인', assignee: '팀원2' }, a.updated_at)
    expect(b).toMatchObject({ status: '확인', assignee: '팀원2' })
    expect(b.updated_at > a.updated_at).toBe(true)
    expect(b.created_at).toBe(a.created_at)
  })

  it('불러온 뒤 다른 곳에서 바뀌었으면 conflict (덮어쓰지 않음)', () => {
    const a = items.create(bug)
    const other = items.update(a.id, { priority: '상' }, a.updated_at)
    const e = errorOf(() => items.update(a.id, { title: '내 수정' }, a.updated_at))
    expect(e.code).toBe('conflict')
    expect((e as { current: { priority: string } }).current.priority).toBe('상')
    expect(items.get(a.id)!.title).toBe(bug.title)
    expect(items.get(a.id)!.updated_at).toBe(other.updated_at)
  })

  it('없는 항목은 not_found', () => {
    expect(errorOf(() => items.update('20261203-sjs-0000', {}, 'x')).code).toBe('not_found')
  })

  it('바뀐 게 없으면 updated_at 그대로', () => {
    const a = items.create(bug)
    expect(items.update(a.id, { title: bug.title }, a.updated_at).updated_at).toBe(a.updated_at)
  })

  it('수정 불가 필드(id·reporter·created_at)는 무시', () => {
    const a = items.create(bug)
    const b = items.update(
      a.id,
      { id: 'x', reporter: '남', created_at: '2000', title: '새 제목' },
      a.updated_at
    )
    expect(b).toMatchObject({ id: a.id, reporter: '팀원1', created_at: a.created_at })
  })

  it('유형을 바꾸면 결과 칸을 맞춤', () => {
    const t = items.create(test)
    const asBug = items.update(t.id, { type: '버그', actual: '실패' }, t.updated_at)
    expect(asBug.result).toBeNull()
    const back = items.update(t.id, { type: '기능테스트' }, asBug.updated_at)
    expect(back.result).toBe('미수행')
  })

  it('목록에서 빠진 기능 영역이라도 기존 값은 유지 가능', () => {
    const a = items.create(bug)
    config.replaceAreas(['로그인·인증'])
    const b = items.update(a.id, { title: '수정' }, a.updated_at)
    expect(b.area).toBe('메일 쓰기·발송')
    const e = errorOf(() => items.update(a.id, { area: '없는 영역' }, b.updated_at))
    expect(e.code).toBe('validation')
    expect((e as { fields: object }).fields).toHaveProperty('area')
  })

  it('검사 실패 시 저장 안 함', () => {
    const a = items.create(bug)
    const e = errorOf(() => items.update(a.id, { status: '끝', title: '' }, a.updated_at))
    expect(e.code).toBe('validation')
    expect(items.get(a.id)!.updated_at).toBe(a.updated_at)
  })
})

describe('코멘트', () => {
  it('추가·조회 (오래된 순)', () => {
    const a = items.create(bug)
    activity.addComment(a.id, '  재현 확인  ')
    user = { name: '팀원2', initials: 'kim' }
    const c2 = activity.addComment(a.id, '수정 예정')
    expect(c2.comment_id).toMatch(/-kim-/)
    expect(activity.listComments(a.id).map((c) => [c.author, c.content])).toEqual([
      ['팀원1', '재현 확인'],
      ['팀원2', '수정 예정']
    ])
  })

  it('빈 내용·없는 항목 거부', () => {
    const a = items.create(bug)
    expect(errorOf(() => activity.addComment(a.id, '  ')).code).toBe('validation')
    expect(errorOf(() => activity.addComment('20261203-sjs-0000', '내용')).code).toBe('not_found')
  })
})

describe('테스트 실행 이력', () => {
  it('기록하면 항목 result·updated_at이 함께 바뀜', () => {
    const t = items.create(test)
    const { run, itemUpdatedAt } = activity.addRun({
      item_id: t.id,
      build: 'v0.9.2',
      result: 'Fail',
      note: '안내 없음'
    })
    expect(run).toMatchObject({ tester: '팀원1', result: 'Fail', build: 'v0.9.2' })
    const after = items.get(t.id)!
    expect(after.result).toBe('Fail')
    expect(after.updated_at).toBe(itemUpdatedAt)

    activity.addRun({ item_id: t.id, build: 'v0.9.3', result: 'Pass' })
    expect(items.get(t.id)!.result).toBe('Pass')
    expect(activity.listRuns(t.id).map((r) => r.build)).toEqual(['v0.9.3', 'v0.9.2'])
  })

  it('실행 기록 후 예전 화면에서 저장하면 conflict', () => {
    const t = items.create(test)
    activity.addRun({ item_id: t.id, build: 'v1', result: 'Pass' })
    expect(errorOf(() => items.update(t.id, { title: 'x' }, t.updated_at)).code).toBe('conflict')
  })

  it('기능테스트가 아니면 거부, Fail은 사유 필요, 미수행은 기록 불가', () => {
    const b = items.create(bug)
    const t = items.create(test)
    expect(
      errorOf(() => activity.addRun({ item_id: b.id, build: 'v1', result: 'Pass' })).code
    ).toBe('validation')
    const fail = errorOf(() => activity.addRun({ item_id: t.id, build: 'v1', result: 'Fail' }))
    expect((fail as { fields: object }).fields).toHaveProperty('note')
    const none = errorOf(() => activity.addRun({ item_id: t.id, build: 'v1', result: '미수행' }))
    expect((none as { fields: object }).fields).toHaveProperty('result')
    expect(activity.listRuns(t.id)).toEqual([])
  })
})

describe('빌드별 실행 조회', () => {
  it('빌드 선택지: 실행 이력·항목의 대상 빌드, 최근 사용 순, 빈 값 제외', () => {
    const a = items.create({ ...test, build: 'v0.9.0' })
    const b = items.create({ ...test, title: 'b' })
    items.create({ ...bug, title: '버그의 빌드는 제외' })
    activity.addRun({ item_id: b.id, build: 'v0.9.1', result: 'Pass' })
    activity.addRun({ item_id: a.id, build: 'v0.9.2', result: 'Pass' })
    expect(activity.listBuilds()).toEqual(['v0.9.2', 'v0.9.1', 'v0.9.0'])
  })

  it('항목마다 그 빌드의 가장 최근 실행만', () => {
    const a = items.create(test)
    const b = items.create({ ...test, title: 'b' })
    activity.addRun({ item_id: a.id, build: 'v1', result: 'Fail', note: '느림' })
    activity.addRun({ item_id: a.id, build: 'v1', result: 'Pass' })
    activity.addRun({ item_id: b.id, build: 'v0', result: 'Fail', note: 'x' })
    const runs = activity.latestRunsForBuild('v1')
    expect(runs.map((r) => [r.item_id, r.result])).toEqual([[a.id, 'Pass']])
    expect(runs[0]).not.toHaveProperty('rn')
    expect(activity.latestRunsForBuild('없음')).toEqual([])
  })
})

describe('ConfigRepository', () => {
  it('기능 영역 교체 (공백·중복 정리)', () => {
    expect(
      config.replaceAreas([' 메일 읽기 ', '메일 읽기', '', '주소록']).map((a) => a.name)
    ).toEqual(['메일 읽기', '주소록'])
    expect(errorOf(() => config.replaceAreas([])).code).toBe('validation')
  })

  it('사용자 교체: 이니셜 형식·중복 검사', () => {
    expect(
      config.replaceUsers([
        { name: '팀원1', initials: 'SJS' },
        { name: '팀원2', initials: 'kim' }
      ])
    ).toEqual([
      { name: '팀원1', initials: 'sjs', sort_order: 1 },
      { name: '팀원2', initials: 'kim', sort_order: 2 }
    ])
    const e = errorOf(() =>
      config.replaceUsers([
        { name: 'a', initials: 'sjs' },
        { name: 'b', initials: 'sjs' },
        { name: '', initials: 'x' }
      ])
    )
    expect(Object.keys((e as { fields: object }).fields).sort()).toEqual([
      'users.1.initials',
      'users.2.initials',
      'users.2.name'
    ])
    expect(config.listUsers()).toHaveLength(2) // 실패 시 기존 목록 유지
  })
})

describe('toResult (IPC 응답 변환)', () => {
  it('정상 → ok, 예상된 실패 → error, 예상 못 한 오류 → internal (내용 숨김)', () => {
    expect(toResult(() => 1)).toEqual({ ok: true, data: 1 })
    expect(toResult(() => items.update('nope', {}, ''))).toMatchObject({
      ok: false,
      error: { code: 'not_found' }
    })
    const orig = console.error
    console.error = () => {}
    const r = toResult(() => {
      throw new Error('SQLITE secret path C:\\x')
    })
    console.error = orig
    expect(r).toEqual({
      ok: false,
      error: { code: 'internal', message: '처리 중 오류가 발생했습니다' }
    })
  })
})
