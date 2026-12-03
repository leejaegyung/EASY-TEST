<script setup lang="ts">
import { computed } from 'vue'
import { ITEM_STATUSES, ITEM_TYPES, PRIORITIES, TEST_RESULTS } from '../../../../shared/domain'
import type { FieldErrors } from '../../../../shared/items'
import type { ItemDraft } from '../../composables/useItemEditor'

const draft = defineModel<ItemDraft>({ required: true })
const { errors, areas, assignees, isNew } = defineProps<{
  errors: FieldErrors
  areas: string[]
  /** 담당자 입력 제안 목록 */
  assignees: string[]
  isNew: boolean
}>()

// 목록에서 빠진 영역이라도 기존 값은 선택지에 남긴다
const areaOptions = computed(() =>
  draft.value.area && !areas.includes(draft.value.area) ? [...areas, draft.value.area] : areas
)
const needsExpected = computed(
  () => draft.value.type === '기능테스트' || draft.value.type === '버그'
)
const needsActual = computed(() => draft.value.type === '버그' || draft.value.result === 'Fail')
const showResult = computed(() => !isNew && draft.value.type === '기능테스트')
</script>

<template>
  <div class="form">
    <div class="grid">
      <label class="f" :class="{ invalid: errors.type }">
        <span>유형 <em>*</em></span>
        <select v-model="draft.type" name="type">
          <option v-for="t in ITEM_TYPES" :key="t" :value="t">{{ t }}</option>
        </select>
        <small v-if="errors.type">{{ errors.type }}</small>
      </label>

      <label class="f" :class="{ invalid: errors.area }">
        <span>기능 영역 <em>*</em></span>
        <select v-model="draft.area" name="area">
          <option value="" disabled>선택</option>
          <option v-for="a in areaOptions" :key="a" :value="a">{{ a }}</option>
        </select>
        <small v-if="errors.area">{{ errors.area }}</small>
      </label>

      <label class="f" :class="{ invalid: errors.priority }">
        <span>우선순위</span>
        <select v-model="draft.priority" name="priority">
          <option v-for="p in PRIORITIES" :key="p" :value="p">{{ p }}</option>
        </select>
      </label>

      <label v-if="!isNew" class="f" :class="{ invalid: errors.status }">
        <span>상태</span>
        <select v-model="draft.status" name="status">
          <option v-for="s in ITEM_STATUSES" :key="s" :value="s">{{ s }}</option>
        </select>
        <small v-if="errors.status">{{ errors.status }}</small>
      </label>

      <label class="f" :class="{ invalid: errors.assignee }">
        <span>담당자</span>
        <input
          v-model="draft.assignee"
          name="assignee"
          list="assignee-options"
          placeholder="미지정"
        />
        <datalist id="assignee-options">
          <option v-for="n in assignees" :key="n" :value="n" />
        </datalist>
      </label>

      <label v-if="showResult" class="f" :class="{ invalid: errors.result }">
        <span>테스트 결과</span>
        <select v-model="draft.result" name="result">
          <option v-for="r in TEST_RESULTS" :key="r" :value="r">{{ r }}</option>
        </select>
        <small v-if="errors.result">{{ errors.result }}</small>
      </label>

      <label class="f" :class="{ invalid: errors.build }">
        <span>대상 빌드</span>
        <input v-model="draft.build" name="build" placeholder="v0.9.2 또는 커밋 7자리" />
        <small v-if="errors.build">{{ errors.build }}</small>
      </label>

      <label class="f" :class="{ invalid: errors.env }">
        <span>테스트 환경</span>
        <input v-model="draft.env" name="env" placeholder="Win11 / Chrome 131" />
        <small v-if="errors.env">{{ errors.env }}</small>
      </label>
    </div>

    <label class="f wide" :class="{ invalid: errors.title }">
      <span>제목 <em>*</em></span>
      <input v-model="draft.title" name="title" maxlength="200" placeholder="한 줄 요약" />
      <small v-if="errors.title">{{ errors.title }}</small>
    </label>

    <label class="f wide" :class="{ invalid: errors.description }">
      <span>내용 · 재현 절차</span>
      <textarea
        v-model="draft.description"
        name="description"
        rows="6"
        placeholder="1. 메일 쓰기&#10;2. 30MB 파일 첨부&#10;3. 보내기"
      />
      <small v-if="errors.description">{{ errors.description }}</small>
    </label>

    <div class="pair">
      <label class="f" :class="{ invalid: errors.expected }">
        <span>기대 결과 <em v-if="needsExpected">*</em></span>
        <textarea v-model="draft.expected" name="expected" rows="3" />
        <small v-if="errors.expected">{{ errors.expected }}</small>
      </label>
      <label class="f" :class="{ invalid: errors.actual }">
        <span>실제 결과 <em v-if="needsActual">*</em></span>
        <textarea v-model="draft.actual" name="actual" rows="3" />
        <small v-if="errors.actual">{{ errors.actual }}</small>
      </label>
    </div>
  </div>
</template>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}
.pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
.f {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.f > span {
  color: var(--fg-2);
  font-size: 13px;
}
em {
  color: var(--danger);
  font-style: normal;
}
input,
select,
textarea {
  width: 100%;
}
.invalid input,
.invalid select,
.invalid textarea {
  border-color: var(--danger);
}
small {
  color: var(--danger);
  font-size: 12px;
}
</style>
