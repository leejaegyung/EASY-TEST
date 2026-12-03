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
  <div class="field" :class="{ invalid: error }">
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
  grid-template-columns: 180px 1fr;
  gap: 12px;
  align-items: start;
  padding: 8px 0;
}
label {
  padding-top: 7px;
  color: var(--fg);
}
.control :deep(input),
.control :deep(select) {
  width: 100%;
  max-width: 520px;
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: 4px;
  font: inherit;
  background: #fff;
}
.invalid .control :deep(input) {
  border-color: var(--danger);
}
.hint,
.error {
  margin: 4px 0 0;
  font-size: 12px;
}
.hint {
  color: var(--muted);
}
.error {
  color: var(--danger);
}
</style>
