<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { onBeforeRouteLeave, useRouter, type RouteLocationRaw } from 'vue-router'
import { MAX_ATTACHMENT_BYTES, extensionOf, isBlockedFile } from '../../../shared/attachments'
import { useConfigStore } from '../stores/config'
import { useItemEditor } from '../composables/useItemEditor'
import { usePasteFiles } from '../composables/usePasteFiles'
import { formatDateTime } from '../utils/format'
import ItemForm from '../components/items/ItemForm.vue'
import ItemTag from '../components/items/ItemTag.vue'
import AttachmentPanel from '../components/items/AttachmentPanel.vue'
import type { PendingFile } from '../components/items/types'
import CommentPanel from '../components/items/CommentPanel.vue'
import RunPanel from '../components/items/RunPanel.vue'

const { id } = defineProps<{ id?: string }>()
const router = useRouter()
const config = useConfigStore()
onMounted(() => config.load())

const areaNames = computed(() => config.areas.map((a) => a.name))
const editor = useItemEditor(
  () => id,
  () => areaNames.value
)
const { draft, baseline, errors, isNew } = editor

const assignees = computed(() => {
  const names = new Set(config.users.map((u) => u.name))
  if (baseline.value?.assignee) names.add(baseline.value.assignee)
  return [...names]
})

// ── 첨부 ─────────────────────────────────────────────
const pending = ref<PendingFile[]>([])
const attachBusy = ref(false)
const attachError = ref('')
let pendingKey = 0

function checkFile(f: File): string | null {
  if (isBlockedFile(f.name))
    return `실행 파일 형식(.${extensionOf(f.name)})은 첨부할 수 없습니다: ${f.name}`
  if (f.size > MAX_ATTACHMENT_BYTES) return `25MB 이하만 첨부할 수 있습니다: ${f.name}`
  if (f.size === 0) return `빈 파일입니다: ${f.name}`
  return null
}

async function upload(itemId: string, f: File): Promise<boolean> {
  const res = await window.api.attachments.add(
    itemId,
    f.name,
    new Uint8Array(await f.arrayBuffer())
  )
  if (res.ok) editor.applyServerItem(res.data)
  else attachError.value = `${f.name}: ${res.error.message}`
  return res.ok
}

async function addFiles(files: File[]): Promise<void> {
  attachError.value = ''
  const ok = files.filter((f) => {
    const problem = checkFile(f)
    if (problem) attachError.value = problem
    return !problem
  })
  if (isNew.value) {
    for (const file of ok) {
      const url = file.type.startsWith('image/') ? URL.createObjectURL(file) : null
      pending.value.push({ key: ++pendingKey, file, url })
    }
    return
  }
  attachBusy.value = true
  for (const f of ok) await upload(baseline.value!.id, f)
  attachBusy.value = false
}

function removePending(key: number): void {
  const p = pending.value.find((x) => x.key === key)
  if (p?.url) URL.revokeObjectURL(p.url)
  pending.value = pending.value.filter((x) => x.key !== key)
}

async function removeAttachment(ref: string): Promise<void> {
  attachBusy.value = true
  const res = await window.api.attachments.remove(baseline.value!.id, ref)
  attachBusy.value = false
  if (res.ok) editor.applyServerItem(res.data)
  else attachError.value = res.error.message
}

usePasteFiles(addFiles)
onUnmounted(() => pending.value.forEach((p) => p.url && URL.revokeObjectURL(p.url)))

// ── 저장 ─────────────────────────────────────────────
async function save(): Promise<void> {
  if (editor.saving.value) return
  const out = await editor.save()
  if (!out.ok || !out.created) return
  // 새 항목: 저장 후 대기 중이던 첨부를 올리고 상세 화면으로
  attachBusy.value = true
  for (const p of [...pending.value]) {
    if (await upload(out.item.id, p.file)) removePending(p.key)
  }
  attachBusy.value = false
  router.replace({ name: 'item-detail', params: { id: out.item.id } })
}

// 실행 결과 기록으로 항목의 result·updated_at이 바뀜 → 입력 중인 내용은 유지하고 기준만 갱신
async function onRunRecorded(): Promise<void> {
  const res = await window.api.items.get(baseline.value!.id)
  if (res.ok) editor.applyServerItem(res.data)
}

function onKeydown(e: KeyboardEvent): void {
  if (e.ctrlKey && e.key.toLowerCase() === 's') {
    e.preventDefault()
    save()
  }
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

// ── 저장하지 않고 나가기 ─────────────────────────────
const leaveTarget = ref<RouteLocationRaw | null>(null)
let leaveConfirmed = false
const hasUnsaved = computed(() => editor.dirty.value || pending.value.length > 0)
onBeforeRouteLeave((to) => {
  if (leaveConfirmed || !hasUnsaved.value) return true
  leaveTarget.value = to.fullPath
  return false
})
function discardAndLeave(): void {
  leaveConfirmed = true
  if (leaveTarget.value) router.push(leaveTarget.value)
}

const statusText = computed(() => {
  if (editor.saving.value) return '저장 중…'
  if (editor.message.value && !editor.dirty.value) return editor.message.value
  if (Object.keys(errors.value).length) return editor.message.value || '입력 값을 확인해 주세요'
  return hasUnsaved.value ? '저장하지 않은 변경 사항' : ''
})
</script>

<template>
  <section class="detail">
    <RouterLink :to="{ name: 'items' }" class="back">← 목록</RouterLink>

    <p v-if="editor.loadError.value" class="error">{{ editor.loadError.value }}</p>

    <template v-else-if="!editor.loading.value">
      <header class="head">
        <h1>{{ isNew ? '새 항목' : baseline?.title }}</h1>
        <div v-if="baseline" class="meta">
          <span class="id">{{ baseline.id }}</span>
          <span class="no">#{{ baseline.no }}</span>
          <ItemTag :value="baseline.status" />
          <span v-if="baseline.build" class="stamp">{{ baseline.build }}</span>
          <span>등록 {{ baseline.reporter }} · {{ formatDateTime(baseline.created_at) }}</span>
          <span>수정 {{ formatDateTime(baseline.updated_at) }}</span>
        </div>
      </header>

      <div v-if="leaveTarget" class="notice warn" role="alert">
        저장하지 않은 변경 사항이 있습니다
        <button type="button" class="ghost" @click="leaveTarget = null">계속 편집</button>
        <button type="button" class="ghost danger" @click="discardAndLeave">버리고 이동</button>
      </div>
      <div v-if="editor.conflict.value" class="notice warn" role="alert">
        다른 곳에서 먼저 수정되었습니다 ({{
          editor.conflict.value.updated_at && formatDateTime(editor.conflict.value.updated_at)
        }})
        <button type="button" class="ghost" @click="editor.takeLatest()">최신 내용 불러오기</button>
        <button type="button" class="ghost" @click="editor.saveMineOverLatest()">
          내가 바꾼 칸만 다시 저장
        </button>
      </div>
      <div v-if="editor.noUser.value" class="notice warn" role="alert">
        등록·수정하려면 이름과 이니셜이 필요합니다
        <RouterLink :to="{ name: 'settings' }">설정에서 입력</RouterLink>
      </div>

      <form class="card" @submit.prevent="save">
        <ItemForm
          v-model="draft"
          :errors="errors"
          :areas="areaNames"
          :assignees="assignees"
          :is-new="isNew"
        />
        <div class="actions">
          <button type="submit" :disabled="editor.saving.value || (!isNew && !editor.dirty.value)">
            {{ isNew ? '등록' : '저장' }}
          </button>
          <span class="status" role="status">{{ statusText }}</span>
          <span class="shortcut"><kbd>Ctrl</kbd><kbd>S</kbd></span>
        </div>
      </form>

      <div class="card">
        <AttachmentPanel
          :refs="baseline?.attachments ?? []"
          :pending="pending"
          :busy="attachBusy"
          :error="attachError"
          @add="addFiles"
          @remove="removeAttachment"
          @remove-pending="removePending"
        />
      </div>

      <div v-if="baseline && baseline.type === '기능테스트'" class="card">
        <RunPanel
          :item-id="baseline.id"
          :default-build="baseline.build"
          :default-env="baseline.env"
          @recorded="onRunRecorded"
        />
      </div>

      <div v-if="baseline" class="card">
        <CommentPanel :item-id="baseline.id" />
      </div>
    </template>
  </section>
</template>

<style scoped>
.detail {
  max-width: 1120px;
}
.back {
  display: inline-flex;
  margin-bottom: 12px;
  color: var(--muted);
  font-size: 13px;
  text-decoration: none;
}
.back:hover {
  color: var(--fg);
}
.head {
  margin-bottom: 20px;
}
.head h1 {
  margin: 0 0 8px;
}
.meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 16px;
  color: var(--muted);
  font-size: 13px;
}
.id,
.no {
  font-family: var(--mono);
  font-size: 12px;
}
.notice .ghost:first-of-type {
  margin-left: auto;
}
.notice button {
  height: 28px;
}
.actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--line);
}
.status {
  color: var(--muted);
  font-size: 13px;
}
.shortcut {
  display: inline-flex;
  gap: 4px;
  margin-left: auto;
}
.error {
  color: var(--danger);
}
</style>
