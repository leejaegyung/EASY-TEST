<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useConfigStore } from '../stores/config'
import { useRunSessionStore } from '../stores/runSession'
import RunSetupForm from '../components/run/RunSetupForm.vue'
import RunCard from '../components/run/RunCard.vue'
import RunProgress from '../components/run/RunProgress.vue'
import RunSummary from '../components/run/RunSummary.vue'

const config = useConfigStore()
const session = useRunSessionStore()
const { setup, active, finished, queue, index, results, current, counts, loading, error } =
  storeToRefs(session)
onMounted(() => config.load())

const areaNames = computed(() => config.areas.map((a) => a.name))
const done = computed(() => queue.value.length - counts.value.미실행)
</script>

<template>
  <section class="run">
    <header class="page-head">
      <h1>테스트 실행</h1>
      <template v-if="active">
        <span class="stamp">{{ setup.build }}</span>
        <span v-if="setup.env" class="env">{{ setup.env }}</span>
        <div class="tools">
          <button type="button" class="ghost" @click="session.end()">테스트 끝내기</button>
        </div>
      </template>
    </header>

    <div v-if="error && session.errorCode !== 'validation'" class="notice warn" role="alert">
      {{ error }}
      <RouterLink v-if="session.errorCode === 'no_user'" :to="{ name: 'settings' }">
        설정에서 입력
      </RouterLink>
    </div>

    <RunSetupForm
      v-if="!active"
      v-model="setup"
      :areas="areaNames"
      :busy="loading"
      :build-error="session.fieldErrors.build"
      @start="session.start()"
    />

    <template v-else>
      <section class="board" aria-label="진행">
        <div class="status">
          <span role="status" class="count">
            {{ finished ? '완료' : `${index + 1} / ${queue.length}` }} · 기록 {{ done }}건
          </span>
          <span class="tally">
            <span class="p"><i />Pass {{ counts.Pass }}</span>
            <span class="f"><i />Fail {{ counts.Fail }}</span>
            <span class="b"><i />Blocked {{ counts.Blocked }}</span>
            <span class="n"><i />남음 {{ counts.미실행 }}</span>
          </span>
        </div>
        <RunProgress
          :items="queue"
          :results="results"
          :index="finished ? null : index"
          @go="session.go"
        />
      </section>

      <RunSummary
        v-if="finished"
        :items="queue"
        :results="results"
        :build="setup.build"
        @go="session.go"
        @end="session.end()"
      />
      <RunCard
        v-else-if="current"
        :item="current"
        :previous="results[current.id]"
        :busy="loading"
        @record="session.record"
        @prev="session.prev()"
        @next="session.next()"
      />
    </template>
  </section>
</template>

<style scoped>
.run {
  max-width: 1120px;
}
.env {
  color: var(--muted);
}
.board {
  margin-bottom: 16px;
  padding: 16px 20px;
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  background: var(--surface);
}
.status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  font-size: 13px;
}
.count {
  color: var(--fg);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.tally {
  display: flex;
  gap: 16px;
  color: var(--fg-2);
  font-variant-numeric: tabular-nums;
}
.tally > span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.tally i {
  width: 8px;
  height: 8px;
  border-radius: 2px;
}
.p i {
  background: var(--pass-dot);
}
.f i {
  background: var(--fail);
}
.b i {
  background: var(--blocked-dot);
}
.n i {
  box-shadow: inset 0 0 0 1px var(--border-strong);
}
</style>
