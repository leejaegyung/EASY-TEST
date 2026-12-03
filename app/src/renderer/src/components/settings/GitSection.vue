<script setup lang="ts">
import {
  GIT_PROVIDERS,
  GIT_PROVIDER_LABELS,
  type GitSettings,
  type SettingsErrors
} from '../../../../shared/settings'
import FormField from './FormField.vue'
import SecretField from './SecretField.vue'

const model = defineModel<GitSettings>({ required: true })
defineProps<{ errors: SettingsErrors; ready: boolean }>()
const emit = defineEmits<{ guide: [] }>()
</script>

<template>
  <fieldset>
    <legend>
      Git (메일 서버 저장소)
      <span class="badge" :class="ready ? 'ok' : 'off'">{{ ready ? '입력 완료' : '입력 전' }}</span>
      <button type="button" class="link guide-btn" @click="emit('guide')">설정 방법</button>
    </legend>
    <p class="desc">
      커밋·태그를 읽어 '대상 빌드' 선택지와 커밋 링크로 씁니다 (읽기 전용). 연결은 3단계(3-6)에서
      합니다.
    </p>
    <FormField label="서버 종류" for-id="git-provider">
      <select id="git-provider" v-model="model.provider">
        <option v-for="p in GIT_PROVIDERS" :key="p" :value="p">{{ GIT_PROVIDER_LABELS[p] }}</option>
      </select>
    </FormField>
    <FormField
      label="서버 주소"
      for-id="git-server"
      hint="저장소 주소 전체를 아래 칸에 붙여 넣으면 자동으로 나뉨"
      :error="errors['git.serverUrl']"
    >
      <input id="git-server" v-model="model.serverUrl" placeholder="https://git.example.com" />
    </FormField>
    <FormField label="저장소" for-id="git-repo" :error="errors['git.repository']">
      <input
        id="git-repo"
        v-model="model.repository"
        placeholder="그룹/저장소 (예: mail/mail-server)"
      />
    </FormField>
    <FormField label="기본 브랜치" for-id="git-branch" :error="errors['git.defaultBranch']">
      <input id="git-branch" v-model="model.defaultBranch" />
    </FormField>
    <SecretField
      secret-key="git.accessToken"
      label="액세스 토큰"
      hint="읽기 권한만 있는 개인 액세스 토큰. 이 PC에 암호화 저장"
    />
  </fieldset>
</template>
