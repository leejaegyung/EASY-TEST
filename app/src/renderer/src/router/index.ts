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
      path: '/items/new',
      name: 'item-new',
      component: () => import('../views/ItemDetailView.vue'),
      meta: { title: '새 항목', section: '/items' }
    },
    {
      path: '/items/:id',
      name: 'item-detail',
      component: () => import('../views/ItemDetailView.vue'),
      props: true,
      meta: { title: '상세', section: '/items' }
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
