<script setup lang="ts">
import type { SettingsErrors, UserSettings } from '../../../../shared/settings'
import FormField from './FormField.vue'

const model = defineModel<UserSettings>({ required: true })
defineProps<{ errors: SettingsErrors }>()
const emit = defineEmits<{ guide: [] }>()
</script>

<template>
  <fieldset>
    <legend>
      사용자 <button type="button" class="link guide-btn" @click="emit('guide')">설정 방법</button>
    </legend>
    <FormField
      label="이름"
      for-id="user-name"
      hint="엑셀·구글 시트의 사용자 목록과 같은 이름. 등록자·작성자로 표시됨"
    >
      <input id="user-name" v-model="model.name" />
    </FormField>
    <FormField
      label="이니셜"
      for-id="user-initials"
      hint="항목 ID에 들어감 (예: 20261203-sjs-4f2a)"
      :error="errors['user.initials']"
    >
      <input id="user-initials" v-model="model.initials" maxlength="5" />
    </FormField>
  </fieldset>
</template>
