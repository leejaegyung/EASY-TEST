import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import type { Item, ItemStatus, ItemType, Priority, TestResult } from '../../../shared/domain'
import {
  validateItem,
  type FieldErrors,
  type ItemInput,
  type ItemPatch
} from '../../../shared/items'

/** 폼이 다루는 값. 담당자는 입력 편의상 빈 문자열 = 미지정 */
export interface ItemDraft {
  type: ItemType
  area: string
  title: string
  description: string
  expected: string
  actual: string
  env: string
  build: string
  priority: Priority
  assignee: string
  status: ItemStatus
  result: TestResult | null
}

const DRAFT_KEYS: (keyof ItemDraft)[] = [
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
  'status',
  'result'
]

export function emptyDraft(): ItemDraft {
  return {
    type: '버그',
    area: '',
    title: '',
    description: '',
    expected: '',
    actual: '',
    env: '',
    build: '',
    priority: '중',
    assignee: '',
    status: '등록',
    result: null
  }
}

function fromItem(item: Item): ItemDraft {
  const d = {} as Record<keyof ItemDraft, unknown>
  for (const k of DRAFT_KEYS) d[k] = k === 'assignee' ? (item.assignee ?? '') : item[k]
  return d as unknown as ItemDraft
}

/** 화면 기준의 유형 변경 규칙 (저장 시 서버도 같은 규칙 적용) */
function normalizeResult(d: ItemDraft): TestResult | null {
  if (d.type !== '기능테스트') return null
  return d.result ?? '미수행'
}

export type SaveOutcome = { ok: true; item: Item; created: boolean } | { ok: false }

/**
 * 항목 1건의 편집 상태. id가 없으면 새 항목.
 * baseline = 마지막으로 서버에서 받은 값, draft = 입력 중인 값.
 */
export type ItemEditor = ReturnType<typeof createItemEditor>

export function useItemEditor(
  id: MaybeRefOrGetter<string | undefined>,
  areas: () => string[]
): ItemEditor {
  return createItemEditor(id, areas)
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- 반환 타입은 추론(ItemEditor)
function createItemEditor(id: MaybeRefOrGetter<string | undefined>, areas: () => string[]) {
  const baseline = ref<Item | null>(null)
  const draft = ref<ItemDraft>(emptyDraft())
  const errors = ref<FieldErrors>({})
  const message = ref('')
  /** 저장하려 했더니 다른 곳에서 먼저 바뀌어 있던 경우의 최신 값 */
  const conflict = ref<Item | null>(null)
  const noUser = ref(false)
  const loading = ref(false)
  const saving = ref(false)
  const loadError = ref('')

  const isNew = computed(() => !toValue(id))
  const reference = computed<ItemDraft>(() =>
    baseline.value ? fromItem(baseline.value) : emptyDraft()
  )
  const changedKeys = computed(() =>
    DRAFT_KEYS.filter((k) => draft.value[k] !== reference.value[k])
  )
  const dirty = computed(() => changedKeys.value.length > 0)

  async function load(): Promise<void> {
    const current = toValue(id)
    errors.value = {}
    message.value = ''
    conflict.value = null
    loadError.value = ''
    if (!current) {
      baseline.value = null
      draft.value = emptyDraft()
      return
    }
    loading.value = true
    const res = await window.api.items.get(current)
    loading.value = false
    if (res.ok) {
      baseline.value = res.data
      draft.value = fromItem(res.data)
    } else {
      loadError.value = res.error.message
    }
  }
  watch(() => toValue(id), load, { immediate: true })

  // 유형을 바꾸면 결과 칸을 맞춘다
  watch(
    () => draft.value.type,
    () => {
      draft.value.result = isNew.value ? null : normalizeResult(draft.value)
    }
  )

  function validateLocal(): boolean {
    const d = draft.value
    const knownAreas = areas()
    const allowed = baseline.value ? [...knownAreas, baseline.value.area] : knownAreas
    const check = validateItem(
      {
        ...d,
        assignee: d.assignee.trim() || null,
        attachments: [],
        // 새 항목의 결과는 서버가 정한다
        result: isNew.value ? (d.type === '기능테스트' ? '미수행' : null) : d.result,
        title: d.title.trim(),
        expected: d.expected.trim(),
        actual: d.actual.trim()
      },
      allowed.length ? allowed : undefined
    )
    errors.value = check
    return Object.keys(check).length === 0
  }

  async function save(): Promise<SaveOutcome> {
    message.value = ''
    noUser.value = false
    if (!validateLocal()) {
      message.value = '입력 값을 확인해 주세요'
      return { ok: false }
    }
    saving.value = true
    const d = draft.value
    const res = isNew.value
      ? await window.api.items.create(toInput(d))
      : await window.api.items.update(
          baseline.value!.id,
          toPatch(d, changedKeys.value),
          baseline.value!.updated_at
        )
    saving.value = false

    if (res.ok) {
      const created = isNew.value
      baseline.value = res.data
      draft.value = fromItem(res.data)
      errors.value = {}
      conflict.value = null
      message.value = '저장했습니다'
      return { ok: true, item: res.data, created }
    }
    const e = res.error
    if (e.code === 'validation') errors.value = e.fields
    if (e.code === 'conflict') conflict.value = e.current
    if (e.code === 'no_user') noUser.value = true
    message.value = e.message
    return { ok: false }
  }

  /** 충돌: 내 변경을 버리고 최신 값으로 */
  function takeLatest(): void {
    if (!conflict.value) return
    baseline.value = conflict.value
    draft.value = fromItem(conflict.value)
    conflict.value = null
    message.value = '최신 내용을 불러왔습니다'
  }

  /** 충돌: 최신 값을 기준으로 삼고 내 변경을 다시 저장 (내가 바꾼 칸만 덮어씀) */
  async function saveMineOverLatest(): Promise<SaveOutcome> {
    if (!conflict.value) return { ok: false }
    const mine = DRAFT_KEYS.filter((k) => draft.value[k] !== reference.value[k])
    const myValues = Object.fromEntries(mine.map((k) => [k, draft.value[k]]))
    baseline.value = conflict.value
    draft.value = { ...fromItem(conflict.value), ...myValues }
    conflict.value = null
    return save()
  }

  /**
   * 첨부·실행 기록처럼 폼 밖에서 서버 값이 바뀐 경우: 기준 값을 갱신하되 입력 중인 내용은 유지.
   * (결과 칸은 사용자가 손대지 않았을 때만 서버 값으로)
   */
  function applyServerItem(item: Item): void {
    const resultEdited = draft.value.result !== reference.value.result
    const edits = Object.fromEntries(changedKeys.value.map((k) => [k, draft.value[k]]))
    baseline.value = item
    draft.value = { ...fromItem(item), ...edits }
    if (!resultEdited) draft.value.result = item.result
  }

  return {
    baseline,
    draft,
    errors,
    message,
    conflict,
    noUser,
    loading,
    saving,
    loadError,
    isNew,
    dirty,
    load,
    save,
    takeLatest,
    saveMineOverLatest,
    applyServerItem
  }
}

function toInput(d: ItemDraft): ItemInput {
  return {
    type: d.type,
    area: d.area,
    title: d.title,
    description: d.description,
    expected: d.expected,
    actual: d.actual,
    env: d.env,
    build: d.build,
    priority: d.priority,
    assignee: d.assignee.trim() || null
  }
}

function toPatch(d: ItemDraft, keys: (keyof ItemDraft)[]): ItemPatch {
  const patch: Record<string, unknown> = {}
  for (const k of keys) patch[k] = k === 'assignee' ? d.assignee.trim() || null : d[k]
  return patch as ItemPatch
}
