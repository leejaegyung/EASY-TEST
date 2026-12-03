import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { ITEM_STATUSES, type Item, type RunResult, type TestRun } from '../../../shared/domain'
import type { FieldErrors } from '../../../shared/items'

export interface RunSetup {
  build: string
  env: string
  /** 비우면 전체 영역 */
  area: string
  /** 이 빌드에서 이미 결과가 있는 항목은 빼기 */
  onlyRemaining: boolean
}

/** 반려된 테스트 항목은 실행 대상에서 뺀다 */
const RUN_STATUSES = ITEM_STATUSES.filter((s) => s !== '반려')

/**
 * 테스트 실행 세션: 기능테스트 항목을 번호 순으로 넘기며 결과 기록.
 * 화면을 떠났다 돌아와도 이어지도록 스토어에 둔다 (앱을 끄면 사라지지만 기록한 결과는 DB에 있음).
 */
export const useRunSessionStore = defineStore('runSession', () => {
  const setup = ref<RunSetup>({ build: '', env: '', area: '', onlyRemaining: true })
  const active = ref(false)
  const finished = ref(false)
  const queue = ref<Item[]>([])
  const index = ref(0)
  /** 이번 빌드에서 항목별 가장 최근 실행 (세션 전에 기록한 것 포함) */
  const results = ref<Record<string, TestRun>>({})
  /** 이번 세션에서 기록한 항목 */
  const recordedNow = ref<string[]>([])
  const loading = ref(false)
  const error = ref('')
  const errorCode = ref('')
  const fieldErrors = ref<FieldErrors>({})

  const current = computed<Item | null>(() => queue.value[index.value] ?? null)
  const counts = computed(() => {
    const c = { Pass: 0, Fail: 0, Blocked: 0, 미실행: 0 }
    for (const item of queue.value) {
      const r = results.value[item.id]
      c[r ? r.result : '미실행']++
    }
    return c
  })

  function fail(e: { code: string; message: string; fields?: FieldErrors }): void {
    error.value = e.message
    errorCode.value = e.code
    fieldErrors.value = e.fields ?? {}
  }
  function clearError(): void {
    error.value = ''
    errorCode.value = ''
    fieldErrors.value = {}
  }

  async function start(): Promise<boolean> {
    const s = setup.value
    s.build = s.build.trim()
    s.env = s.env.trim()
    clearError()
    if (!s.build) {
      fail({
        code: 'validation',
        message: '빌드를 입력하세요',
        fields: { build: '빌드를 입력하세요' }
      })
      return false
    }
    loading.value = true
    const [itemsRes, runsRes] = await Promise.all([
      window.api.items.list({
        types: ['기능테스트'],
        statuses: [...RUN_STATUSES],
        areas: s.area ? [s.area] : undefined,
        sort: { field: 'no', dir: 'asc' }
      }),
      window.api.runs.forBuild(s.build)
    ])
    loading.value = false
    if (!itemsRes.ok) return (fail(itemsRes.error), false)
    if (!runsRes.ok) return (fail(runsRes.error), false)

    results.value = Object.fromEntries(runsRes.data.map((r) => [r.item_id, r]))
    const items = s.onlyRemaining
      ? itemsRes.data.filter((i) => !results.value[i.id])
      : itemsRes.data
    if (!items.length) {
      fail({
        code: 'empty',
        message: itemsRes.data.length
          ? `이 빌드(${s.build})에서 남은 항목이 없습니다. '이미 한 항목도 포함'을 선택하세요`
          : '조건에 맞는 기능테스트 항목이 없습니다'
      })
      return false
    }
    queue.value = items
    index.value = 0
    recordedNow.value = []
    finished.value = false
    active.value = true
    return true
  }

  function go(i: number): void {
    clearError()
    if (i >= queue.value.length) {
      finished.value = true
      return
    }
    finished.value = false
    index.value = Math.max(0, i)
  }
  const next = (): void => go(index.value + 1)
  const prev = (): void => go(index.value - 1)

  async function record(result: RunResult, note: string): Promise<boolean> {
    const item = current.value
    if (!item || loading.value) return false
    clearError()
    loading.value = true
    const res = await window.api.runs.add({
      item_id: item.id,
      build: setup.value.build,
      env: setup.value.env,
      result,
      note
    })
    loading.value = false
    if (!res.ok) return (fail(res.error), false)
    results.value = { ...results.value, [item.id]: res.data.run }
    if (!recordedNow.value.includes(item.id)) recordedNow.value.push(item.id)
    queue.value[index.value] = { ...item, result, updated_at: res.data.itemUpdatedAt }
    next()
    return true
  }

  function end(): void {
    active.value = false
    finished.value = false
    queue.value = []
    results.value = {}
    recordedNow.value = []
    clearError()
  }

  return {
    setup,
    active,
    finished,
    queue,
    index,
    results,
    recordedNow,
    loading,
    error,
    errorCode,
    fieldErrors,
    current,
    counts,
    start,
    go,
    next,
    prev,
    record,
    end
  }
})
