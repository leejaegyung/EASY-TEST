<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import type { Settings, SettingsErrors } from '../../../shared/settings'
import { useAppStore } from '../stores/app'
import { useSettingsStore } from '../stores/settings'
import UserSection from '../components/settings/UserSection.vue'
import DriveSection from '../components/settings/DriveSection.vue'
import GitSection from '../components/settings/GitSection.vue'
import DataLocationSection from '../components/settings/DataLocationSection.vue'
import SettingsGuide from '../components/settings/SettingsGuide.vue'
import { getGuide, type GuideId } from '../../../shared/settingsGuides'

const appStore = useAppStore()
const settingsStore = useSettingsStore()

// 입력 중인 값. 저장에 성공해야 store(저장된 값)에 반영된다
// reactive Proxy는 structuredClone이 안 되므로 JSON으로 복제
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v))

const draft = ref<Settings | null>(null)
const errors = ref<SettingsErrors>({})
const message = ref('')
const saving = ref(false)

const dirty = computed(() => JSON.stringify(draft.value) !== JSON.stringify(settingsStore.settings))
const statusText = computed(() => {
  if (Object.keys(errors.value).length > 0) return '입력 형식을 확인해 주세요'
  return dirty.value ? '저장하지 않은 변경 사항' : message.value
})

onMounted(async () => {
  await settingsStore.load()
  draft.value = clone(settingsStore.settings)
})

async function save(): Promise<void> {
  if (!draft.value) return
  saving.value = true
  message.value = ''
  const result = await settingsStore.save(draft.value)
  saving.value = false
  if (result.ok) {
    draft.value = clone(result.settings) // 주소 → ID 변환 등 정리된 값 반영
    errors.value = {}
    message.value = '저장했습니다'
  } else {
    errors.value = result.errors
  }
}

// 설정 방법 안내 (Git 안내는 지금 고른 서버 종류·주소에 맞춘다)
const guideId = ref<GuideId | null>(null)
const guide = computed(() =>
  guideId.value ? getGuide(guideId.value, draft.value?.git ?? undefined) : null
)

async function gotoField(fieldId: string): Promise<void> {
  guideId.value = null
  await nextTick()
  const input = document.getElementById(fieldId)
  const target = input ?? document.querySelector<HTMLElement>(`[data-field="${fieldId}"]`)
  target?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  const row = target?.closest<HTMLElement>('.field')
  if (row) {
    row.classList.remove('flash')
    void row.offsetWidth // 애니메이션 다시 시작
    row.classList.add('flash')
  }
  input?.focus({ preventScroll: true })
}

function reset(): void {
  draft.value = clone(settingsStore.settings)
  errors.value = {}
  message.value = ''
}
</script>

<template>
  <section class="settings">
    <h1>설정</h1>

    <p v-if="appStore.info && !appStore.info.encryptionAvailable" class="notice error">
      이 PC에서는 암호화 저장을 사용할 수 없어 토큰·보안 비밀번호를 저장할 수 없습니다.
    </p>

    <form v-if="draft" @submit.prevent="save">
      <UserSection v-model="draft.user" :errors="errors" @guide="guideId = 'user'" />
      <DriveSection
        v-model="draft.drive"
        :errors="errors"
        :ready="settingsStore.driveReady"
        @guide="guideId = 'drive'"
      />
      <GitSection
        v-model="draft.git"
        :errors="errors"
        :ready="settingsStore.gitReady"
        @guide="guideId = 'git'"
      />

      <div class="actions">
        <button type="submit" :disabled="saving || !dirty">설정 저장</button>
        <button type="button" class="ghost" :disabled="saving || !dirty" @click="reset">
          되돌리기
        </button>
        <span class="message" role="status">{{ statusText }}</span>
      </div>
    </form>

    <DataLocationSection @guide="guideId = 'data'" />

    <fieldset v-if="appStore.info" class="info">
      <legend>앱 정보</legend>
      <dl>
        <dt>앱 이름</dt>
        <dd>{{ appStore.info.name }}</dd>
        <dt>버전</dt>
        <dd>{{ appStore.info.version }}</dd>
        <dt>앱 설정 위치</dt>
        <dd>{{ appStore.info.userDataPath }}</dd>
        <dt>DB 파일</dt>
        <dd>{{ appStore.info.dbPath }} (스키마 v{{ appStore.info.schemaVersion }})</dd>
      </dl>
    </fieldset>

    <SettingsGuide v-if="guide" :guide="guide" @close="guideId = null" @goto="gotoField" />
  </section>
</template>

<style scoped>
.settings {
  max-width: 880px;
}
.actions {
  position: sticky;
  bottom: -48px;
  z-index: 2;
  display: flex;
  gap: 8px;
  align-items: center;
  margin: 0 0 16px;
  padding: 12px 0;
  background: var(--bg);
  border-top: 1px solid var(--line);
}
.message {
  color: var(--muted);
  font-size: 13px;
}
.info dl {
  display: grid;
  grid-template-columns: 176px 1fr;
  gap: 8px 16px;
  margin: 0 0 12px;
}
.info dt {
  color: var(--fg-2);
}
.info dd {
  margin: 0;
  color: var(--fg);
  font-family: var(--mono);
  font-size: 12px;
  line-height: 20px;
  word-break: break-all;
}
</style>
