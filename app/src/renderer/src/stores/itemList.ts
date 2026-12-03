import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { Item, ItemStatus } from '../../../shared/domain'
import type { ItemFilter } from '../../../shared/items'

/** 처음 열 때는 진행 중인 항목만 (종료·반려 제외) */
export const ACTIVE_STATUSES: ItemStatus[] = ['등록', '확인', '진행', '검증대기', '보류']

export function defaultFilter(): Required<Omit<ItemFilter, 'assignee'>> & {
  assignee: ItemFilter['assignee']
} {
  return {
    types: [],
    areas: [],
    statuses: [...ACTIVE_STATUSES],
    assignee: undefined,
    query: '',
    sort: { field: 'no', dir: 'desc' }
  }
}

export type ListFilter = ReturnType<typeof defaultFilter>

/**
 * 목록 화면 상태. 상세 화면에 다녀와도 필터·정렬이 유지되도록 store에 둔다.
 * 늦게 도착한 이전 요청의 응답이 최신 결과를 덮어쓰지 않게 요청 번호로 거른다.
 */
export const useItemListStore = defineStore('itemList', () => {
  const filter = ref<ListFilter>(defaultFilter())
  const items = ref<Item[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  let requestSeq = 0

  async function load(): Promise<void> {
    const seq = ++requestSeq
    loading.value = true
    // Proxy는 IPC로 보낼 수 없으므로 순수 객체로
    const res = await window.api.items.list(JSON.parse(JSON.stringify(filter.value)))
    if (seq !== requestSeq) return
    loading.value = false
    if (res.ok) {
      items.value = res.data
      error.value = null
    } else {
      error.value = res.error.message
    }
  }

  function reset(): void {
    filter.value = defaultFilter()
  }

  return { filter, items, loading, error, load, reset }
})
