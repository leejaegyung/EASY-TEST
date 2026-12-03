import { createRouter, createWebHashHistory } from 'vue-router'

// 배포본은 file://로 열리므로 hash 방식 사용
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/items' },
    {
      path: '/items',
      name: 'items',
      component: () => import('../views/ItemsView.vue'),
      meta: { title: '목록' }
    },
    {
      path: '/run',
      name: 'run',
      component: () => import('../views/RunView.vue'),
      meta: { title: '테스트 실행' }
    },
    {
      path: '/dashboard',
      name: 'dashboard',
      component: () => import('../views/DashboardView.vue'),
      meta: { title: '대시보드' }
    },
    {
      path: '/settings',
      name: 'settings',
      component: () => import('../views/SettingsView.vue'),
      meta: { title: '설정' }
    }
  ]
})
