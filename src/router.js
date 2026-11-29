import { createRouter, createWebHistory } from 'vue-router'
import HomePage from './pages/HomePage.vue'
import ForumPage from './pages/ForumPage.vue'

const routes = [
  {
    path: '/',
    name: 'home',
    component: HomePage,
    meta: { title: 'Chess.ua — Українська шахова платформа' }
  },
  {
    path: '/forum',
    name: 'forum',
    component: ForumPage,
    meta: { title: 'Форум шахістів — Chess.ua' }
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior() {
    return { top: 0 }
  }
})

router.afterEach((to) => {
  if (to.meta?.title) {
    document.title = to.meta.title
  }
})

export default router