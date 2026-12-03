<script setup lang="ts">
defineProps<{
  label: string
  /** label의 for와 연결할 입력 id */
  forId?: string
  hint?: string
  error?: string
}>()
</script>

<template>
  <div class="field" :class="{ invalid: error }" :data-field="forId">
    <label :for="forId">{{ label }}</label>
    <div class="control">
      <slot />
      <p v-if="error" class="error">{{ error }}</p>
      <p v-else-if="hint" class="hint">{{ hint }}</p>
    </div>
  </div>
</template>

<style scoped>
.field {
  display: grid;
  grid-template-columns: 176px 1fr;
  gap: 16px;
  align-items: start;
  margin: 0 -12px;
  padding: 8px 12px;
  border-radius: var(--r-md);
}
label {
  padding-top: 6px;
  color: var(--fg-2);
}
.control :deep(input),
.control :deep(select) {
  width: 100%;
  max-width: 520px;
}
.invalid .control :deep(input) {
  border-color: var(--danger);
}
.hint,
.error {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 16px;
}
.hint {
  color: var(--muted);
}
.error {
  color: var(--danger);
}
</style>
