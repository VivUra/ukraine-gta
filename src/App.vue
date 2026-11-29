<script setup>
import { ref, nextTick } from 'vue'

import Header from './components/Header.vue'
import HeroSection from './components/HeroSection.vue'
import ServerList from './components/ServerList.vue'
import HowLoad from './components/HowLoad.vue'
import SystemRequirements from './components/SystemRequirements.vue'
import NewsSection from './components/NewsSection.vue'
import Footer from './components/Footer.vue'
import Forum from './components/Forum.vue'

// Активна сторінка ('home' або 'forum')
const currentPage = ref('home')
const selectedMode = ref(null)

const navigateTo = (page) => {
  currentPage.value = page
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const scrollToSection = async (elementId) => {
  if (currentPage.value !== 'home') {
    currentPage.value = 'home'
    await nextTick()
  }
  const el = document.getElementById(elementId)
  if (el) {
    el.scrollIntoView({ behavior: 'smooth' })
  }
}

const handleSelectMode = (room) => {
  selectedMode.value = room
  scrollToSection('chess-arena')
}
</script>

<template>
  <div class="chess-app-shell">
    <!-- Шапка платформи -->
    <Header
      :active-page="currentPage"
      @open-home="navigateTo('home')"
      @open-forum="navigateTo('forum')"
      @start-game="scrollToSection('chess-arena')"
      @open-puzzles="scrollToSection('chess-arena')"
    />

    <!-- Головна сторінка Chess.ua -->
    <main v-if="currentPage === 'home'" class="app-main">
      <div id="chess-arena">
        <HeroSection
          :selected-mode="selectedMode"
          @open-forum="navigateTo('forum')"
        />
      </div>

      <div id="game-rooms">
        <ServerList @select-mode="handleSelectMode" />
      </div>

      <div id="how-to-play">
        <HowLoad @start-game="scrollToSection('chess-arena')" />
      </div>

      <div id="rules-and-specs">
        <SystemRequirements />
      </div>

      <div id="chess-news">
        <NewsSection @open-forum="navigateTo('forum')" />
      </div>
    </main>

    <!-- Форум шахової спільноти -->
    <main v-else-if="currentPage === 'forum'" class="app-main forum-main-wrap">
      <Forum @open-home="navigateTo('home')" />
    </main>

    <!-- Підвал сайту -->
    <Footer
      @open-home="navigateTo('home')"
      @open-forum="navigateTo('forum')"
      @start-game="scrollToSection('chess-arena')"
    />
  </div>
</template>

<style scoped>
.chess-app-shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background-color: #1a1917;
  color: #ffffff;
}

.app-main {
  flex: 1;
  width: 100%;
}

.forum-main-wrap {
  max-width: 1200px;
  margin: 0 auto;
  padding: 24px 20px 48px;
}

@media (max-width: 768px) {
  .forum-main-wrap {
    padding: 16px 12px 36px;
  }
}
</style>