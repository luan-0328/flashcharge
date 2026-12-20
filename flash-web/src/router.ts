import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from './stores/auth'
import AccessView from './views/AccessView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'login',
      alias: '/login',
      component: AccessView,
      meta: { title: '登录' },
    },
    {
      path: '/register',
      name: 'register',
      component: AccessView,
      props: { registration: true },
      meta: { title: '注册车主账号' },
    },
    {
      path: '/account',
      name: 'account',
      component: () => import('./views/AccountView.vue'),
      meta: { title: '个人中心', requiresAuth: true },
    },
    {
      path: '/health',
      name: 'startup-check',
      component: () => import('./views/StartupCheckView.vue'),
      meta: { title: '启动检查' },
    },
    { path: '/:pathMatch(.*)*', redirect: { name: 'login' } },
  ],
})

router.beforeEach((to) => {
  const { signedIn } = useAuthStore()
  if (to.meta.requiresAuth && !signedIn) return { name: 'login' }
  if ((to.name === 'login' || to.name === 'register') && signedIn) return { name: 'account' }
})

router.afterEach((to) => {
  document.title = `${to.meta.title ?? '闪充到家'} | 闪充到家`
})

export default router
