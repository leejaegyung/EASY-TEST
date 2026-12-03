<script setup lang="ts">
import { ref, watch } from 'vue'
import { isImageName, parseAttachment } from '../../../../shared/attachments'

import type { PendingFile } from './types'

const { refs, pending, busy, error } = defineProps<{
  refs: string[]
  pending: PendingFile[]
  busy: boolean
  error: string
}>()
const emit = defineEmits<{
  add: [files: File[]]
  remove: [ref: string]
  removePending: [key: number]
}>()

// 저장된 이미지 첨부의 미리보기 (main에서 data URL로 받음)
const previews = ref<Record<string, string>>({})
watch(
  () => refs,
  async (list) => {
    for (const r of list) {
      if (r in previews.value || !isImageName(r)) continue
      const res = await window.api.attachments.preview(r)
      if (res.ok && res.data) previews.value = { ...previews.value, [r]: res.data }
    }
  },
  { immediate: true }
)

const dragging = ref(false)
const fileInput = ref<HTMLInputElement>()

function onDrop(e: DragEvent): void {
  dragging.value = false
  const files = Array.from(e.dataTransfer?.files ?? [])
  if (files.length) emit('add', files)
}
function onPick(e: Event): void {
  const input = e.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (files.length) emit('add', files)
}
async function open(r: string): Promise<void> {
  await window.api.attachments.open(r)
}
// 삭제는 한 번 더 눌러야 실행 (브라우저 확인창 대신)
const confirming = ref<string | null>(null)
function remove(r: string): void {
  if (confirming.value === r) {
    confirming.value = null
    emit('remove', r)
  } else confirming.value = r
}
</script>

<template>
  <section class="att">
    <h2>첨부 <span class="hint">스크린샷은 Ctrl+V로 붙여 넣기 · .eml·로그는 끌어 놓기</span></h2>

    <ul v-if="refs.length || pending.length" class="files">
      <li v-for="r in refs" :key="r" :data-ref="r">
        <img v-if="previews[r]" :src="previews[r]" alt="" class="thumb" @click="open(r)" />
        <button type="button" class="link" @click="open(r)">{{ parseAttachment(r).name }}</button>
        <button
          type="button"
          class="ghost danger small"
          :disabled="busy"
          @click="remove(r)"
          @blur="confirming = null"
        >
          {{ confirming === r ? '정말 삭제' : '삭제' }}
        </button>
      </li>
      <li v-for="p in pending" :key="p.key" class="pending">
        <img v-if="p.url" :src="p.url" alt="" class="thumb" />
        <span class="name">{{ p.file.name }}</span>
        <span class="badge off">저장 시 첨부</span>
        <button type="button" class="ghost small" @click="emit('removePending', p.key)">
          빼기
        </button>
      </li>
    </ul>

    <div
      class="drop"
      :class="{ dragging }"
      @dragover.prevent="dragging = true"
      @dragleave="dragging = false"
      @drop.prevent="onDrop"
    >
      여기에 파일을 끌어 놓거나
      <button type="button" class="ghost small" :disabled="busy" @click="fileInput?.click()">
        파일 선택
      </button>
      <input ref="fileInput" type="file" multiple hidden @change="onPick" />
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
h2 {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 0 0 12px;
}
.hint {
  color: var(--muted);
  font-size: 13px;
  font-weight: 400;
}
.files {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0 0 12px;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  align-items: center;
  gap: 12px;
}
.thumb {
  width: 72px;
  height: 48px;
  object-fit: cover;
  border: 1px solid var(--border);
  border-radius: var(--r-sm);
  cursor: pointer;
}
.name {
  color: var(--fg);
}
.drop {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 16px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--r-md);
  color: var(--muted);
  font-size: 13px;
  transition:
    border-color 0.15s var(--ease),
    background-color 0.15s var(--ease);
}
.drop.dragging {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.error {
  margin: 8px 0 0;
  color: var(--danger);
  font-size: 13px;
}
</style>
