<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { currentUser, logoutUser } from '../utils/storage.js'
import {
  ROLES_HIERARCHY,
  normalizeUserRoles,
  getRoleLevel,
  canAccessModeration
} from '../rolesConfig.js'
import {
  forumTopics,
  forumReplies,
  profilePosts,
  sendBroadcastNotification
} from '../forumStore.js'
import AuthModal from './AuthModal.vue'
import InboxAndAlerts from './InboxAndAlerts.vue'
import ModerationModal from './ModerationModal.vue'
import KarbovanetsBadge from './KarbovanetsBadge.vue'
import { logAdminAction } from '../utils/adminLogger.js'

defineProps({
  activePage: {
    type: String,
    default: 'home'
  }
})

const emit = defineEmits([
  'open-home',
  'open-forum',
  'open-clubs',
  'open-rules',
  'open-fide',
  'open-donate',
  'open-analysis',
  'open-stats',
  'open-tournaments',
  'open-history',
  'open-profile',
  'start-game',
  'open-online',
  'open-bots',
  'open-puzzles'
])

const hoveredMenu = ref(null)
const mobileExpandedMenu = ref(null)
const showAuthModal = ref(false)
const showModerationModal = ref(false)
const moderationInitialTab = ref('roles')
const authInitialTab = ref('login')
const mobileSidebarOpen = ref(false)
const searchQuery = ref('')

// Масова розсилка (від Адміністратора і вище)
const showBroadcastModal = ref(false)
const broadcastText = ref('')
const isSendingBroadcast = ref(false)
const broadcastFeedback = ref('')

const canModerate = computed(() => canAccessModeration(currentUser.value))

const isAdminOrHigher = computed(() => {
  if (!currentUser.value) return false
  const adminRole = ROLES_HIERARCHY.find((r) => r.id === 'admin')
  const adminLvl = adminRole ? adminRole.level : 16
  return getRoleLevel(currentUser.value) >= adminLvl
})

const isLeadDeveloper = computed(() => {
  if (!currentUser.value) return false
  const roles = normalizeUserRoles(currentUser.value)
  if (roles.includes('lead_dev')) return true
  const leadDevRole = ROLES_HIERARCHY.find((r) => r.id === 'lead_dev')
  return leadDevRole ? getRoleLevel(currentUser.value) >= leadDevRole.level : false
})

const canViewLogs = computed(() => {
  if (!currentUser.value) return false
  if (isLeadDeveloper.value) return true
  const roles = normalizeUserRoles(currentUser.value)
  if (
    roles.some((r) =>
      ['senior_admin', 'deputy_head_admin', 'zga', 'head_admin', 'owner', 'lead_dev'].includes(
        String(r).toLowerCase()
      )
    )
  ) {
    return true
  }
  const seniorRole = ROLES_HIERARCHY.find((r) => r.id === 'senior_admin')
  const seniorLvl = seniorRole ? seniorRole.level : 17
  return getRoleLevel(currentUser.value) >= seniorLvl
})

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

const openModerationSection = (tab = 'roles') => {
  moderationInitialTab.value = tab
  showModerationModal.value = true
}

const openBroadcastModal = () => {
  broadcastText.value = ''
  broadcastFeedback.value = ''
  showBroadcastModal.value = true
}

const handleSendBroadcast = async () => {
  if (!broadcastText.value.trim() || isSendingBroadcast.value) return
  isSendingBroadcast.value = true
  broadcastFeedback.value = ''
  try {
    const count = await sendBroadcastNotification({
      actorNickname: currentUser.value?.nickname || 'Адміністрація Chess.ua',
      actorAvatar: sidebarAvatar.value,
      text: broadcastText.value
    })
    await logAdminAction({
      actionType: 'broadcast',
      actorNickname: currentUser.value?.nickname || 'Адміністрація Chess.ua',
      target: `Отримувачів: ${count}`,
      details: `Розсилка: ${broadcastText.value.trim().slice(0, 120)}`
    })
    broadcastFeedback.value = `Повідомлення надіслано ${count} зареєстрованим гравцям!`
    broadcastText.value = ''
    setTimeout(() => {
      showBroadcastModal.value = false
      broadcastFeedback.value = ''
    }, 1500)
  } catch (err) {
    broadcastFeedback.value = err?.message || 'Помилка розсилки.'
  } finally {
    isSendingBroadcast.value = false
  }
}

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
      { label: 'Статистика', icon: '📊', action: () => emit('open-stats') },
      { label: 'Турніри', icon: '🏆', action: () => emit('open-tournaments') },
      { label: 'Історія партій', icon: '📜', action: () => emit('open-history') }
    ]
  },
  {
    id: 'puzzles',
    label: 'Головоломки',
    icon: '🧩',
    action: () => emit('open-puzzles', 'rated'),
    subItems: [
      { label: 'Головоломки', icon: '🧩', action: () => emit('open-puzzles', 'rated') },
      { label: 'Щоденна головоломка', icon: '📅', action: () => emit('open-puzzles', 'daily') },
      { label: 'Головоломкоманія', icon: '🔥', action: () => emit('open-puzzles', 'rush') }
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
      { label: 'Клуби', icon: '🛡️', action: () => emit('open-clubs') },
      { label: 'Таблиці лідерів', icon: '🏅', action: () => emit('open-forum') },
      { label: 'Новини та статті', icon: '📰', action: () => emit('open-forum') }
    ]
  },
  {
    id: 'train',
    label: 'Тренуватися',
    icon: '🎯',
    action: () => emit('open-analysis'),
    subItems: [
      { label: 'Аналіз партій', icon: '🔍', action: () => emit('open-analysis') },
      { label: 'Курси', icon: '📚', action: () => emit('open-forum') }
    ]
  },
  {
    id: 'watch',
    label: 'Спостерігати',
    icon: '👁️',
    action: () => emit('open-tournaments'),
    subItems: [
      { label: 'Події та турніри', icon: '🏟️', action: () => emit('open-tournaments') },
      { label: 'Стрімери', icon: '📡', action: () => emit('open-forum') }
    ]
  },
  {
    id: 'other',
    label: 'Інші',
    icon: '•••',
    action: () => emit('open-rules'),
    subItems: [
      { label: 'Правила платформи', icon: '⚖️', action: () => emit('open-rules') },
      { label: 'База даних партій', icon: '🗄️', action: () => emit('open-history') },
      { divider: true },
      { label: 'Профіль та фото FIDE', icon: '🌐', action: () => emit('open-fide') },
      { label: 'Підтримати проєкт', icon: '💚', action: () => emit('open-donate') }
    ]
  }
]

const moderationFlyoutItem = computed(() => {
  const items = [
    { label: 'Видача ролей', icon: '👑', action: () => openModerationSection('roles') },
    { label: 'Видача покарань', icon: '⚖️', action: () => openModerationSection('punishments') }
  ]
  if (canViewLogs.value) {
    items.push({ label: 'Логи', icon: '📋', action: () => openModerationSection('logs') })
  }
  if (isLeadDeveloper.value) {
    items.push({ label: 'Заявки FIDE', icon: '🌐', action: () => openModerationSection('fide') })
    items.push({
      label: 'Карбованці гравців',
      icon: '🪙',
      action: () => openModerationSection('karbovantsi')
    })
  }
  if (isAdminOrHigher.value) {
    items.push({ divider: true })
    items.push({ label: 'Масова розсилка', icon: '📢', action: () => openBroadcastModal() })
  }
  return {
    id: 'moderation',
    label: 'Модерація',
    icon: '🛡️',
    subItems: items
  }
})

const activeFlyoutItem = computed(() => {
  if (hoveredMenu.value === 'moderation' && canModerate.value) {
    return moderationFlyoutItem.value
  }
  return menuItems.find((item) => item.id === hoveredMenu.value) || null
})

const openAuth = (tab = 'login') => {
  authInitialTab.value = tab
  mobileSidebarOpen.value = false
  mobileExpandedMenu.value = null
  hoveredMenu.value = null
  showAuthModal.value = true
}

const handleItemClick = (fn) => {
  hoveredMenu.value = null
  mobileSidebarOpen.value = false
  mobileExpandedMenu.value = null
  if (fn) fn()
}

// На телефоні відкриває/згортає підрозділи розділу; на ПК переходить по розділу
const handleSectionClick = (item) => {
  if (window.innerWidth <= 900 && item.subItems?.length) {
    mobileExpandedMenu.value = mobileExpandedMenu.value === item.id ? null : item.id
    return
  }
  handleItemClick(item.action)
}

const handleLogout = () => {
  logoutUser()
  mobileSidebarOpen.value = false
  mobileExpandedMenu.value = null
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
    <button
      type="button"
      class="mobile-burger"
      @click="
        mobileSidebarOpen = !mobileSidebarOpen;
        if (!mobileSidebarOpen) mobileExpandedMenu = null
      "
    >
      ☰
    </button>
    <a href="/" class="mobile-logo" @click.prevent="handleItemClick(() => emit('open-home'))">
      <span class="pawn-badge">♞</span> Chess<span class="green">.ua</span>
    </a>
    <div class="mobile-top-actions" style="display: flex; align-items: center; gap: 8px;">
      <template v-if="currentUser">
        <KarbovanetsBadge @click="handleItemClick(() => emit('open-donate'))" />
        <InboxAndAlerts />
      </template>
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

      <!-- Рахунок Карбованців угорі сайдбару -->
      <div v-if="currentUser" style="padding: 4px 10px 8px;">
        <KarbovanetsBadge
          style="width: 100%; justify-content: space-between;"
          @click="handleItemClick(() => emit('open-donate'))"
        />
      </div>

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
                (item.isForumTrigger && (activePage === 'forum' || activePage === 'clubs')) ||
                (item.id === 'train' && activePage === 'analysis') ||
                (item.id === 'other' &&
                  (activePage === 'rules' || activePage === 'fide' || activePage === 'donate')) ||
                (item.id === 'puzzles' && activePage === 'puzzles') ||
                (item.id === 'play' &&
                  (activePage === 'bots' ||
                    activePage === 'online' ||
                    activePage === 'stats' ||
                    activePage === 'tournaments' ||
                    activePage === 'history')) ||
                (item.id === 'watch' && activePage === 'tournaments') ||
                hoveredMenu === item.id ||
                mobileExpandedMenu === item.id
            }"
            @click="handleSectionClick(item)"
          >
            <span class="link-icon">{{ item.icon }}</span>
            <span class="link-text">{{ item.label }}</span>
            <span v-if="item.subItems?.length" class="mobile-accordion-arrow">
              {{ mobileExpandedMenu === item.id ? '▲' : '▼' }}
            </span>
          </button>

          <!-- Підрозділи, які відкриваються на телефоні при кліку на розділ -->
          <div v-if="mobileExpandedMenu === item.id" class="mobile-accordion-list">
            <template v-for="(sub, idx) in item.subItems" :key="idx">
              <div v-if="sub.divider" class="mobile-sub-divider"></div>
              <button
                v-else
                type="button"
                class="mobile-sub-link"
                @click="handleItemClick(sub.action)"
              >
                <span class="mobile-sub-icon">{{ sub.icon }}</span>
                <span>{{ sub.label }}</span>
              </button>
            </template>
          </div>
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

        <!-- Кнопка «Модерація» з виїзним підменю вправо / акордеоном на телефоні -->
        <div
          v-if="canModerate"
          class="nav-item-wrap"
          @mouseenter="hoveredMenu = 'moderation'"
        >
          <button
            type="button"
            class="sidebar-link moderation-direct-btn"
            :class="{ active: hoveredMenu === 'moderation' || mobileExpandedMenu === 'moderation' }"
            @click="
              handleSectionClick({
                id: 'moderation',
                subItems: moderationFlyoutItem.subItems,
                action: () => openModerationSection('roles')
              })
            "
          >
            <span class="link-icon">🛡️</span>
            <span class="link-text">Модерація</span>
            <span class="mobile-accordion-arrow">
              {{ mobileExpandedMenu === 'moderation' ? '▲' : '▼' }}
            </span>
          </button>

          <div v-if="mobileExpandedMenu === 'moderation'" class="mobile-accordion-list">
            <template v-for="(sub, idx) in moderationFlyoutItem.subItems" :key="idx">
              <div v-if="sub.divider" class="mobile-sub-divider"></div>
              <button
                v-else
                type="button"
                class="mobile-sub-link"
                @click="handleItemClick(sub.action)"
              >
                <span class="mobile-sub-icon">{{ sub.icon }}</span>
                <span>{{ sub.label }}</span>
              </button>
            </template>
          </div>
        </div>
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
    @click="
      mobileSidebarOpen = false;
      mobileExpandedMenu = null
    "
  ></div>

  <!-- Модальні вікна -->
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
      :initial-tab="moderationInitialTab"
      @close="showModerationModal = false"
    />

    <!-- Модальне вікно «Масова розсилка» -->
    <div
      v-if="showBroadcastModal"
      class="broadcast-overlay"
      @click.self="showBroadcastModal = false"
    >
      <div class="broadcast-card">
        <div class="broadcast-head">
          <h3>📢 Масова розсилка сповіщень</h3>
          <button type="button" class="broadcast-close" @click="showBroadcastModal = false">✕</button>
        </div>

        <p class="broadcast-hint">
          Повідомлення з'явиться у розділі <strong>«Сповіщення» (🔔)</strong> у всіх зареєстрованих користувачів сайту Chess.ua.
        </p>

        <form @submit.prevent="handleSendBroadcast" class="broadcast-form">
          <textarea
            v-model="broadcastText"
            rows="4"
            placeholder="Наприклад: У суботу о 19:00 стартує відкритий турнір з бліцу на Chess.ua!"
            required
          ></textarea>

          <div v-if="broadcastFeedback" class="broadcast-status">
            {{ broadcastFeedback }}
          </div>

          <div class="broadcast-actions">
            <button
              type="button"
              class="btn-dark-full"
              @click="showBroadcastModal = false"
            >
              Скасувати
            </button>
            <button
              type="submit"
              class="btn-green-full"
              :disabled="isSendingBroadcast || !broadcastText.trim()"
            >
              {{ isSendingBroadcast ? 'Надсилання...' : 'Надіслати всім' }}
            </button>
          </div>
        </form>
      </div>
    </div>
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

.mobile-accordion-arrow {
  display: none;
  margin-left: auto;
  font-size: 10px;
  color: #989795;
}

.mobile-accordion-list {
  display: none;
}

.forum-direct-btn.active {
  border-left: 3px solid #81b64c;
  color: #81b64c;
}

.moderation-direct-btn {
  color: #fbbf24;
}

.moderation-direct-btn:hover,
.moderation-direct-btn.active {
  background-color: rgba(245, 158, 11, 0.14);
  color: #fde68a;
}

.link-icon {
  width: 20px;
  text-align: center;
  font-size: 16px;
}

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
  padding: 7px 12px;
  font-size: 12.5px;
  font-weight: 800;
  cursor: pointer;
}

.btn-green-full:hover:not(:disabled) {
  background: #95bb4a;
}

.btn-green-full:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.btn-dark-full {
  background: #312e2b;
  color: #e5e7eb;
  border: 1px solid #45423e;
  border-radius: 6px;
  padding: 6px 12px;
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

.broadcast-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.78);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 3400;
  padding: 16px;
}

.broadcast-card {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 10px;
  width: 100%;
  max-width: 440px;
  padding: 18px 20px;
  color: #ffffff;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.75);
}

.broadcast-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.broadcast-head h3 {
  margin: 0;
  font-size: 17px;
  font-weight: 900;
}

.broadcast-close {
  background: transparent;
  border: none;
  color: #989795;
  font-size: 18px;
  cursor: pointer;
}

.broadcast-hint {
  margin: 0 0 12px;
  font-size: 13px;
  color: #bababa;
  line-height: 1.45;
}

.broadcast-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.broadcast-form textarea {
  width: 100%;
  background: #1a1917;
  border: 1px solid #3c3a37;
  border-radius: 7px;
  padding: 10px 12px;
  color: #ffffff;
  font-size: 13.5px;
  resize: vertical;
  outline: none;
  box-sizing: border-box;
}

.broadcast-form textarea:focus {
  border-color: #81b64c;
}

.broadcast-status {
  background: rgba(129, 182, 76, 0.18);
  border: 1px solid #81b64c;
  color: #d9f99d;
  padding: 8px 12px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 700;
}

.broadcast-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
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
    width: 245px;
    overflow-y: auto;
  }

  .chess-sidebar.mobile-open {
    transform: translateX(0);
  }

  .mobile-accordion-arrow {
    display: inline-block;
  }

  .mobile-accordion-list {
    display: flex;
    flex-direction: column;
    background: #181715;
    padding: 4px 0;
    border-top: 1px solid #2a2825;
    border-bottom: 1px solid #2a2825;
  }

  .mobile-sub-link {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 14px 9px 30px;
    background: transparent;
    border: none;
    color: #cfcdc9;
    font-size: 13.5px;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }

  .mobile-sub-link:active {
    background: #262421;
    color: #ffffff;
  }

  .mobile-sub-icon {
    width: 18px;
    text-align: center;
    font-size: 14px;
  }

  .mobile-sub-divider {
    height: 1px;
    background: #2b2926;
    margin: 4px 16px 4px 30px;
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