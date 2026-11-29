import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import { initCurrentUserSync } from './authStore.js'
import { initForumListeners } from './forumStore.js'

initCurrentUserSync()
initForumListeners()

createApp(App).mount('#app')