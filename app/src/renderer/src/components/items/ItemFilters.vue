<script setup lang="ts">
import { computed } from 'vue'
import { ITEM_STATUSES, ITEM_TYPES, type Area } from '../../../../shared/domain'
import type { ListFilter } from '../../stores/itemList'

const filter = defineModel<ListFilter>({ required: true })
/** assignees: 담당자 선택지 (팀원 목록 + 항목에 쓰인 이름) */
const { areas, assignees } = defineProps<{ areas: Area[]; assignees: string[] }>()
const emit = defineEmits<{ reset: [] }>()

function toggle<T extends string>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

const ALL = '__all'
const NONE = '__none'
const assignee = computed({
  get: () =>
    filter.value.assignee === undefined
      ? ALL
      : filter.value.assignee === null
        ? NONE
        : filter.value.assignee,
  set: (v: string) => {
    filter.value.assignee = v === ALL ? undefined : v === NONE ? null : v
  }
})

const area = computed({
  get: () => filter.value.areas[0] ?? ALL,
  set: (v: string) => {
    filter.value.areas = v === ALL ? [] : [v]
  }
})
</script>

<template>
  <div class="filters">
    <div class="row">
      <input
        v-model="filter.query"
        class="search"
        type="search"
        placeholder="제목·내용·ID 검색"
        aria-label="검색"
      />
      <select v-model="area" aria-label="기능 영역">
        <option :value="ALL">전체 영역</option>
        <option v-for="a in areas" :key="a.name" :value="a.name">{{ a.name }}</option>
      </select>
      <select v-model="assignee" aria-label="담당자">
        <option :value="ALL">전체 담당자</option>
        <option :value="NONE">미지정</option>
        <option v-for="name in assignees" :key="name" :value="name">{{ name }}</option>
      </select>
      <button type="button" class="ghost" @click="emit('reset')">필터 초기화</button>
    </div>

    <div class="row">
      <span class="label">유형</span>
      <button
        v-for="t in ITEM_TYPES"
        :key="t"
        type="button"
        class="chip"
        :aria-pressed="filter.types.includes(t)"
        @click="filter.types = toggle(filter.types, t)"
      >
        {{ t }}
      </button>

      <span class="label">상태</span>
      <button
        v-for="s in ITEM_STATUSES"
        :key="s"
        type="button"
        class="chip"
        :aria-pressed="filter.statuses.includes(s)"
        @click="filter.statuses = toggle(filter.statuses, s)"
      >
        {{ s }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.filters {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 16px;
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.search {
  width: 280px;
}
.label {
  margin-left: 12px;
  color: var(--muted);
  font-size: 13px;
}
.label:first-child {
  margin-left: 0;
}
/* 켜고 끄는 칩: 선택은 흰 바탕 + 테두리, 꺼진 것은 회색 글자 */
.chip {
  height: 28px;
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--muted);
  font-size: 13px;
  font-weight: 400;
}
.chip:hover:not(:disabled) {
  background: rgba(23, 23, 23, 0.04);
  border-color: var(--border);
  color: var(--fg);
}
.chip[aria-pressed='true'] {
  border-color: var(--border-strong);
  background: var(--surface);
  color: var(--fg);
  font-weight: 500;
}
</style>
