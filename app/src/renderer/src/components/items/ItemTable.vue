<script setup lang="ts">
import type { Item } from '../../../../shared/domain'
import type { ItemSortField } from '../../../../shared/items'
import { formatDateTime, formatShortDateTime } from '../../utils/format'
import ItemTag from './ItemTag.vue'

type Sort = { field: ItemSortField; dir: 'asc' | 'desc' }

const { items, sort } = defineProps<{ items: Item[]; sort: Sort }>()
const emit = defineEmits<{ sort: [Sort]; open: [id: string] }>()

const columns: { key: string; label: string; sortable?: ItemSortField; cls?: string }[] = [
  { key: 'no', label: '번호', sortable: 'no', cls: 'num' },
  { key: 'type', label: '유형' },
  { key: 'area', label: '기능 영역' },
  { key: 'title', label: '제목', cls: 'title' },
  { key: 'status', label: '상태', sortable: 'status' },
  { key: 'priority', label: '우선', sortable: 'priority' },
  { key: 'result', label: '결과' },
  { key: 'assignee', label: '담당자' },
  { key: 'updated_at', label: '수정', sortable: 'updated_at' }
]

function sortBy(field: ItemSortField): void {
  // 같은 열을 다시 누르면 방향만 바꾼다. 우선순위·상태는 오름차순(상·등록 먼저)부터
  const dir =
    sort.field === field
      ? sort.dir === 'asc'
        ? 'desc'
        : 'asc'
      : field === 'priority' || field === 'status'
        ? 'asc'
        : 'desc'
  emit('sort', { field, dir })
}

const ariaSort = (field?: ItemSortField): 'ascending' | 'descending' | undefined =>
  field && sort.field === field ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined
</script>

<template>
  <table class="items">
    <thead>
      <tr>
        <th v-for="c in columns" :key="c.key" :class="c.cls" :aria-sort="ariaSort(c.sortable)">
          <button v-if="c.sortable" type="button" class="sort" @click="sortBy(c.sortable)">
            {{ c.label }}
            <svg
              v-if="sort.field === c.sortable"
              class="arrow"
              :class="{ up: sort.dir === 'asc' }"
              width="12"
              height="12"
              viewBox="0 0 12 12"
              aria-hidden="true"
            >
              <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.5" />
            </svg>
          </button>
          <template v-else>{{ c.label }}</template>
        </th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="item in items"
        :key="item.id"
        tabindex="0"
        :data-id="item.id"
        @click="emit('open', item.id)"
        @keydown.enter="emit('open', item.id)"
      >
        <td class="num no">{{ item.no ?? '' }}</td>
        <td><ItemTag :value="item.type" /></td>
        <td class="area">{{ item.area }}</td>
        <td class="title" :title="item.title">{{ item.title }}</td>
        <td><ItemTag :value="item.status" /></td>
        <td><ItemTag :value="item.priority" /></td>
        <td><ItemTag :value="item.result" /></td>
        <td>{{ item.assignee ?? '' }}</td>
        <td class="date" :title="formatDateTime(item.updated_at)">
          {{ formatShortDateTime(item.updated_at) }}
        </td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
/* 둥근 테두리 안에서도 머리글 고정(sticky)이 되도록 overflow: clip */
.items {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  table-layout: fixed;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  overflow: clip;
}
th,
td {
  height: 40px;
  padding: 0 12px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
tbody tr:last-child td {
  border-bottom: 0;
}
th {
  position: sticky;
  top: -24px;
  z-index: 1;
  height: 36px;
  background: var(--surface);
  border-bottom-color: var(--border);
  color: var(--muted);
  font-size: 12px;
  font-weight: 500;
}
th:nth-child(1) {
  width: 64px;
}
th:nth-child(2) {
  width: 92px;
}
th:nth-child(3) {
  width: 132px;
}
th:nth-child(5) {
  width: 96px;
}
th:nth-child(6) {
  width: 64px;
}
th:nth-child(7) {
  width: 88px;
}
th:nth-child(8) {
  width: 92px;
}
th:nth-child(9) {
  width: 104px;
}
.num {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.no {
  color: var(--muted);
  font-family: var(--mono);
  font-size: 12px;
}
.sort {
  display: inline-flex;
  gap: 4px;
  height: auto;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
}
.sort:hover:not(:disabled) {
  background: none;
  color: var(--fg);
}
.arrow {
  transition: transform 0.15s var(--ease);
}
.arrow.up {
  transform: rotate(180deg);
}
tbody tr {
  cursor: pointer;
  transition: background-color 0.12s var(--ease);
}
tbody tr:hover {
  background: var(--bg);
}
tbody tr:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
.title {
  color: var(--fg);
}
.area,
.date {
  color: var(--muted);
  font-size: 13px;
}
.date {
  font-variant-numeric: tabular-nums;
}
</style>
