<script setup lang="ts">
import { computed } from 'vue'

// 상태·우선순위·결과·유형 표시.
// 색은 테스트 결과(Pass·Fail·Blocked)에만 쓰고, 나머지는 회색 글자와 작은 점으로 구분한다.
const { value } = defineProps<{ value: string | null }>()

const KIND: Record<string, string> = {
  // 결과
  Pass: 'result pass',
  Fail: 'result fail',
  Blocked: 'result blocked',
  미수행: 'quiet',
  // 상태: 열린 것은 진한 점, 처음 등록은 빈 점, 닫힌 것은 흐리게
  등록: 'status new',
  확인: 'status open',
  진행: 'status open',
  검증대기: 'status open',
  종료: 'status closed',
  보류: 'status closed',
  반려: 'status closed',
  // 우선순위
  상: 'prio high',
  중: 'prio',
  하: 'quiet',
  // 유형
  기능테스트: 'type',
  요청사항: 'type',
  버그: 'type'
}
const kind = computed(() => (value ? (KIND[value] ?? 'type') : 'type'))
</script>

<template>
  <span v-if="value" class="tag" :class="kind">{{ value }}</span>
</template>

<style scoped>
.tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  line-height: 20px;
  white-space: nowrap;
  color: var(--fg-2);
}
.quiet {
  color: var(--muted);
}

/* 상태 */
.status::before {
  content: '';
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
}
.status.new::before {
  box-shadow: inset 0 0 0 1.5px var(--fg-2);
}
.status.open {
  color: var(--fg);
}
.status.open::before {
  background: var(--fg-2);
}
.status.closed {
  color: var(--muted);
}
.status.closed::before {
  background: var(--border-strong);
}

/* 우선순위 */
.prio.high {
  color: var(--fg);
  font-weight: 600;
}

/* 결과: 앱에서 색이 있는 유일한 표시 */
.result {
  padding: 0 8px;
  border-radius: var(--r-sm);
  font-size: 12px;
  font-weight: 500;
}
.pass {
  color: var(--pass);
  background: var(--pass-soft);
}
.fail {
  color: var(--fail);
  background: var(--fail-soft);
}
.blocked {
  color: var(--blocked);
  background: var(--blocked-soft);
}
</style>
