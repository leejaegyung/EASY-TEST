<script setup lang="ts">
import { ref, watch } from 'vue'
import type { ItemComment } from '../../../../shared/domain'
import { formatDateTime } from '../../utils/format'

const { itemId } = defineProps<{ itemId: string }>()

const comments = ref<ItemComment[]>([])
const text = ref('')
const error = ref('')
const busy = ref(false)

async function load(): Promise<void> {
  const res = await window.api.comments.list(itemId)
  if (res.ok) comments.value = res.data
}
watch(() => itemId, load, { immediate: true })

async function add(): Promise<void> {
  if (!text.value.trim() || busy.value) return
  busy.value = true
  const res = await window.api.comments.add(itemId, text.value)
  busy.value = false
  if (res.ok) {
    comments.value = [...comments.value, res.data]
    text.value = ''
    error.value = ''
  } else {
    error.value = res.error.message
  }
}
</script>

<template>
  <section class="comments">
    <h2>
      코멘트 <span class="count">{{ comments.length }}</span>
    </h2>
    <ol v-if="comments.length">
      <li v-for="c in comments" :key="c.comment_id">
        <div class="meta">
          <strong>{{ c.author }}</strong>
          <time :datetime="c.created_at">{{ formatDateTime(c.created_at) }}</time>
        </div>
        <p>{{ c.content }}</p>
      </li>
    </ol>
    <form @submit.prevent="add">
      <textarea
        v-model="text"
        rows="3"
        placeholder="코멘트 입력"
        aria-label="코멘트"
        @keydown.ctrl.enter.prevent="add"
      />
      <div class="row">
        <span v-if="error" class="error" role="alert">{{ error }}</span>
        <span class="keys"><kbd>Ctrl</kbd><kbd>Enter</kbd></span>
        <button type="submit" :disabled="busy || !text.trim()">코멘트 등록</button>
      </div>
    </form>
  </section>
</template>

<style scoped>
h2 {
  margin: 0 0 12px;
}
ol {
  display: flex;
  flex-direction: column;
  margin: 0 0 16px;
  padding: 0;
  list-style: none;
}
li {
  padding: 12px 0;
  border-bottom: 1px solid var(--line);
}
li:first-child {
  padding-top: 0;
}
.meta {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 13px;
}
.meta strong {
  font-weight: 500;
}
time {
  color: var(--muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
p {
  margin: 4px 0 0;
  white-space: pre-wrap;
}
textarea {
  width: 100%;
}
.row {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 12px;
  margin-top: 8px;
}
.keys {
  display: inline-flex;
  gap: 4px;
}
.error {
  margin-right: auto;
  color: var(--danger);
  font-size: 13px;
}
</style>
