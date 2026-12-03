<script setup lang="ts">
import type { DriveSettings, SettingsErrors } from '../../../../shared/settings'
import FormField from './FormField.vue'
import SecretField from './SecretField.vue'

const model = defineModel<DriveSettings>({ required: true })
defineProps<{ errors: SettingsErrors; ready: boolean }>()
const emit = defineEmits<{ guide: [] }>()
</script>

<template>
  <fieldset>
    <legend>
      Google Drive
      <span class="badge" :class="ready ? 'ok' : 'off'">{{ ready ? '입력 완료' : '입력 전' }}</span>
      <button type="button" class="link guide-btn" @click="emit('guide')">설정 방법</button>
    </legend>
    <p class="desc">
      데이터 원본(구글 시트)과 첨부 파일 폴더. 동기화는 3단계에서 연결되며, 지금은 정보만
      저장합니다.
    </p>
    <FormField
      label="구글 시트"
      for-id="drive-sheet"
      hint="시트 주소를 그대로 붙여 넣으면 ID만 저장"
      :error="errors['drive.spreadsheetId']"
    >
      <input
        id="drive-sheet"
        v-model="model.spreadsheetId"
        placeholder="https://docs.google.com/spreadsheets/d/…"
      />
    </FormField>
    <FormField
      label="첨부 폴더"
      for-id="drive-folder"
      hint="Drive 폴더 주소 또는 ID"
      :error="errors['drive.attachmentsFolderId']"
    >
      <input
        id="drive-folder"
        v-model="model.attachmentsFolderId"
        placeholder="https://drive.google.com/drive/folders/…"
      />
    </FormField>
    <FormField
      label="OAuth 클라이언트 ID"
      for-id="drive-client-id"
      hint="Google Cloud 콘솔에서 만든 데스크톱 앱 클라이언트 ID. 만드는 법은 '설정 방법'"
      :error="errors['drive.oauthClientId']"
    >
      <input
        id="drive-client-id"
        v-model="model.oauthClientId"
        placeholder="…apps.googleusercontent.com"
      />
    </FormField>
    <SecretField
      secret-key="drive.oauthClientSecret"
      label="OAuth 클라이언트 보안 비밀번호"
      hint="같은 화면의 '클라이언트 보안 비밀번호'. 이 PC에 암호화 저장"
    />
  </fieldset>
</template>
