<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type {
  DataFolderCheck,
  DataLocationInfo,
  DataMoveMode
} from '../../../../shared/dataLocation'

// 데이터 폴더(DB + 첨부) 위치. 바꾸면 앱이 다시 시작된다
const info = ref<DataLocationInfo | null>(null)
const target = ref<DataFolderCheck | null>(null)
const mode = ref<DataMoveMode>('copy')
const busy = ref(false)
const error = ref('')
const restarting = ref(false)
const emit = defineEmits<{ guide: [] }>()

onMounted(async () => {
  const res = await window.api.dataLocation.get()
  if (res.ok) info.value = res.data
})

function choose(check: DataFolderCheck | null): void {
  target.value = check
  // 그 폴더에 데이터가 있으면 기본은 '그 데이터 사용' (덮어쓰기는 직접 골라야)
  mode.value = check?.hasData ? 'use' : 'copy'
}

async function pick(): Promise<void> {
  error.value = ''
  busy.value = true
  const res = await window.api.dataLocation.pick()
  busy.value = false
  if (res.ok) choose(res.data)
  else error.value = res.error.message
}

async function pickDefault(): Promise<void> {
  error.value = ''
  const res = await window.api.dataLocation.checkDefault()
  if (res.ok) choose(res.data)
  else error.value = res.error.message
}

async function apply(): Promise<void> {
  if (!target.value) return
  error.value = ''
  busy.value = true
  const res = await window.api.dataLocation.apply(target.value.dir, mode.value)
  busy.value = false
  if (res.ok) restarting.value = true
  else error.value = res.error.message
}

const openFolder = (): void => {
  window.api.dataLocation.openFolder()
}
</script>

<template>
  <fieldset class="data">
    <legend>
      데이터 위치
      <button type="button" class="link guide-btn" @click="emit('guide')">설정 방법</button>
    </legend>
    <template v-if="info">
      <p class="current">
        <code data-testid="data-dir">{{ info.dir }}</code>
        <span v-if="info.isDefault" class="badge">기본 위치</span>
      </p>
      <p class="hint">DB(mailqa.db)와 첨부 파일(attachments 폴더)이 있는 폴더입니다.</p>
      <div class="buttons">
        <button type="button" class="ghost" :disabled="busy || restarting" @click="pick">
          폴더 변경…
        </button>
        <button
          v-if="!info.isDefault"
          type="button"
          class="ghost"
          :disabled="busy || restarting"
          @click="pickDefault"
        >
          기본 위치로 되돌리기
        </button>
        <button type="button" class="ghost" @click="openFolder">탐색기에서 열기</button>
      </div>
    </template>

    <section v-if="target && !restarting" class="target" aria-label="새 데이터 위치">
      <p>
        새 위치: <code>{{ target.dir }}</code>
        <span v-if="target.isDefault" class="badge">기본 위치</span>
      </p>
      <p v-if="target.problem" class="err" role="alert">{{ target.problem }}</p>
      <template v-else>
        <p v-if="target.syncFolder" class="notice warn">
          OneDrive·Google Drive 같은 동기화 폴더입니다. 한 PC에서만 쓸 때는 괜찮지만, 여러 PC에서
          동시에 열면 DB 파일이 깨질 수 있습니다. 팀 공유는 3단계 Google 시트 동기화로 합니다.
        </p>
        <label>
          <input v-model="mode" type="radio" name="mode" value="copy" />
          지금 데이터를 이 폴더로 복사해서 사용
          <small v-if="target.hasData" class="warn-text">
            — 이 폴더에 이미 있는 데이터는 mailqa-backup-(날짜).db로 보관됩니다
          </small>
        </label>
        <label :class="{ disabled: !target.hasData }">
          <input v-model="mode" type="radio" name="mode" value="use" :disabled="!target.hasData" />
          이 폴더에 있는 데이터를 사용
          <small v-if="!target.hasData">— 이 폴더에는 데이터가 없습니다</small>
        </label>
        <p class="hint">원래 폴더의 데이터는 지우지 않습니다. 바꾸면 앱이 다시 시작됩니다.</p>
      </template>
      <div class="buttons">
        <button type="button" :disabled="busy || !!target.problem" @click="apply">
          변경하고 다시 시작
        </button>
        <button type="button" class="ghost" :disabled="busy" @click="target = null">취소</button>
      </div>
    </section>

    <p v-if="restarting" class="ok" role="status">변경했습니다. 앱을 다시 시작합니다…</p>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
  </fieldset>
</template>

<style scoped>
.current {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 4px;
}
code {
  font-size: 13px;
  word-break: break-all;
}
.current .badge {
  margin: 0;
  white-space: nowrap;
}
.hint {
  margin: 0 0 12px;
  color: var(--muted);
  font-size: 13px;
}
.buttons {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}
.target {
  margin: 4px 0 12px;
  padding: 16px 20px;
  border: 1px solid var(--border-strong);
  border-radius: var(--r-md);
  background: var(--bg);
}
.target p {
  margin: 0 0 12px;
}
.target .notice {
  margin-bottom: 12px;
}
label {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
label.disabled {
  color: var(--muted);
}
small {
  color: var(--muted);
  font-size: 13px;
}
.warn-text {
  color: var(--blocked);
}
.err {
  color: var(--danger);
}
.ok {
  color: var(--pass);
}
</style>
