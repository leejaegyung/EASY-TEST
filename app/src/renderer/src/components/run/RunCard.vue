<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'
import type { Item, RunResult, TestRun } from '../../../../shared/domain'
import { formatDateTime } from '../../utils/format'
import ItemTag from '../items/ItemTag.vue'

// 항목 하나를 보여 주고 결과를 받는다.
// 단축키: 1 Pass · 2 Fail · 3 Blocked · ← 이전 · → 건너뛰기. 메모 칸에서 Enter = 기록
const { item, previous, busy } = defineProps<{
  item: Item
  /** 이 빌드에서 이미 기록한 결과 */
  previous?: TestRun
  busy: boolean
}>()
const emit = defineEmits<{ record: [result: RunResult, note: string]; prev: []; next: [] }>()

const note = ref('')
const needNote = ref(false)
const noteEl = useTemplateRef<HTMLInputElement>('noteEl')

watch(
  () => item.id,
  () => {
    note.value = ''
    needNote.value = false
  }
)

async function choose(result: RunResult): Promise<void> {
  if (busy) return
  if (result === 'Fail' && !note.value.trim()) {
    needNote.value = true
    await nextTick()
    noteEl.value?.focus()
    return
  }
  emit('record', result, note.value.trim())
}

function onNoteEnter(): void {
  if (needNote.value) choose('Fail')
  else if (note.value.trim()) choose('Blocked')
}

function onKeydown(e: KeyboardEvent): void {
  if (e.ctrlKey || e.altKey || e.metaKey) return
  const t = e.target as HTMLElement | null
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) {
    if (e.key === 'Escape') t.blur()
    return
  }
  const map: Record<string, () => void> = {
    '1': () => choose('Pass'),
    '2': () => choose('Fail'),
    '3': () => choose('Blocked'),
    ArrowLeft: () => emit('prev'),
    ArrowRight: () => emit('next')
  }
  const fn = map[e.key]
  if (fn) {
    e.preventDefault()
    fn()
  }
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <article class="card">
    <header>
      <div class="meta">
        <span class="no">#{{ item.no }}</span>
        <span class="id">{{ item.id }}</span>
        <span>{{ item.area }}</span>
        <ItemTag v-if="item.priority === '상'" :value="item.priority" />
        <RouterLink :to="{ name: 'item-detail', params: { id: item.id } }">상세 열기</RouterLink>
      </div>
      <h2>{{ item.title }}</h2>
    </header>

    <div class="body">
      <section>
        <h3>내용·재현 절차</h3>
        <p class="text">{{ item.description || '—' }}</p>
      </section>
      <section>
        <h3>기대 결과</h3>
        <p class="text expected">{{ item.expected || '—' }}</p>
        <p v-if="item.env" class="small">항목의 테스트 환경: {{ item.env }}</p>
      </section>
    </div>

    <p v-if="previous" class="previous">
      이 빌드에서 이미 기록함: <ItemTag :value="previous.result" /> {{ previous.tester }} ·
      {{ formatDateTime(previous.executed_at) }}
      <span v-if="previous.note">· {{ previous.note }}</span>
      — 다시 기록하면 이력에 추가됩니다
    </p>

    <div class="record">
      <input
        ref="noteEl"
        v-model="note"
        name="note"
        :class="{ invalid: needNote && !note.trim() }"
        :placeholder="needNote ? 'Fail 사유를 입력하고 Enter' : '메모 (Fail은 필수)'"
        aria-label="실행 메모"
        @keydown.enter.prevent="onNoteEnter"
      />
      <button type="button" class="ghost res pass" :disabled="busy" @click="choose('Pass')">
        <i class="dot" />Pass <kbd>1</kbd>
      </button>
      <button type="button" class="ghost res fail" :disabled="busy" @click="choose('Fail')">
        <i class="dot" />Fail <kbd>2</kbd>
      </button>
      <button type="button" class="ghost res blocked" :disabled="busy" @click="choose('Blocked')">
        <i class="dot" />Blocked <kbd>3</kbd>
      </button>
    </div>
    <p v-if="needNote && !note.trim()" class="need" role="alert">Fail은 사유가 필요합니다</p>

    <footer>
      <button type="button" class="ghost" @click="emit('prev')">← 이전</button>
      <button type="button" class="ghost" @click="emit('next')">건너뛰기 →</button>
    </footer>
  </article>
</template>

<style scoped>
.card {
  padding: 24px;
}
.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  color: var(--muted);
  font-size: 13px;
}
.meta a {
  margin-left: auto;
}
.no,
.id {
  font-family: var(--mono);
  font-size: 12px;
}
h2 {
  margin: 8px 0 20px;
  font-size: 20px;
  line-height: 28px;
}
.body {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
}
h3 {
  margin: 0 0 8px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 500;
}
.text {
  margin: 0;
  line-height: 24px;
  white-space: pre-wrap;
}
.expected {
  padding: 12px 16px;
  border-radius: var(--r-md);
  background: var(--raised);
}
.small {
  margin: 8px 0 0;
  color: var(--muted);
  font-size: 13px;
}
.previous {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin: 20px 0 0;
  color: var(--fg-2);
  font-size: 13px;
}
.record {
  display: flex;
  gap: 8px;
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid var(--line);
}
.record input {
  flex: 1;
  height: 40px;
}
.record input.invalid {
  border-color: var(--danger);
}
/* 결과 버튼은 차분하게: 색은 점에만, 누를 때 해당 색으로 옅게 */
.res {
  height: 40px;
  min-width: 112px;
  padding: 0 12px;
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 2px;
}
.pass .dot {
  background: var(--pass-dot);
}
.fail .dot {
  background: var(--fail);
}
.blocked .dot {
  background: var(--blocked-dot);
}
.pass:hover:not(:disabled) {
  background: var(--pass-soft);
}
.fail:hover:not(:disabled) {
  background: var(--fail-soft);
}
.blocked:hover:not(:disabled) {
  background: var(--blocked-soft);
}
.res kbd {
  margin-left: 4px;
}
.need {
  margin: 8px 0 0;
  color: var(--danger);
  font-size: 13px;
}
footer {
  display: flex;
  justify-content: space-between;
  margin-top: 20px;
}
</style>
