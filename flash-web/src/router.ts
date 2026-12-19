import { createRouter, createWebHistory } from 'vue-router'
import StartupCheckView from './views/StartupCheckView.vue'

export default createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'startup-check',
      component: StartupCheckView,
    },
  ],
})
