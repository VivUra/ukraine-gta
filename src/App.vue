<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { collection, query, where, onSnapshot } from 'firebase/firestore'
import { db } from './firebase.js'
import { currentUser } from './utils/storage.js'

import Header from './components/Header.vue'
import HeroSection from './components/HeroSection.vue'
import PlayOnlineArena from './components/PlayOnlineArena.vue'
import PlayBotsArena from './components/PlayBotsArena.vue'
import PuzzlesArena from './components/PuzzlesArena.vue'
import LearnView from './components/LearnView.vue'
import ServerList from './components/ServerList.vue'
import HowLoad from './components/HowLoad.vue'
import SystemRequirements from './components/SystemRequirements.vue'
import NewsSection from './components/NewsSection.vue'
import Footer from './components/Footer.vue'
import Forum from './components/Forum.vue'
import ChatView from './components/ChatView.vue'
import ClubsView from './components/ClubsView.vue'
import StaffView from './components/StaffView.vue'
import NewsView from './components/NewsView.vue'
import PlatformRulesView from './components/PlatformRulesView.vue'
import FideProfileView from './components/FideProfileView.vue'
import DonateView from './components/DonateView.vue'
import AnalysisBoardView from './components/AnalysisBoardView.vue'
import UserProfileView from './components/UserProfileView.vue'
import StatsView from './components/StatsView.vue'
import TournamentsView from './components/TournamentsView.vue'
import GameHistoryView from './components/GameHistoryView.vue'

const resolveRouteFromUrl = () => {
  const path = window.location.pathname
  const params = new URLSearchParams(window.location.search)
  if (path.startsWith('/play/online')) {
    return { page: 'online', nick: '', gameId: params.get('gameId') || '' }
  }
  if (path.startsWith('/play/bots')) return { page: 'bots', nick: '', gameId: '' }
  if (path.startsWith('/puzzles')) {
    return { page: 'puzzles', nick: '', gameId: params.get('mode') || 'rated' }
  }
  if (path.startsWith('/learn')) {
    return { page: 'learn', nick: '', gameId: params.get('tab') || 'lessons' }
  }
  if (path.startsWith('/forum')) return { page: 'forum', nick: '', gameId: '' }
  if (path.startsWith('/chat')) return { page: 'chat', nick: '', gameId: '' }
  if (path.startsWith('/clubs')) return { page: 'clubs', nick: '', gameId: '' }
  if (path.startsWith('/staff')) return { page: 'staff', nick: '', gameId: '' }
  if (path.startsWith('/news')) return { page: 'news', nick: '', gameId: '' }
  if (path.startsWith('/rules')) return { page: 'rules', nick: '', gameId: '' }
  if (path.startsWith('/fide')) return { page: 'fide', nick: '', gameId: '' }
  if (path.startsWith('/donate')) return { page: 'donate', nick: '', gameId: '' }
  if (path.startsWith('/analysis')) return { page: 'analysis', nick: '', gameId: '' }
  if (path.startsWith('/stats')) return { page: 'stats', nick: '', gameId: '' }
  if (path.startsWith('/tournaments')) return { page: 'tournaments', nick: '', gameId: '' }
  if (path.startsWith('/history')) return { page: 'history', nick: '', gameId: '' }
  if (path.startsWith('/member/')) {
    return {
      page: 'profile',
      nick: decodeURIComponent(path.replace('/member/', '')),
      gameId: ''
    }
  }
  return { page: 'home', nick: '', gameId: '' }
}

const initial = resolveRouteFromUrl()
const currentPage = ref(initial.page)
const profileNickname = ref(initial.nick)
const activeOnlineGameId = ref(initial.gameId)
const selectedMode = ref(null)

const navigateTo = (page, param = '') => {
  currentPage.value = page

  if (page === 'profile') {
    const targetNick = param || currentUser.value?.nickname || ''
    profileNickname.value = targetNick
    activeOnlineGameId.value = ''
    const targetPath = `/member/${encodeURIComponent(targetNick)}`
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath)
    }
  } else if (page === 'online') {
    const gId = param || ''
    activeOnlineGameId.value = gId
    const targetUrl = gId ? `/play/online?gameId=${encodeURIComponent(gId)}` : '/play/online'
    if (window.location.pathname + window.location.search !== targetUrl) {
      window.history.pushState({}, '', targetUrl)
    }
  } else if (page === 'puzzles') {
    const mode = param || 'rated'
    activeOnlineGameId.value = mode
    const targetUrl = mode === 'daily' ? '/puzzles?mode=daily' : '/puzzles'
    if (window.location.pathname + window.location.search !== targetUrl) {
      window.history.pushState({}, '', targetUrl)
    }
  } else if (page === 'learn') {
    const tab = param || 'lessons'
    activeOnlineGameId.value = tab
    const targetUrl = `/learn?tab=${encodeURIComponent(tab)}`
    if (window.location.pathname + window.location.search !== targetUrl) {
      window.history.pushState({}, '', targetUrl)
    }
  } else {
    activeOnlineGameId.value = ''
    const targetPath =
      page === 'forum'
        ? '/forum'
        : page === 'chat'
          ? '/chat'
          : page === 'clubs'
            ? '/clubs'
            : page === 'staff'
              ? '/staff'
              : page === 'news'
                ? '/news'
                : page === 'rules'
                  ? '/rules'
                  : page === 'fide'
                    ? '/fide'
                    : page === 'donate'
                      ? '/donate'
                      : page === 'analysis'
                        ? '/analysis'
                        : page === 'stats'
                          ? '/stats'
                          : page === 'tournaments'
                            ? '/tournaments'
                            : page === 'history'
                              ? '/history'
                              : page === 'bots'
                                ? '/play/bots'
                                : '/'
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath)
    }
  }
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const handleSelectMode = (room) => {
  selectedMode.value = room
  navigateTo('online')
}

const syncRouteWithHistory = () => {
  const state = resolveRouteFromUrl()
  currentPage.value = state.page
  profileNickname.value = state.nick
  activeOnlineGameId.value = state.gameId
}

// Глобальний слухач активних онлайн-партій (миттєво відкриває турнірні та свіжі матчі)
let unsubGlobalActiveGames = null
const redirectedGameIds = new Set()

const setupGlobalMatchWatcher = () => {
  if (unsubGlobalActiveGames) {
    unsubGlobalActiveGames()
    unsubGlobalActiveGames = null
  }
  const myNickLower = currentUser.value?.nickname?.trim().toLowerCase()
  if (!myNickLower) return

  const qActive = query(
    collection(db, 'chess_online_games'),
    where('status', '==', 'active')
  )

  unsubGlobalActiveGames = onSnapshot(qActive, (snap) => {
    snap.docs.forEach((docSnap) => {
      const g = docSnap.data()
      const wNick = g.white?.nick?.trim().toLowerCase()
      const bNick = g.black?.nick?.trim().toLowerCase()

      if (wNick !== myNickLower && bNick !== myNickLower) return

      const isTournamentGame = Boolean(g.tournamentId)
      const createdMs = g.createdAtMs || (g.createdAt?.toMillis ? g.createdAt.toMillis() : Date.now())
      const isFreshGame = Date.now() - createdMs < 120000

      if ((isTournamentGame || isFreshGame) && !redirectedGameIds.has(docSnap.id)) {
        redirectedGameIds.add(docSnap.id)
        if (activeOnlineGameId.value !== docSnap.id || currentPage.value !== 'online') {
          navigateTo('online', docSnap.id)
        }
      }
    })
  })
}

watch(
  () => currentUser.value?.nickname,
  () => {
    setupGlobalMatchWatcher()
  },
  { immediate: true }
)

onMounted(() => {
  window.addEventListener('popstate', syncRouteWithHistory)
})

onUnmounted(() => {
  window.removeEventListener('popstate', syncRouteWithHistory)
  if (unsubGlobalActiveGames) unsubGlobalActiveGames()
})
</script>

<template>
  <div class="chess-com-layout">
    <Header
      :active-page="currentPage"
      @open-home="navigateTo('home')"
      @open-forum="navigateTo('forum')"
      @open-chat="navigateTo('chat')"
      @open-clubs="navigateTo('clubs')"
      @open-staff="navigateTo('staff')"
      @open-news="navigateTo('news')"
      @open-rules="navigateTo('rules')"
      @open-fide="navigateTo('fide')"
      @open-donate="navigateTo('donate')"
      @open-analysis="navigateTo('analysis')"
      @open-stats="navigateTo('stats')"
      @open-tournaments="navigateTo('tournaments')"
      @open-history="navigateTo('history')"
      @open-profile="(nick) => navigateTo('profile', nick)"
      @start-game="navigateTo('online')"
      @open-online="navigateTo('online')"
      @open-bots="navigateTo('bots')"
      @open-puzzles="(mode) => navigateTo('puzzles', mode || 'rated')"
      @open-learn="(tab) => navigateTo('learn', tab || 'lessons')"
    />

    <div class="chess-content-area">
      <!-- Окрема сторінка «Грати онлайн» (/play/online) -->
      <main v-if="currentPage === 'online'" class="app-main">
        <PlayOnlineArena
          :initial-game-id="activeOnlineGameId"
          @game-joined="(gId) => navigateTo('online', gId)"
          @game-left="navigateTo('online', '')"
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

      <!-- Окрема сторінка «Шахові головоломки» (/puzzles) -->
      <main v-else-if="currentPage === 'puzzles'" class="app-main">
        <PuzzlesArena
          :initial-mode="activeOnlineGameId || 'rated'"
          @open-home="navigateTo('home')"
        />
      </main>

      <!-- Навчання: Уроки, Дебюти, Ендшпілі (/learn) -->
      <main v-else-if="currentPage === 'learn'" class="app-main">
        <LearnView
          :initial-tab="activeOnlineGameId || 'lessons'"
          @open-puzzles="(mode) => navigateTo('puzzles', mode || 'rated')"
          @open-analysis="navigateTo('analysis')"
          @open-online="navigateTo('online')"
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
          @open-puzzles="navigateTo('puzzles', 'rated')"
        />
      </main>

      <!-- Форум шахової спільноти -->
      <main v-else-if="currentPage === 'forum'" class="app-main forum-main-wrap">
        <Forum @open-home="navigateTo('home')" />
      </main>

      <!-- Спілкування (/chat) -->
      <main v-else-if="currentPage === 'chat'" class="app-main">
        <ChatView @open-profile="(nick) => navigateTo('profile', nick)" />
      </main>

      <!-- Шахові клуби (/clubs) -->
      <main v-else-if="currentPage === 'clubs'" class="app-main">
        <ClubsView @open-profile="(nick) => navigateTo('profile', nick)" />
      </main>

      <!-- Керівництво та команда проєкту (/staff) -->
      <main v-else-if="currentPage === 'staff'" class="app-main">
        <StaffView @open-profile="(nick) => navigateTo('profile', nick)" />
      </main>

      <!-- Новини та статті (/news) -->
      <main v-else-if="currentPage === 'news'" class="app-main">
        <NewsView @open-profile="(nick) => navigateTo('profile', nick)" />
      </main>

      <!-- Правила платформи (/rules) -->
      <main v-else-if="currentPage === 'rules'" class="app-main">
        <PlatformRulesView />
      </main>

      <!-- Профіль та фото FIDE (/fide) -->
      <main v-else-if="currentPage === 'fide'" class="app-main">
        <FideProfileView @open-donate="navigateTo('donate')" />
      </main>

      <!-- Підтримати проєкт / Monobank Банка (/donate) -->
      <main v-else-if="currentPage === 'donate'" class="app-main">
        <DonateView />
      </main>

      <!-- Аналіз партій (/analysis) -->
      <main v-else-if="currentPage === 'analysis'" class="app-main">
        <AnalysisBoardView />
      </main>

      <!-- Статистика (/stats) -->
      <main v-else-if="currentPage === 'stats'" class="app-main">
        <StatsView />
      </main>

      <!-- Турніри (/tournaments) -->
      <main v-else-if="currentPage === 'tournaments'" class="app-main">
        <TournamentsView
          @open-profile="(nick) => navigateTo('profile', nick)"
          @start-game="(gameId) => navigateTo('online', gameId || '')"
        />
      </main>

      <!-- Історія партій (/history) -->
      <main v-else-if="currentPage === 'history'" class="app-main">
        <GameHistoryView
          @open-profile="(nick) => navigateTo('profile', nick)"
          @start-game="navigateTo('online')"
          @open-bots="navigateTo('bots')"
        />
      </main>

      <Footer
        v-if="currentPage !== 'bots' && currentPage !== 'online' && currentPage !== 'puzzles' && currentPage !== 'history' && currentPage !== 'chat'"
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