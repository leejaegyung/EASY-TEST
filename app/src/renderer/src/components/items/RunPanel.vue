<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { RUN_RESULTS, type RunResult, type TestRun } from '../../../../shared/domain'
import type { FieldErrors } from '../../../../shared/items'
import { formatDateTime } from '../../utils/format'
import ItemTag from './ItemTag.vue'

// 기능테스트 항목의 빌드별 실행 이력과 결과 기록
const { itemId, defaultBuild, defaultEnv } = defineProps<{
  itemId: string
  defaultBuild: string
  defaultEnv: string
}>()
const emit = defineEmits<{ recorded: [] }>()

const runs = ref<TestRun[]>([])
const form = reactive({ build: '', result: 'Pass' as RunResult, env: '', note: '' })
const errors = ref<FieldErrors>({})
const message = ref('')
const busy = ref(false)

async function load(): Promise<void> {
  const res = await window.api.runs.list(itemId)
  if (res.ok) runs.value = res.data
}
watch(
  () => itemId,
  () => {
    form.build = defaultBuild
    form.env = defaultEnv
    load()
  },
  { immediate: true }
)

async function record(): Promise<void> {
  busy.value = true
  const res = await window.api.runs.add({ item_id: itemId, ...form })
  busy.value = false
  if (res.ok) {
    runs.value = [res.data.run, ...runs.value]
    form.note = ''
    errors.value = {}
    message.value = ''
    emit('recorded')
  } else {
    errors.value = res.error.code === 'validation' ? res.error.fields : {}
    message.value = res.error.message
  }
}
</script>

<template>
  <section class="runs">
    <h2>
      실행 이력 <span class="count">{{ runs.length }}</span>
    </h2>

    <form class="record" @submit.prevent="record">
      <input
        v-model="form.build"
        placeholder="빌드"
        aria-label="실행 빌드"
        :class="{ invalid: errors.build }"
      />
      <select v-model="form.result" aria-label="실행 결과">
        <option v-for="r in RUN_RESULTS" :key="r" :value="r">{{ r }}</option>
      </select>
      <input v-model="form.env" placeholder="환경" aria-label="실행 환경" />
      <input
        v-model="form.note"
        class="note"
        :placeholder="form.result === 'Fail' ? 'Fail 사유 (필수)' : '메모'"
        aria-label="실행 메모"
        :class="{ invalid: errors.note }"
      />
      <button type="submit" :disabled="busy">결과 기록</button>
    </form>
    <p v-if="message" class="error" role="alert">{{ message }}</p>

    <table v-if="runs.length" class="data-table">
      <thead>
        <tr>
          <th>실행일시</th>
          <th>빌드</th>
          <th>결과</th>
          <th>환경</th>
          <th>테스트한 사람</th>
          <th>메모</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in runs" :key="r.run_id">
          <td class="num">{{ formatDateTime(r.executed_at) }}</td>
          <td>
            <span class="stamp">{{ r.build }}</span>
          </td>
          <td><ItemTag :value="r.result" /></td>
          <td>{{ r.env }}</td>
          <td>{{ r.tester }}</td>
          <td class="memo">{{ r.note }}</td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped>
h2 {
  margin: 0 0 12px;
}
.record {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}
.record input,
.record select {
  width: 128px;
}
.record .note {
  flex: 1;
}
.invalid {
  border-color: var(--danger) !important;
}
.error {
  margin: 0 0 12px;
  color: var(--danger);
  font-size: 13px;
}
.memo {
  color: var(--fg-2);
  white-space: pre-wrap;
}
</style>
