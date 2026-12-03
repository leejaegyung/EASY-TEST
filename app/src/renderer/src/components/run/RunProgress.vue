<script setup lang="ts">
import type { Item, TestRun } from '../../../../shared/domain'

// 항목마다 한 칸: 결과 색, 현재 위치 표시. 누르면 그 항목으로 이동
const { items, results, index } = defineProps<{
  items: Item[]
  results: Record<string, TestRun>
  index: number | null
}>()
const emit = defineEmits<{ go: [index: number] }>()
</script>

<template>
  <ol class="progress" aria-label="진행 상황">
    <li v-for="(item, i) in items" :key="item.id">
      <button
        type="button"
        :class="['cell', results[item.id]?.result ?? 'none', { here: i === index }]"
        :title="`#${item.no} ${item.title}${results[item.id] ? ' — ' + results[item.id].result : ''}`"
        :aria-current="i === index ? 'step' : undefined"
        @click="emit('go', i)"
      />
    </li>
  </ol>
</template>

<style scoped>
.progress {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.cell {
  display: block;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 1px solid var(--border-strong);
  border-radius: 4px;
  background: var(--surface);
  transition:
    transform 0.12s var(--ease),
    background-color 0.15s var(--ease);
}
.cell:hover:not(:disabled) {
  background: var(--raised);
  border-color: var(--muted);
}
.cell.Pass,
.cell.Pass:hover:not(:disabled) {
  background: var(--pass-dot);
  border-color: var(--pass-dot);
}
.cell.Fail,
.cell.Fail:hover:not(:disabled) {
  background: var(--fail);
  border-color: var(--fail);
}
.cell.Blocked,
.cell.Blocked:hover:not(:disabled) {
  background: var(--blocked-dot);
  border-color: var(--blocked-dot);
}
.cell.here {
  outline: 2px solid var(--fg);
  outline-offset: 2px;
}
</style>
