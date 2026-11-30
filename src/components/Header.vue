<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { currentUser, logoutUser } from '../utils/storage.js'
import { canAccessModeration } from '../rolesConfig.js'
import { forumTopics, forumReplies, profilePosts } from '../forumStore.js'
import AuthModal from './AuthModal.vue'
import InboxAndAlerts from './InboxAndAlerts.vue'
import ModerationModal from './ModerationModal.vue'

defineProps({
  activePage: {
    type: String,
    default: 'home'
  }
})

const emit = defineEmits([
  'open-home',
  'open-forum',
  'open-profile',
  'start-game',
  'open-online',
  'open-bots',
  'open-puzzles'
])

const hoveredMenu = ref(null)
const showAuthModal = ref(false)
const showModerationModal = ref(false)
const authInitialTab = ref('login')
const mobileSidebarOpen = ref(false)
const searchQuery = ref('')

const isAdminOrHigher = computed(() => canAccessModeration(currentUser.value))

const sidebarAvatar = computed(() => {
  if (!currentUser.value) return ''
  if (currentUser.value.avatarUrl) return currentUser.value.avatarUrl

  const nickLower = currentUser.value.nickname?.toLowerCase()
  const postWithAva =
    profilePosts.value.find((p) => p.author?.toLowerCase() === nickLower && p.authorAvatar) ||
    forumTopics.value.find((t) => t.author?.toLowerCase() === nickLower && t.authorAvatar) ||
    forumReplies.value.find((r) => r.author?.toLowerCase() === nickLower && r.authorAvatar)

  return postWithAva?.authorAvatar || ''
})

const menuItems = [
  {
    id: 'play',
    label: 'Грати',
    icon: '♟️',
    action: () => emit('open-online'),
    subItems: [
      { label: 'Грати Онлайн', icon: '⚡', action: () => emit('open-online') },
      { label: 'Грати з ботами', icon: '🤖', action: () => emit('open-bots') },
      { label: 'Зіграти з тренером', icon: '🎓', action: () => emit('open-bots') },
      { divider: true },
      { label: 'Статистика', icon: '📊', action: () => emit('open-forum') },
      { label: 'Турніри', icon: '🏆', action: () => emit('open-forum') },
      { label: 'Історія партій', icon: '📜', action: () => emit('open-online') }
    ]
  },
  {
    id: 'puzzles',
    label: 'Головоломки',
    icon: '🧩',
    action: () => emit('open-puzzles'),
    subItems: [
      { label: 'Головоломки', icon: '🧩', action: () => emit('open-puzzles') },
      { label: 'Щоденна головоломка', icon: '📅', action: () => emit('open-puzzles') },
      { label: 'Головоломкоманія', icon: '🔥', action: () => emit('open-puzzles') }
    ]
  },
  {
    id: 'learn',
    label: 'Вчитися',
    icon: '📘',
    action: () => emit('open-online'),
    subItems: [
      { label: 'Уроки', icon: '📖', action: () => emit('open-online') },
      { label: 'Дебюти', icon: '♔', action: () => emit('open-forum') },
      { label: 'Ендшпілі', icon: '♖', action: () => emit('open-forum') }
    ]
  },
  {
    id: 'community',
    label: 'Спільнота',
    icon: '💬',
    isForumTrigger: true,
    action: () => emit('open-forum'),
    subItems: [
      { label: 'Форуми шахістів', icon: '💬', action: () => emit('open-forum') },
      { label: 'Таблиці лідерів', icon: '🏅', action: () => emit('open-forum') },
      { label: 'Новини та статті', icon: '📰', action: () => emit('open-forum') }
    ]
  },
  {
    id: 'train',
    label: 'Тренуватися',
    icon: '🎯',
    action: () => emit('open-bots'),
    subItems: [
      { label: 'Аналіз партій', icon: '🔍', action: () => emit('open-bots') },
      { label: 'Курси', icon: '📚', action: () => emit('open-forum') }
    ]
  },
  {
    id: 'watch',
    label: 'Спостерігати',
    icon: '👁️',
    action: () => emit('open-forum'),
    subItems: [
      { label: 'Події та турніри', icon: '🏟️', action: () => emit('open-forum') },
      { label: 'Стрімери', icon: '📡', action: () => emit('open-forum') }
    ]
  },
  {
    id: 'other',
    label: 'Інші',
    icon: '•••',
    action: () => emit('open-forum'),
    subItems: [
      { label: 'Правила платформи', icon: '⚖️', action: () => emit('open-forum') },
      { label: 'База даних партій', icon: '🗄️', action: () => emit('open-forum') }
    ]
  }
]

const activeFlyoutItem = computed(() =>
  menuItems.find((item) => item.id === hoveredMenu.value) || null
)

const openAuth = (tab = 'login') => {
  authInitialTab.value = tab
  mobileSidebarOpen.value = false
  hoveredMenu.value = null
  showAuthModal.value = true
}

const handleItemClick = (fn) => {
  hoveredMenu.value = null
  mobileSidebarOpen.value = false
  if (fn) fn()
}

const handleLogout = () => {
  logoutUser()
  mobileSidebarOpen.value = false
}

const handleGlobalAuthEvent = (e) => {
  openAuth(e?.detail?.tab || 'login')
}

onMounted(() => {
  window.addEventListener('open-chess-auth', handleGlobalAuthEvent)
})

onUnmounted(() => {
  window.removeEventListener('open-chess-auth', handleGlobalAuthEvent)
})
</script>

<template>
  <!-- Мобільна верхня панель -->
  <div class="mobile-topbar">
    <button type="button" class="mobile-burger" @click="mobileSidebarOpen = !mobileSidebarOpen">☰</button>
    <a href="/" class="mobile-logo" @click.prevent="handleItemClick(() => emit('open-home'))">
      <span class="pawn-badge">♞</span> Chess<span class="green">.ua</span>
    </a>
    <div class="mobile-top-actions">
      <InboxAndAlerts v-if="currentUser" />
      <button
        v-else
        type="button"
        class="mobile-login-btn"
        @click="openAuth('login')"
      >
        Увійти
      </button>
    </div>
  </div>

  <!-- Лівий сайдбар у стилі Chess.com -->
  <aside
    class="chess-sidebar"
    :class="{ 'mobile-open': mobileSidebarOpen }"
    @mouseleave="hoveredMenu = null"
  >
    <div class="sidebar-top">
      <a href="/" class="sidebar-logo" @click.prevent="handleItemClick(() => emit('open-home'))">
        <span class="pawn-badge">♞</span>
        <span class="logo-title">Chess<span class="green">.ua</span></span>
      </a>

      <nav class="sidebar-nav">
        <div
          v-for="item in menuItems"
          :key="item.id"
          class="nav-item-wrap"
          @mouseenter="hoveredMenu = item.id"
        >
          <button
            type="button"
            class="sidebar-link"
            :class="{
              active:
                (item.isForumTrigger && activePage === 'forum') ||
                (item.id === 'play' && (activePage === 'bots' || activePage === 'online')) ||
                hoveredMenu === item.id
            }"
            @click="handleItemClick(item.action)"
          >
            <span class="link-icon">{{ item.icon }}</span>
            <span class="link-text">{{ item.label }}</span>
          </button>
        </div>

        <!-- Прямий перехід на Форум у 1 клік -->
        <button
          type="button"
          class="sidebar-link forum-direct-btn"
          :class="{ active: activePage === 'forum' }"
          @mouseenter="hoveredMenu = null"
          @click="handleItemClick(() => emit('open-forum'))"
        >
          <span class="link-icon">🏛️</span>
          <span class="link-text">Форум</span>
        </button>

        <!-- Кнопка «Модерація» для Адміністратора і вище -->
        <button
          v-if="isAdminOrHigher"
          type="button"
          class="sidebar-link moderation-direct-btn"
          @mouseenter="hoveredMenu = null"
          @click="handleItemClick(() => (showModerationModal = true))"
        >
          <span class="link-icon">🛡️</span>
          <span class="link-text">Модерація</span>
        </button>
      </nav>
    </div>

    <!-- Висувна панель на всю висоту справа від сайдбару (як на Chess.com) -->
    <div v-if="activeFlyoutItem" class="flyout-panel">
      <div class="flyout-header-title">
        <span>{{ activeFlyoutItem.icon }}</span>
        <span>{{ activeFlyoutItem.label }}</span>
      </div>

      <template v-for="(sub, idx) in activeFlyoutItem.subItems" :key="idx">
        <div v-if="sub.divider" class="flyout-divider"></div>
        <button
          v-else
          type="button"
          class="flyout-link"
          @click="handleItemClick(sub.action)"
        >
          <span class="flyout-icon">{{ sub.icon }}</span>
          <span>{{ sub.label }}</span>
        </button>
      </template>
    </div>

    <!-- Нижній блок сайдбару -->
    <div class="sidebar-bottom" @mouseenter="hoveredMenu = null">
      <div class="sidebar-search">
        <span class="search-ico">🔍</span>
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Шукати"
          @keydown.enter="handleItemClick(() => emit('open-forum'))"
        />
      </div>

      <template v-if="currentUser">
        <div
          class="sidebar-user-row"
          :class="{ 'active-user-row': activePage === 'profile' }"
          title="Відкрити мій профіль"
          @click="handleItemClick(() => emit('open-profile', currentUser.nickname))"
        >
          <div class="mini-avatar">
            <img v-if="sidebarAvatar" :src="sidebarAvatar" alt="Avatar" />
            <span v-else>{{ currentUser.nickname?.charAt(0).toUpperCase() }}</span>
          </div>
          <div class="mini-user-details">
            <span class="mini-nick">{{ currentUser.nickname }}</span>
            <span class="mini-elo">♔ {{ currentUser.elo ?? 1200 }}</span>
          </div>
        </div>

        <div class="bottom-mini-icons">
          <InboxAndAlerts />

          <button
            type="button"
            class="mini-icon-btn"
            :class="{ 'active-mini': activePage === 'forum' }"
            title="Форум спільноти"
            @click="handleItemClick(() => emit('open-forum'))"
          >
            💬
          </button>

          <button
            type="button"
            class="mini-icon-btn danger"
            title="Вийти з акаунту"
            @click="handleLogout"
          >
            🚪
          </button>
        </div>
      </template>

      <template v-else>
        <div class="sidebar-auth-btns">
          <button type="button" class="btn-green-full" @click="openAuth('register')">
            Реєстрація
          </button>
          <button type="button" class="btn-dark-full" @click="openAuth('login')">
            Увійти
          </button>
        </div>

        <div class="bottom-mini-icons">
          <button
            type="button"
            class="mini-icon-btn"
            title="Особисті листування (потрібен вхід)"
            @click="openAuth('login')"
          >
            ✉️
          </button>
          <button
            type="button"
            class="mini-icon-btn"
            title="Сповіщення"
            @click="openAuth('login')"
          >
            🔔
          </button>
          <button
            type="button"
            class="mini-icon-btn"
            title="Форум спільноти"
            @click="handleItemClick(() => emit('open-forum'))"
          >
            💬
          </button>
        </div>
      </template>
    </div>
  </aside>

  <div
    v-if="mobileSidebarOpen"
    class="sidebar-backdrop"
    @click="mobileSidebarOpen = false"
  ></div>

  <!-- Модальне вікно входу / реєстрації -->
  <Teleport to="body">
    <AuthModal
      v-if="showAuthModal"
      :is-open="showAuthModal"
      :initial-tab="authInitialTab"
      @close="showAuthModal = false"
    />
    <ModerationModal
      v-if="showModerationModal"
      :is-open="showModerationModal"
      @close="showModerationModal = false"
    />
  </Teleport>
</template>

<style scoped>
.chess-sidebar {
  position: fixed;
  top: 0;
  left: 0;
  bottom: 0;
  width: 175px;
  background-color: #211f1c;
  border-right: 1px solid #2e2c29;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  z-index: 120;
  padding: 10px 0 8px;
  user-select: none;
}

.sidebar-logo {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px 12px;
  font-size: 20px;
  font-weight: 900;
  color: #ffffff;
  text-decoration: none;
}

.pawn-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 6px;
  background: #81b64c;
  color: #1a1917;
  font-size: 17px;
}

.green {
  color: #81b64c;
}

.sidebar-nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nav-item-wrap {
  position: relative;
}

.sidebar-link {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 14px;
  background: transparent;
  border: none;
  color: #dad8d6;
  font-size: 14px;
  font-weight: 700;
  text-align: left;
  cursor: pointer;
  transition: background 0.14s, color 0.14s;
}

.sidebar-link:hover,
.sidebar-link.active {
  background-color: #1a1917;
  color: #ffffff;
}

.forum-direct-btn.active {
  border-left: 3px solid #81b64c;
  color: #81b64c;
}

.moderation-direct-btn {
  color: #fbbf24;
}

.moderation-direct-btn:hover {
  background-color: rgba(245, 158, 11, 0.14);
  color: #fde68a;
}

.link-icon {
  width: 20px;
  text-align: center;
  font-size: 16px;
}

/* Виїзне меню справа на всю висоту екрана (як на Chess.com) */
.flyout-panel {
  position: fixed;
  top: 0;
  bottom: 0;
  left: 175px;
  width: 240px;
  background-color: #1a1917;
  border-right: 1px solid #312e2b;
  padding: 16px 0;
  box-shadow: 12px 0 30px rgba(0, 0, 0, 0.6);
  z-index: 150;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.flyout-header-title {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 18px 14px;
  margin-bottom: 4px;
  border-bottom: 1px solid #2a2825;
  font-size: 15px;
  font-weight: 900;
  color: #ffffff;
}

.flyout-link {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 18px;
  background: transparent;
  border: none;
  color: #dad8d6;
  font-size: 14px;
  font-weight: 700;
  text-align: left;
  cursor: pointer;
  transition: background 0.12s, color 0.12s;
}

.flyout-link:hover {
  background-color: #262421;
  color: #ffffff;
}

.flyout-icon {
  width: 20px;
  text-align: center;
  font-size: 16px;
}

.flyout-divider {
  height: 1px;
  background-color: #2e2c29;
  margin: 8px 16px;
}

.sidebar-bottom {
  padding: 8px 10px 2px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sidebar-search {
  display: flex;
  align-items: center;
  gap: 6px;
  background: #2b2926;
  border: 1px solid #383531;
  border-radius: 6px;
  padding: 5px 8px;
}

.search-ico {
  font-size: 12px;
  opacity: 0.7;
}

.sidebar-search input {
  width: 100%;
  background: transparent;
  border: none;
  outline: none;
  color: #ffffff;
  font-size: 12.5px;
}

.sidebar-user-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 6px;
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.15s;
}

.sidebar-user-row:hover,
.sidebar-user-row.active-user-row {
  background: #2c2926;
}

.mini-avatar {
  width: 26px;
  height: 26px;
  border-radius: 5px;
  background: #81b64c;
  color: #1a1917;
  font-weight: 900;
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
}

.mini-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.mini-user-details {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.mini-nick {
  font-size: 12.5px;
  font-weight: 700;
  color: #ffffff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mini-elo {
  font-size: 11px;
  font-weight: 700;
  color: #81b64c;
}

.sidebar-auth-btns {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.btn-green-full {
  background: #81b64c;
  color: #ffffff;
  border: none;
  border-radius: 6px;
  padding: 7px;
  font-size: 12.5px;
  font-weight: 800;
  cursor: pointer;
}

.btn-green-full:hover {
  background: #95bb4a;
}

.btn-dark-full {
  background: #312e2b;
  color: #e5e7eb;
  border: 1px solid #45423e;
  border-radius: 6px;
  padding: 6px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.btn-dark-full:hover {
  background: #3d3935;
  color: #ffffff;
}

.bottom-mini-icons {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 5px;
  border-top: 1px solid #2e2c29;
  gap: 2px;
}

.mini-icon-btn {
  width: 32px;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  border-radius: 6px;
  color: #989795;
  font-size: 15px;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.mini-icon-btn:hover,
.mini-icon-btn.active-mini {
  background: #312e2b;
  color: #ffffff;
}

.mini-icon-btn.danger:hover {
  background: rgba(239, 68, 68, 0.2);
  color: #f87171;
}

.mobile-topbar {
  display: none;
}

@media (max-width: 900px) {
  .mobile-topbar {
    position: sticky;
    top: 0;
    z-index: 110;
    height: 54px;
    background: #211f1c;
    border-bottom: 1px solid #312e2b;
    padding: 0 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .mobile-burger {
    background: #312e2b;
    border: none;
    color: #fff;
    font-size: 18px;
    width: 36px;
    height: 36px;
    border-radius: 6px;
  }

  .mobile-logo {
    font-weight: 900;
    font-size: 19px;
    color: #fff;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .mobile-top-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .mobile-login-btn {
    background: #81b64c;
    color: #fff;
    border: none;
    padding: 6px 12px;
    border-radius: 6px;
    font-weight: 700;
    font-size: 13px;
  }

  .chess-sidebar {
    transform: translateX(-100%);
    transition: transform 0.22s ease;
    width: 220px;
  }

  .chess-sidebar.mobile-open {
    transform: translateX(0);
  }

  .flyout-panel {
    display: none;
  }

  .sidebar-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.55);
    z-index: 115;
  }
}
</style>