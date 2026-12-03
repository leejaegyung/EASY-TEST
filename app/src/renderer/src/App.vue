<script setup lang="ts">
import { onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useAppStore } from './stores/app'

const appStore = useAppStore()
const route = useRoute()
// 상세·등록 화면에서도 상위 메뉴(목록)를 활성으로
const isActive = (to: string): boolean => route.path === to || route.meta.section === to
onMounted(() => appStore.load())

const nav = [
  { to: '/items', label: '목록' },
  { to: '/run', label: '테스트 실행' },
  { to: '/dashboard', label: '대시보드' },
  { to: '/settings', label: '설정' }
]
</script>

<template>
  <div class="layout">
    <aside class="sidebar">
      <div class="brand">메일 QA 관리</div>
      <nav>
        <RouterLink
          v-for="item in nav"
          :key="item.to"
          :to="item.to"
          class="nav-link"
          :class="{ active: isActive(item.to) }"
        >
          {{ item.label }}
        </RouterLink>
      </nav>
      <div class="version">v{{ appStore.info?.version ?? '' }}</div>
    </aside>
    <main class="content">
      <RouterView />
    </main>
  </div>
</template>

<style scoped>
.layout {
  display: grid;
  grid-template-columns: 220px 1fr;
  height: 100vh;
}
.sidebar {
  display: flex;
  flex-direction: column;
  padding: 16px 8px;
  background: var(--sidebar-bg);
  border-right: 1px solid var(--line);
}
.brand {
  padding: 4px 12px 24px;
  font-size: 15px;
  line-height: 20px;
  font-weight: 600;
}
nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
}
.nav-link {
  display: flex;
  align-items: center;
  height: 36px;
  padding: 0 12px;
  border-radius: var(--r-md);
  color: var(--fg-2);
  text-decoration: none;
  transition:
    background-color 0.15s var(--ease),
    color 0.15s var(--ease);
}
.nav-link:hover {
  background: rgba(23, 23, 23, 0.04);
  color: var(--fg);
}
.nav-link.active {
  background: var(--surface);
  color: var(--fg);
  font-weight: 500;
  box-shadow:
    0 0 0 1px var(--line),
    0 1px 2px rgba(0, 0, 0, 0.04);
}
.version {
  padding: 0 12px;
  color: var(--muted);
  font-family: var(--mono);
  font-size: 12px;
}
.content {
  overflow: auto;
  padding: 24px 32px 48px;
}
</style>
