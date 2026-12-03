<script setup lang="ts">
import { onMounted } from 'vue'
import { useAppStore } from './stores/app'

const appStore = useAppStore()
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
        <RouterLink v-for="item in nav" :key="item.to" :to="item.to" class="nav-link">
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
  grid-template-columns: 200px 1fr;
  height: 100vh;
}
.sidebar {
  display: flex;
  flex-direction: column;
  background: var(--sidebar-bg);
  color: var(--sidebar-fg);
  padding: 16px 0;
}
.brand {
  font-weight: 700;
  font-size: 15px;
  padding: 0 20px 16px;
}
nav {
  display: flex;
  flex-direction: column;
  flex: 1;
}
.nav-link {
  padding: 10px 20px;
  color: inherit;
  text-decoration: none;
  border-left: 3px solid transparent;
}
.nav-link:hover {
  background: rgb(255 255 255 / 6%);
}
.nav-link.router-link-active {
  border-left-color: var(--accent);
  background: rgb(255 255 255 / 10%);
  font-weight: 600;
}
.version {
  padding: 0 20px;
  font-size: 12px;
  opacity: 0.6;
}
.content {
  overflow: auto;
  padding: 24px 28px;
}
</style>
