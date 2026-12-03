<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
import { useConfigStore } from '../stores/config'
import { useItemListStore } from '../stores/itemList'
import ItemFilters from '../components/items/ItemFilters.vue'
import ItemTable from '../components/items/ItemTable.vue'
import ImportPreviewPanel from '../components/items/ImportPreviewPanel.vue'
import { useExcelTransfer } from '../composables/useExcelTransfer'

const router = useRouter()
const list = useItemListStore()
const config = useConfigStore()
const { filter, items, loading, error } = storeToRefs(list)

// 검색어 입력 중에는 잠깐 기다렸다가 조회
let timer: ReturnType<typeof setTimeout> | undefined
watch(
  filter,
  () => {
    clearTimeout(timer)
    timer = setTimeout(list.load, 200)
  },
  { deep: true }
)
onUnmounted(() => clearTimeout(timer))

onMounted(() => {
  config.load()
  list.load()
})

// 팀원 목록(시트 동기화 전에는 비어 있음) + 항목에 실제로 쓰인 담당자 + 현재 선택값
const assignees = computed(() => {
  const names = new Set(config.users.map((u) => u.name))
  for (const i of items.value) if (i.assignee) names.add(i.assignee)
  if (filter.value.assignee) names.add(filter.value.assignee)
  return [...names].sort((a, b) => a.localeCompare(b, 'ko'))
})

// 가져오면 기능 영역·사용자 목록도 바뀔 수 있음
const excel = useExcelTransfer(() => {
  config.load(true)
  list.load()
})
const { preview, notice, busy: excelBusy } = excel

const open = (id: string): void => {
  router.push({ name: 'item-detail', params: { id } })
}
</script>

<template>
  <section>
    <header class="page-head">
      <h1>목록</h1>
      <span class="count" role="status">{{
        loading && !items.length ? '불러오는 중' : `${items.length}건`
      }}</span>
      <div class="tools">
        <button type="button" class="ghost" :disabled="excelBusy || !!preview" @click="excel.pick">
          엑셀 가져오기
        </button>
        <button type="button" class="ghost" :disabled="excelBusy" @click="excel.exportAll">
          엑셀 내보내기
        </button>
        <RouterLink :to="{ name: 'item-new' }" class="button-link">새 항목</RouterLink>
      </div>
    </header>

    <p
      v-if="notice"
      :class="['notice', notice.kind]"
      :role="notice.kind === 'error' ? 'alert' : 'status'"
    >
      {{ notice.text }}
      <RouterLink v-if="notice.noUser" :to="{ name: 'settings' }">설정에서 입력</RouterLink>
      <button type="button" class="close" aria-label="알림 닫기" @click="notice = null">×</button>
    </p>
    <ImportPreviewPanel
      v-if="preview"
      :preview="preview"
      :busy="excelBusy"
      @apply="excel.apply"
      @cancel="excel.cancel"
    />

    <ItemFilters
      v-model="filter"
      :areas="config.areas"
      :assignees="assignees"
      @reset="list.reset()"
    />

    <p v-if="error" class="error">{{ error }}</p>
    <ItemTable
      v-else-if="items.length"
      :items="items"
      :sort="filter.sort"
      @sort="filter.sort = $event"
      @open="open"
    />
    <div v-else-if="!loading" class="empty">
      <p>조건에 맞는 항목이 없습니다.</p>
      <p class="hint">필터를 바꾸거나 '새 항목'으로 등록하세요.</p>
    </div>
  </section>
</template>

<style scoped>
.error {
  color: var(--danger);
}
.empty {
  padding: 48px 0;
  border: 1px dashed var(--border-strong);
  border-radius: var(--r-lg);
  text-align: center;
  color: var(--muted);
}
.empty p {
  margin: 4px 0;
}
.hint {
  font-size: 13px;
}
</style>
