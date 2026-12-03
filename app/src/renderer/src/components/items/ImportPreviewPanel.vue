<script setup lang="ts">
import { computed } from 'vue'
import type { ImportPreview } from '../../../../shared/excel'
import { summarizeImport } from '../../composables/useExcelTransfer'

const { preview, busy } = defineProps<{ preview: ImportPreview; busy: boolean }>()
const emit = defineEmits<{ apply: []; cancel: [] }>()

const skipped = computed(() => {
  const c = preview.counts
  return [
    c.itemsUnchanged && `이미 있는 항목 ${c.itemsUnchanged}건(파일 쪽이 최신 아님)`,
    c.activitySkipped && `이미 있는 코멘트·실행 이력 ${c.activitySkipped}건`,
    c.exampleRows && `템플릿 예시 ${c.exampleRows}행`
  ]
    .filter(Boolean)
    .join(', ')
})
const errors = computed(() => preview.issues.filter((i) => i.level === 'error'))
const warnings = computed(() => preview.issues.filter((i) => i.level === 'warning'))
</script>

<template>
  <section class="preview" aria-label="가져오기 미리보기">
    <h2>{{ preview.fileName }} 가져오기</h2>
    <p class="plan">
      <strong>{{ summarizeImport(preview.counts) }}</strong>
    </p>
    <p v-if="skipped" class="muted">건너뜀: {{ skipped }}</p>

    <details v-if="errors.length" open>
      <summary class="err">가져오지 않는 행 {{ errors.length }}개</summary>
      <ul>
        <li v-for="i in errors" :key="`${i.sheet}-${i.row}-${i.message}`">
          <code>{{ i.sheet }} {{ i.row }}행</code> {{ i.message }}
        </li>
      </ul>
    </details>
    <details v-if="warnings.length">
      <summary>알림 {{ warnings.length }}개</summary>
      <ul>
        <li v-for="i in warnings" :key="`${i.sheet}-${i.row}-${i.message}`">
          <code>{{ i.sheet }} {{ i.row }}행</code> {{ i.message }}
        </li>
      </ul>
    </details>

    <div class="actions">
      <button type="button" :disabled="busy" @click="emit('apply')">반영</button>
      <button type="button" class="ghost" :disabled="busy" @click="emit('cancel')">취소</button>
      <span class="muted">반영 전까지는 아무것도 바뀌지 않습니다</span>
    </div>
  </section>
</template>

<style scoped>
.preview {
  margin-bottom: 16px;
  padding: 20px 24px;
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  background: var(--surface);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.06);
}
h2 {
  margin: 0 0 8px;
}
.plan {
  margin: 0 0 4px;
}
.plan strong {
  font-weight: 500;
}
.muted {
  color: var(--muted);
  font-size: 13px;
}
details {
  margin-top: 12px;
  font-size: 13px;
}
summary {
  cursor: pointer;
  color: var(--fg-2);
}
.err {
  color: var(--danger);
}
ul {
  max-height: 200px;
  margin: 8px 0 0;
  padding-left: 20px;
  overflow: auto;
}
li + li {
  margin-top: 4px;
}
code {
  margin-right: 4px;
  color: var(--muted);
  font-size: 12px;
}
.actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 16px;
}
.actions .muted {
  margin-left: 8px;
}
</style>
