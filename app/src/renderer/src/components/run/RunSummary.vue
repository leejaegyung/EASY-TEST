<script setup lang="ts">
import { computed } from 'vue'
import type { Item, TestRun } from '../../../../shared/domain'
import ItemTag from '../items/ItemTag.vue'

const { items, results, build } = defineProps<{
  items: Item[]
  results: Record<string, TestRun>
  build: string
}>()
const emit = defineEmits<{ go: [index: number]; end: [] }>()

// 확인이 필요한 항목: Fail·Blocked·미실행 (목록 순서 유지)
const followUps = computed(() =>
  items
    .map((item, i) => ({ item, i, run: results[item.id] }))
    .filter((x) => x.run?.result !== 'Pass')
)
</script>

<template>
  <section class="summary">
    <h2>
      <span class="stamp">{{ build }}</span> 테스트 결과
    </h2>
    <ul v-if="followUps.length" class="list">
      <li v-for="f in followUps" :key="f.item.id">
        <ItemTag :value="f.run?.result ?? '미수행'" />
        <button type="button" class="link title" @click="emit('go', f.i)">
          #{{ f.item.no }} {{ f.item.title }}
        </button>
        <span v-if="f.run?.note" class="note">{{ f.run.note }}</span>
        <RouterLink :to="{ name: 'item-detail', params: { id: f.item.id } }">상세</RouterLink>
      </li>
    </ul>
    <p v-else class="all-pass">모든 항목이 Pass입니다</p>
    <div class="actions">
      <button type="button" @click="emit('end')">새 테스트 시작</button>
    </div>
  </section>
</template>

<style scoped>
.summary {
  padding: 20px 24px;
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  background: var(--surface);
}
h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 12px;
}
.list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.list li {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 40px;
  border-bottom: 1px solid var(--line);
}
.list li > :first-child {
  width: 72px;
}
.title {
  color: var(--fg);
}
.title:hover:not(:disabled) {
  color: var(--accent);
}
.note {
  color: var(--muted);
  font-size: 13px;
}
.list a {
  margin-left: auto;
  font-size: 13px;
}
.all-pass {
  margin: 0;
  color: var(--pass);
}
.actions {
  margin-top: 16px;
}
</style>
