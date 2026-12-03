<script setup lang="ts">
import { computed, ref } from 'vue'
import type { SecretKey } from '../../../../shared/settings'
import { useSettingsStore } from '../../stores/settings'
import FormField from './FormField.vue'

// 비밀 값 입력 칸. 저장된 값은 다시 보여주지 않고 '저장됨' 여부만 표시한다.
// 일반 설정의 저장 버튼과 별개로 즉시 저장·삭제한다.
const props = defineProps<{
  secretKey: SecretKey
  label: string
  hint?: string
}>()

const store = useSettingsStore()
const saved = computed(() => store.secrets?.[props.secretKey] ?? false)
const editing = ref(false)
const value = ref('')
const error = ref<string>()
const busy = ref(false)
const inputId = `secret-${props.secretKey.replace('.', '-')}`

const showInput = computed(() => !saved.value || editing.value)

async function run(action: () => Promise<string | null>): Promise<void> {
  busy.value = true
  error.value = (await action()) ?? undefined
  busy.value = false
  if (!error.value) {
    editing.value = false
    value.value = ''
  }
}

const save = (): Promise<void> => run(() => store.setSecret(props.secretKey, value.value))
const remove = (): Promise<void> => run(() => store.deleteSecret(props.secretKey))
function cancel(): void {
  editing.value = false
  value.value = ''
  error.value = undefined
}
</script>

<template>
  <FormField :label="label" :for-id="inputId" :hint="hint" :error="error">
    <div v-if="showInput" class="row">
      <input
        :id="inputId"
        v-model="value"
        type="password"
        autocomplete="off"
        spellcheck="false"
        :disabled="busy"
        @keydown.enter.prevent="value.trim() && save()"
      />
      <button type="button" :disabled="busy || !value.trim()" @click="save">저장</button>
      <button v-if="saved" type="button" class="ghost" :disabled="busy" @click="cancel">
        취소
      </button>
    </div>
    <div v-else class="row">
      <span class="badge ok" :data-testid="`${secretKey}-saved`">저장됨 (암호화)</span>
      <button type="button" class="ghost" :disabled="busy" @click="editing = true">변경</button>
      <button type="button" class="ghost danger" :disabled="busy" @click="remove">삭제</button>
    </div>
  </FormField>
</template>

<style scoped>
.row {
  display: flex;
  gap: 8px;
  align-items: center;
  max-width: 520px;
}
.row input {
  flex: 1;
}
</style>
