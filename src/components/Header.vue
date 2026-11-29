<script setup>
import { ref } from 'vue'
import { currentUser, logoutUser } from '../utils/storage.js'
import AuthModal from './AuthModal.vue'

defineProps({
  activePage: {
    type: String,
    default: 'home'
  }
})

const emit = defineEmits(['open-home', 'open-forum', 'start-game', 'open-puzzles'])

const isMobileMenuOpen = ref(false)
const showAuthModal = ref(false)

const handleNavClick = (eventName) => {
  isMobileMenuOpen.value = false
  emit(eventName)
}

const handleLogout = () => {
  logoutUser()
  isMobileMenuOpen.value = false
}
</script>

<template>
  <header class="chess-header">
    <div class="header-container">
      <!-- Логотип Chess.ua -->
      <a href="/" class="brand-logo" @click.prevent="handleNavClick('open-home')">
        <span class="brand-icon">♞</span>
        <span class="brand-text">Chess<span class="brand-accent">.ua</span></span>
      </a>

      <!-- Десктопна навігація -->
      <nav class="desktop-nav">
        <a
          href="/"
          class="nav-link"
          :class="{ active: activePage === 'home' }"
          @click.prevent="handleNavClick('open-home')"
        >
          Головна
        </a>
        <a
          href="#chess-arena"
          class="nav-link"
          @click.prevent="handleNavClick('start-game')"
        >
          Грати онлайн
        </a>
        <a
          href="#game-rooms"
          class="nav-link"
          @click.prevent="handleNavClick('open-puzzles')"
        >
          Режими та задачі
        </a>
        <a
          href="/forum"
          class="nav-link forum-link"
          :class="{ active: activePage === 'forum' }"
          @click.prevent="handleNavClick('open-forum')"
        >
          💬 Форум
        </a>
      </nav>

      <!-- Профіль / Кнопка входу -->
      <div class="header-actions">
        <template v-if="currentUser">
          <div class="user-pill" @click="handleNavClick('open-forum')" title="Перейти до профілю на форумі">
            <div class="user-avatar">
              <img v-if="currentUser.avatarUrl" :src="currentUser.avatarUrl" alt="Avatar" />
              <span v-else>{{ currentUser.nickname?.charAt(0).toUpperCase() }}</span>
            </div>
            <div class="user-meta">
              <span class="user-nick">{{ currentUser.nickname }}</span>
              <span class="user-elo">♔ {{ currentUser.elo ?? 1200 }}</span>
            </div>
          </div>
          <button class="btn-logout" @click="handleLogout" title="Вийти з акаунту">
            Вийти
          </button>
        </template>

        <template v-else>
          <button class="btn-login" @click="showAuthModal = true">
            Увійти / Реєстрація
          </button>
        </template>

        <!-- Кнопка мобільного меню -->
        <button
          class="burger-btn"
          aria-label="Меню"
          @click="isMobileMenuOpen = !isMobileMenuOpen"
        >
          <span></span>
          <span></span>
          <span></span>
        </button>
      </div>
    </div>

    <!-- Мобільна шторка навігації -->
    <div v-if="isMobileMenuOpen" class="mobile-nav">
      <a
        href="/"
        class="mobile-link"
        :class="{ active: activePage === 'home' }"
        @click.prevent="handleNavClick('open-home')"
      >
        Головна
      </a>
      <a
        href="#chess-arena"
        class="mobile-link"
        @click.prevent="handleNavClick('start-game')"
      >
        Грати онлайн
      </a>
      <a
        href="#game-rooms"
        class="mobile-link"
        @click.prevent="handleNavClick('open-puzzles')"
      >
        Режими та задачі
      </a>
      <a
        href="/forum"
        class="mobile-link"
        :class="{ active: activePage === 'forum' }"
        @click.prevent="handleNavClick('open-forum')"
      >
        💬 Форум шахістів
      </a>

      <div class="mobile-auth">
        <button
          v-if="!currentUser"
          class="btn-login full-width"
          @click="showAuthModal = true; isMobileMenuOpen = false"
        >
          Увійти / Реєстрація
        </button>
        <button
          v-else
          class="btn-logout full-width"
          @click="handleLogout"
        >
          Вийти ({{ currentUser.nickname }})
        </button>
      </div>
    </div>

    <!-- Модальне вікно авторизації -->
    <AuthModal v-if="showAuthModal" @close="showAuthModal = false" />
  </header>
</template>

<style scoped>
.chess-header {
  position: sticky;
  top: 0;
  z-index: 100;
  background-color: #262421;
  border-bottom: 1px solid #3c3a37;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
}

.header-container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 20px;
  height: 68px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.brand-logo {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 24px;
  font-weight: 900;
  color: #ffffff;
  letter-spacing: -0.5px;
  text-decoration: none;
}

.brand-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  background: #81b64c;
  color: #1a1917;
  border-radius: 8px;
  font-size: 22px;
}

.brand-accent {
  color: #81b64c;
}

.desktop-nav {
  display: flex;
  align-items: center;
  gap: 8px;
}

.nav-link {
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 14.5px;
  font-weight: 600;
  color: #d1d5db;
  transition: all 0.18s ease;
  cursor: pointer;
}

.nav-link:hover {
  background-color: #312e2b;
  color: #ffffff;
}

.nav-link.active {
  background-color: rgba(129, 182, 76, 0.16);
  color: #81b64c;
  font-weight: 700;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.user-pill {
  display: flex;
  align-items: center;
  gap: 10px;
  background: #1a1917;
  border: 1px solid #3c3a37;
  padding: 5px 12px 5px 6px;
  border-radius: 10px;
  cursor: pointer;
  transition: border-color 0.18s;
}

.user-pill:hover {
  border-color: #81b64c;
}

.user-avatar {
  width: 32px;
  height: 32px;
  border-radius: 7px;
  background: #81b64c;
  color: #1a1917;
  font-weight: 900;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  font-size: 15px;
}

.user-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.user-meta {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}

.user-nick {
  font-size: 13px;
  font-weight: 700;
  color: #ffffff;
}

.user-elo {
  font-size: 11.5px;
  font-weight: 700;
  color: #81b64c;
}

.btn-login {
  background-color: #81b64c;
  color: #ffffff;
  border: none;
  padding: 9px 16px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.18s, transform 0.1s;
}

.btn-login:hover {
  background-color: #95bb4a;
}

.btn-logout {
  background-color: #312e2b;
  color: #e5e7eb;
  border: 1px solid #47433e;
  padding: 8px 13px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.18s;
}

.btn-logout:hover {
  background-color: #991b1b;
  border-color: #ef4444;
  color: #ffffff;
}

.burger-btn {
  display: none;
  flex-direction: column;
  justify-content: center;
  gap: 5px;
  width: 38px;
  height: 38px;
  background: #312e2b;
  border: 1px solid #3c3a37;
  border-radius: 8px;
  padding: 8px;
  cursor: pointer;
}

.burger-btn span {
  display: block;
  width: 100%;
  height: 2px;
  background: #ffffff;
  border-radius: 2px;
}

.mobile-nav {
  display: none;
  flex-direction: column;
  background: #211f1c;
  border-top: 1px solid #3c3a37;
  padding: 14px 20px 18px;
  gap: 8px;
}

.mobile-link {
  padding: 10px 12px;
  border-radius: 8px;
  font-size: 15px;
  font-weight: 600;
  color: #e5e7eb;
}

.mobile-link.active {
  background: rgba(129, 182, 76, 0.18);
  color: #81b64c;
}

.mobile-auth {
  margin-top: 8px;
  padding-top: 10px;
  border-top: 1px solid #312e2b;
}

.full-width {
  width: 100%;
}

@media (max-width: 860px) {
  .desktop-nav {
    display: none;
  }

  .burger-btn {
    display: flex;
  }

  .mobile-nav {
    display: flex;
  }
}

@media (max-width: 480px) {
  .btn-logout:not(.full-width) {
    display: none;
  }
}
</style>