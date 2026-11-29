<script setup>
import { ref, nextTick, onMounted, onUnmounted } from 'vue'
import { currentUser } from './utils/storage.js'

import Header from './components/Header.vue'
import HeroSection from './components/HeroSection.vue'
import PlayOnlineArena from './components/PlayOnlineArena.vue'
import PlayBotsArena from './components/PlayBotsArena.vue'
import ServerList from './components/ServerList.vue'
import HowLoad from './components/HowLoad.vue'
import SystemRequirements from './components/SystemRequirements.vue'
import NewsSection from './components/NewsSection.vue'
import Footer from './components/Footer.vue'
import Forum from './components/Forum.vue'
import UserProfileView from './components/UserProfileView.vue'

const resolveRouteFromUrl = () => {
  const path = window.location.pathname
  if (path.startsWith('/play/online')) return { page: 'online', nick: '' }
  if (path.startsWith('/play/bots')) return { page: 'bots', nick: '' }
  if (path.startsWith('/forum')) return { page: 'forum', nick: '' }
  if (path.startsWith('/member/')) {
    return { page: 'profile', nick: decodeURIComponent(path.replace('/member/', '')) }
  }
  return { page: 'home', nick: '' }
}

const initial = resolveRouteFromUrl()
const currentPage = ref(initial.page)
const profileNickname = ref(initial.nick)
const selectedMode = ref(null)

const navigateTo = (page, nick = '') => {
  currentPage.value = page
  if (page === 'profile') {
    const targetNick = nick || currentUser.value?.nickname || ''
    profileNickname.value = targetNick
    const targetPath = `/member/${encodeURIComponent(targetNick)}`
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath)
    }
  } else {
    const targetPath =
      page === 'forum'
        ? '/forum'
        : page === 'online'
          ? '/play/online'
          : page === 'bots'
            ? '/play/bots'
            : '/'
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath)
    }
  }
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const scrollToSection = async (elementId) => {
  if (currentPage.value !== 'home') {
    navigateTo('home')
    await nextTick()
  }
  const el = document.getElementById(elementId)
  if (el) {
    el.scrollIntoView({ behavior: 'smooth' })
  }
}

const handleSelectMode = (room) => {
  selectedMode.value = room
  navigateTo('online')
}

const syncRouteWithHistory = () => {
  const state = resolveRouteFromUrl()
  currentPage.value = state.page
  profileNickname.value = state.nick
}

onMounted(() => {
  window.addEventListener('popstate', syncRouteWithHistory)
})

onUnmounted(() => {
  window.removeEventListener('popstate', syncRouteWithHistory)
})
</script>

<template>
  <div class="chess-com-layout">
    <Header
      :active-page="currentPage"
      @open-home="navigateTo('home')"
      @open-forum="navigateTo('forum')"
      @open-profile="(nick) => navigateTo('profile', nick)"
      @start-game="navigateTo('online')"
      @open-online="navigateTo('online')"
      @open-bots="navigateTo('bots')"
      @open-puzzles="scrollToSection('game-rooms')"
    />

    <div class="chess-content-area">
      <!-- Окрема сторінка «Грати онлайн» (/play/online) -->
      <main v-if="currentPage === 'online'" class="app-main">
        <PlayOnlineArena
          @open-bots="navigateTo('bots')"
          @open-forum="navigateTo('forum')"
          @open-profile="(nick) => navigateTo('profile', nick)"
        />
      </main>

      <!-- Окрема сторінка «Грати з ботами» (/play/bots) -->
      <main v-else-if="currentPage === 'bots'" class="app-main bots-clean-page">
        <PlayBotsArena
          @open-forum="navigateTo('forum')"
          @open-profile="(nick) => navigateTo('profile', nick)"
        />
      </main>

      <!-- Головна сторінка -->
      <main v-else-if="currentPage === 'home'" class="app-main">
        <div id="chess-arena">
          <HeroSection
            :selected-mode="selectedMode"
            @start-game="navigateTo('online')"
            @open-forum="navigateTo('forum')"
          />
        </div>

        <div id="game-rooms">
          <ServerList @select-mode="handleSelectMode" />
        </div>

        <div id="how-to-play">
          <HowLoad @start-game="navigateTo('online')" />
        </div>

        <div id="rules-and-specs">
          <SystemRequirements />
        </div>

        <div id="chess-news">
          <NewsSection @open-forum="navigateTo('forum')" />
        </div>
      </main>

      <!-- Єдиний профіль гравця (/member/нікнейм) -->
      <main v-else-if="currentPage === 'profile'" class="app-main">
        <UserProfileView
          :nickname="profileNickname"
          :show-back-to-forum="false"
          @close="navigateTo('home')"
          @open-profile="(nick) => navigateTo('profile', nick)"
          @open-forum="navigateTo('forum')"
          @start-game="navigateTo('online')"
          @open-puzzles="scrollToSection('game-rooms')"
        />
      </main>

      <!-- Форум шахової спільноти -->
      <main v-else-if="currentPage === 'forum'" class="app-main forum-main-wrap">
        <Forum @open-home="navigateTo('home')" />
      </main>

      <Footer
        v-if="currentPage !== 'bots' && currentPage !== 'online'"
        @open-home="navigateTo('home')"
        @open-forum="navigateTo('forum')"
        @start-game="navigateTo('online')"
      />
    </div>
  </div>
</template>

<style scoped>
.chess-com-layout {
  min-height: 100vh;
  background-color: #262421;
  color: #ffffff;
}

.chess-content-area {
  margin-left: 175px;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.app-main {
  flex: 1;
  width: 100%;
}

.bots-clean-page {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-height: 100vh;
  background-color: #262421;
}

.forum-main-wrap {
  max-width: 1180px;
  margin: 0 auto;
  padding: 24px 20px 48px;
}

@media (max-width: 900px) {
  .chess-content-area {
    margin-left: 0;
  }

  .forum-main-wrap {
    padding: 16px 12px 36px;
  }
}
</style>