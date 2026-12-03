<script setup lang="ts">
import type { SettingsErrors, UserSettings } from '../../../../shared/settings'
import FormField from './FormField.vue'

const model = defineModel<UserSettings>({ required: true })
defineProps<{ errors: SettingsErrors }>()
</script>

<template>
  <fieldset>
    <legend>사용자</legend>
    <FormField label="이름" for-id="user-name" hint="config 시트 users 목록과 같은 이름">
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
