<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { RunSetup } from '../../stores/runSession'

const setup = defineModel<RunSetup>({ required: true })
const { areas, busy, buildError } = defineProps<{
  areas: string[]
  busy: boolean
  buildError?: string
}>()
const emit = defineEmits<{ start: [] }>()

const builds = ref<string[]>([])
onMounted(async () => {
  const res = await window.api.runs.builds()
  if (res.ok) builds.value = res.data
  if (!setup.value.build && builds.value.length) setup.value.build = builds.value[0]
})
</script>

<template>
  <form class="setup" @submit.prevent="emit('start')">
    <label>
      <span>빌드 <em>*</em></span>
      <input
        v-model="setup.build"
        name="build"
        list="run-builds"
        placeholder="예: v0.9.3"
        :class="{ invalid: buildError }"
        autofocus
      />
      <datalist id="run-builds">
        <option v-for="b in builds" :key="b" :value="b" />
      </datalist>
      <small v-if="buildError" class="err">{{ buildError }}</small>
    </label>
    <label>
      <span>테스트 환경</span>
      <input v-model="setup.env" name="env" placeholder="예: Win11 / Chrome 131" />
    </label>
    <label>
      <span>기능 영역</span>
      <select v-model="setup.area" name="area">
        <option value="">전체</option>
        <option v-for="a in areas" :key="a" :value="a">{{ a }}</option>
      </select>
    </label>
    <label class="check">
      <input v-model="setup.onlyRemaining" type="checkbox" name="onlyRemaining" />
      이 빌드에서 아직 결과가 없는 항목만
    </label>
    <div class="actions">
      <button type="submit" :disabled="busy">테스트 시작</button>
      <span class="hint">번호 순으로 기능테스트 항목을 하나씩 보여 줍니다 (반려 제외)</span>
    </div>
  </form>
</template>

<style scoped>
.setup {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  padding: 20px 24px;
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  background: var(--surface);
}
label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  color: var(--fg-2);
  font-size: 13px;
}
em {
  color: var(--danger);
  font-style: normal;
}
input:not([type='checkbox']),
select {
  width: 100%;
  font-size: 14px;
}
.invalid {
  border-color: var(--danger);
}
.err {
  color: var(--danger);
  font-size: 12px;
}
.check {
  grid-column: 1 / -1;
  flex-direction: row;
  align-items: center;
  gap: 8px;
  color: var(--fg);
  font-size: 14px;
}
.actions {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 12px;
  padding-top: 16px;
  border-top: 1px solid var(--line);
}
.hint {
  color: var(--muted);
  font-size: 13px;
}
</style>
