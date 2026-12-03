<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, useTemplateRef } from 'vue'
import type { Guide } from '../../../../shared/settingsGuides'

// 오른쪽에서 열리는 설정 안내. 단계마다 외부 페이지 링크와 '칸으로 이동'이 있다
const { guide } = defineProps<{ guide: Guide }>()
const emit = defineEmits<{ close: []; goto: [fieldId: string] }>()

const closeBtn = useTemplateRef<HTMLButtonElement>('closeBtn')
const opener = document.activeElement as HTMLElement | null

/** `글자`를 코드 모양으로 나눈다 (v-html 없이) */
function parts(text: string): { code: boolean; text: string }[] {
  return text.split('`').map((t, i) => ({ code: i % 2 === 1, text: t }))
}

function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    e.preventDefault()
    emit('close')
  }
}
onMounted(async () => {
  window.addEventListener('keydown', onKeydown)
  await nextTick()
  closeBtn.value?.focus()
})
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  opener?.focus?.()
})
</script>

<template>
  <Teleport to="body">
    <div class="backdrop" @click="emit('close')" />
    <aside class="guide" role="dialog" aria-modal="true" :aria-label="guide.title">
      <header>
        <h2>{{ guide.title }}</h2>
        <button
          ref="closeBtn"
          type="button"
          class="close"
          aria-label="안내 닫기"
          @click="emit('close')"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.5" />
          </svg>
        </button>
      </header>

      <div class="body">
        <p class="intro">
          <template v-for="(p, i) in parts(guide.intro)" :key="i">
            <code v-if="p.code">{{ p.text }}</code>
            <template v-else>{{ p.text }}</template>
          </template>
        </p>

        <ol class="steps">
          <li v-for="(step, n) in guide.steps" :key="step.title">
            <span class="num">{{ n + 1 }}</span>
            <div class="content">
              <h3>{{ step.title }}</h3>
              <p v-for="(para, j) in step.body" :key="j">
                <template v-for="(p, i) in parts(para)" :key="i">
                  <code v-if="p.code">{{ p.text }}</code>
                  <template v-else>{{ p.text }}</template>
                </template>
              </p>
              <div v-if="step.link || step.field" class="actions">
                <a v-if="step.link" :href="step.link.url" target="_blank" rel="noreferrer">
                  {{ step.link.label }}
                  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                    <path
                      d="M4.5 2.5h5v5M9.5 2.5 3 9"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                    />
                  </svg>
                </a>
                <button
                  v-if="step.field"
                  type="button"
                  class="ghost small"
                  @click="emit('goto', step.field)"
                >
                  칸으로 이동
                </button>
              </div>
            </div>
          </li>
        </ol>

        <ul v-if="guide.notes?.length" class="notes">
          <li v-for="(note, i) in guide.notes" :key="i">
            <template v-for="(p, k) in parts(note)" :key="k">
              <code v-if="p.code">{{ p.text }}</code>
              <template v-else>{{ p.text }}</template>
            </template>
          </li>
        </ul>
      </div>
    </aside>
  </Teleport>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 20;
  background: rgba(23, 23, 23, 0.16);
  animation: fade 0.2s var(--ease);
}
.guide {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 21;
  display: flex;
  flex-direction: column;
  width: min(480px, 100vw);
  background: var(--surface);
  border-left: 1px solid var(--border);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.06);
  animation: enter 0.24s var(--ease);
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 56px;
  padding: 0 16px 0 24px;
  border-bottom: 1px solid var(--line);
}
h2 {
  margin: 0;
}
.close {
  width: 32px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--muted);
}
.close:hover:not(:disabled) {
  background: var(--raised);
  border: 0;
  color: var(--fg);
}
.body {
  flex: 1;
  overflow: auto;
  padding: 20px 24px 32px;
}
.intro {
  margin: 0 0 24px;
  color: var(--fg-2);
  line-height: 22px;
}
.steps {
  display: flex;
  flex-direction: column;
  gap: 24px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.steps > li {
  display: grid;
  grid-template-columns: 24px 1fr;
  gap: 12px;
}
.num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: 1px solid var(--border-strong);
  border-radius: 50%;
  color: var(--fg-2);
  font-family: var(--mono);
  font-size: 12px;
}
h3 {
  margin: 2px 0 8px;
  font-size: 14px;
  font-weight: 600;
}
.content p {
  margin: 0 0 8px;
  color: var(--fg-2);
  line-height: 22px;
}
code {
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--raised);
  color: var(--fg);
  font-size: 12px;
  word-break: break-all;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-top: 4px;
}
.actions a {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  text-decoration: none;
}
.actions a:hover {
  text-decoration: underline;
}
.notes {
  margin: 32px 0 0;
  padding: 16px 16px 16px 32px;
  border-radius: var(--r-md);
  background: var(--raised);
  color: var(--fg-2);
  font-size: 13px;
  line-height: 20px;
}
.notes li + li {
  margin-top: 8px;
}
@keyframes enter {
  from {
    opacity: 0;
    transform: translateX(12px);
  }
}
@keyframes fade {
  from {
    opacity: 0;
  }
}
</style>
