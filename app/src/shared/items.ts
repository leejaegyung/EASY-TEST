// 항목 입력·수정·조회 조건과 검사 규칙 (main·renderer 공용, 순수 함수)
import {
  ITEM_STATUSES,
  ITEM_TYPES,
  PRIORITIES,
  RUN_RESULTS,
  TEST_RESULTS,
  type Item,
  type ItemStatus,
  type ItemType,
  type Priority,
  type RunResult,
  type TestResult
} from './domain'

export const LIMITS = {
  title: 200,
  text: 20_000,
  short: 200,
  attachments: 50,
  attachment: 2_000,
  comment: 10_000
} as const

/** 새 항목 등록 입력. id·no·reporter·일시는 앱이 채운다 */
export interface ItemInput {
  type: ItemType
  area: string
  title: string
  description?: string
  expected?: string
  actual?: string
  env?: string
  build?: string
  priority?: Priority
  assignee?: string | null
  attachments?: string[]
}

/** 수정 가능한 필드 */
export interface ItemPatch extends Partial<ItemInput> {
  status?: ItemStatus
  result?: TestResult | null
}

export const ITEM_SORT_FIELDS = ['no', 'created_at', 'updated_at', 'priority', 'status'] as const
export type ItemSortField = (typeof ITEM_SORT_FIELDS)[number]

export interface ItemFilter {
  types?: ItemType[]
  areas?: string[]
  statuses?: ItemStatus[]
  /** 담당자 이름. null이면 '미지정'만 */
  assignee?: string | null
  /** 제목·내용·ID 검색어 */
  query?: string
  sort?: { field: ItemSortField; dir: 'asc' | 'desc' }
}

export interface RunInput {
  item_id: string
  build: string
  result: RunResult
  env?: string
  note?: string
}

export type FieldErrors = Partial<Record<string, string>>

const EDITABLE_KEYS = [
  'type',
  'area',
  'title',
  'description',
  'expected',
  'actual',
  'env',
  'build',
  'priority',
  'assignee',
  'attachments',
  'status',
  'result'
] as const satisfies readonly (keyof ItemPatch)[]

const TEXT_KEYS = ['title', 'description', 'expected', 'actual', 'env', 'build', 'area'] as const

const isIn = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === 'string' && (list as readonly string[]).includes(v)

/**
 * renderer에서 온 값 정리: 알 수 없는 키는 버리고, 문자열은 앞뒤 공백 제거.
 * 형식이 틀린 값은 그대로 두어 validateItem이 필드별 오류로 알려 주게 한다.
 */
export function normalizePatch(raw: unknown): ItemPatch {
  if (!raw || typeof raw !== 'object') return {}
  const src = raw as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const key of EDITABLE_KEYS) {
    if (!(key in src)) continue
    const v = src[key]
    if ((TEXT_KEYS as readonly string[]).includes(key)) {
      out[key] = typeof v === 'string' ? v.trim() : v
    } else if (key === 'assignee') {
      out[key] = typeof v === 'string' ? v.trim() || null : v
    } else if (key === 'attachments') {
      out[key] = Array.isArray(v)
        ? v.map((a) => (typeof a === 'string' ? a.trim() : a)).filter((a) => a !== '')
        : v
    } else {
      out[key] = v
    }
  }
  return out as ItemPatch
}

/** 저장될 최종 모습(기존 값 + 수정분)을 검사. 키는 필드 이름 */
export function validateItem(
  item: Omit<Item, 'id' | 'no' | 'reporter' | 'created_at' | 'updated_at'>,
  areas?: readonly string[],
  /** conditional=false: 조건부 필수(기대·실제 결과)는 검사하지 않음 (엑셀로 옮겨 오는 기존 데이터용) */
  options: { conditional?: boolean } = {}
): FieldErrors {
  const e: FieldErrors = {}
  if (!isIn(ITEM_TYPES, item.type)) e.type = '유형을 선택하세요'
  if (typeof item.area !== 'string' || !item.area) e.area = '기능 영역을 선택하세요'
  else if (areas && !areas.includes(item.area)) e.area = '목록에 없는 기능 영역입니다'
  if (typeof item.title !== 'string' || !item.title) e.title = '제목을 입력하세요'
  else if (item.title.length > LIMITS.title) e.title = `${LIMITS.title}자 이내`

  for (const key of ['description', 'expected', 'actual'] as const) {
    if (typeof item[key] !== 'string') e[key] = '문자열이어야 합니다'
    else if (item[key].length > LIMITS.text) e[key] = `${LIMITS.text}자 이내`
  }
  for (const key of ['env', 'build'] as const) {
    if (typeof item[key] !== 'string') e[key] = '문자열이어야 합니다'
    else if (item[key].length > LIMITS.short) e[key] = `${LIMITS.short}자 이내`
  }
  if (!isIn(ITEM_STATUSES, item.status)) e.status = '상태 값이 올바르지 않습니다'
  if (!isIn(PRIORITIES, item.priority)) e.priority = '우선순위를 선택하세요'
  if (item.assignee !== null && (typeof item.assignee !== 'string' || !item.assignee)) {
    e.assignee = '담당자 값이 올바르지 않습니다'
  }
  if (
    !Array.isArray(item.attachments) ||
    item.attachments.length > LIMITS.attachments ||
    item.attachments.some((a) => typeof a !== 'string' || a.length > LIMITS.attachment)
  ) {
    e.attachments = `첨부는 ${LIMITS.attachments}개 이내의 링크·경로`
  }

  // 결과는 기능테스트에만
  if (item.type === '기능테스트') {
    if (!isIn(TEST_RESULTS, item.result)) e.result = '테스트 결과 값이 올바르지 않습니다'
  } else if (item.result !== null) {
    e.result = '테스트 결과는 기능테스트에만 입력합니다'
  }

  // 조건부 필수 (columns 시트 참고)
  if (options.conditional === false) return e
  if ((item.type === '기능테스트' || item.type === '버그') && !item.expected) {
    e.expected = '기능테스트·버그는 기대 결과가 필요합니다'
  }
  if ((item.type === '버그' || item.result === 'Fail') && !item.actual) {
    e.actual = '버그·Fail은 실제 결과가 필요합니다'
  }
  return e
}

export function validateRun(run: RunInput): FieldErrors {
  const e: FieldErrors = {}
  if (typeof run.build !== 'string' || !run.build.trim()) e.build = '빌드를 입력하세요'
  else if (run.build.length > LIMITS.short) e.build = `${LIMITS.short}자 이내`
  if (!isIn(RUN_RESULTS, run.result)) e.result = 'Pass / Fail / Blocked 중 선택하세요'
  if (run.env !== undefined && (typeof run.env !== 'string' || run.env.length > LIMITS.short)) {
    e.env = `${LIMITS.short}자 이내`
  }
  if (run.note !== undefined && (typeof run.note !== 'string' || run.note.length > LIMITS.text)) {
    e.note = `${LIMITS.text}자 이내`
  }
  if (run.result === 'Fail' && !run.note?.trim()) e.note = 'Fail은 사유를 적어 주세요'
  return e
}

/** renderer에서 온 조회 조건 정리: 형식이 틀린 조건은 무시한다 */
export function sanitizeFilter(raw: unknown): ItemFilter {
  if (!raw || typeof raw !== 'object') return {}
  const src = raw as Record<string, unknown>
  const strings = (v: unknown): string[] | undefined =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined
  const out: ItemFilter = {}
  const types = strings(src.types)?.filter((t) => isIn(ITEM_TYPES, t))
  if (types?.length) out.types = types as ItemType[]
  const areas = strings(src.areas)
  if (areas?.length) out.areas = areas
  const statuses = strings(src.statuses)?.filter((s) => isIn(ITEM_STATUSES, s))
  if (statuses?.length) out.statuses = statuses as ItemStatus[]
  if (src.assignee === null || typeof src.assignee === 'string') out.assignee = src.assignee
  if (typeof src.query === 'string' && src.query.trim()) out.query = src.query.slice(0, 200)
  const sort = src.sort as { field?: unknown; dir?: unknown } | undefined
  if (sort && isIn(ITEM_SORT_FIELDS, sort.field)) {
    out.sort = { field: sort.field, dir: sort.dir === 'asc' ? 'asc' : 'desc' }
  }
  return out
}
