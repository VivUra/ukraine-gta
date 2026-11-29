<template>
  <header class="header">
    <div class="container header__wrapper">
      <div class="header-left">
        <div class="header-logo">
          <a href="#" class="logo-link" @click.prevent="$emit('open-home')">
            <span class="chess-emblem">♞</span>
            <span class="chess-brand">Chess<span class="accent">.ua</span></span>
          </a>
        </div>

        <nav class="header-nav">
          <a href="#" class="nav-link active" @click.prevent="$emit('open-home')">
            <span class="nav-icon">
              <Icon icon="mdi:chess-king" />
            </span>
            <span class="nav-text">Грати</span>
          </a>

          <a href="#" class="nav-link" @click.prevent="$emit('open-puzzles')">
            <span class="nav-icon">
              <Icon icon="mdi:puzzle" />
            </span>
            <span class="nav-text">Задачі</span>
          </a>

          <a href="#" class="nav-link" @click.prevent="$emit('open-leaderboard')">
            <span class="nav-icon">
              <Icon icon="mdi:trophy" />
            </span>
            <span class="nav-text">Рейтинг</span>
          </a>
        </nav>
      </div>

      <div class="header-actions">
        <button
          v-if="currentUser"
          class="btn-profile"
          type="button"
          @click="isAuthModalOpen = true"
        >
          <span class="user-nick">{{ currentUser.nickname }}</span>
          <span class="user-elo">{{ currentUser.elo ?? 1200 }} Elo</span>
        </button>

        <button
          v-else
          class="btn-cabinet"
          type="button"
          @click="isAuthModalOpen = true"
        >
          <span class="btn-icon">
            <Icon icon="carbon:user-avatar-filled" />
          </span>
          <span class="btn-text">Увійти</span>
        </button>
      </div>
    </div>

    <AuthModal
      :isOpen="isAuthModalOpen"
      @close="isAuthModalOpen = false"
    />
  </header>
</template>

<script setup>
import { ref } from 'vue'
import { Icon } from '@iconify/vue'
import AuthModal from './AuthModal.vue'
import { currentUser } from '../utils/storage.js'

defineEmits(['open-home', 'open-puzzles', 'open-leaderboard'])

const isAuthModalOpen = ref(false)
</script>

<style scoped>
.header {
  width: 100%;
  background-color: #21201d;
  border-bottom: 1px solid #312e2b;
  user-select: none;
  position: sticky;
  top: 0;
  z-index: 1000;
}

.header__wrapper {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 24px;
  min-height: 76px;
  flex-wrap: wrap;
  gap: 16px;
  max-width: 1280px;
  margin: 0 auto;
}

.header-left {
  display: flex;
  align-items: center;
}

.header-logo {
  margin-right: 36px;
}

.logo-link {
  display: flex;
  align-items: center;
  gap: 10px;
  text-decoration: none;
}

.chess-emblem {
  font-size: 30px;
  color: #81b64c;
  line-height: 1;
}

.chess-brand {
  font-size: 22px;
  font-weight: 800;
  color: #ffffff;
  letter-spacing: -0.3px;
}

.chess-brand .accent {
  color: #81b64c;
}

.header-nav {
  display: flex;
  align-items: center;
  gap: 28px;
  flex-wrap: wrap;
}

.nav-link {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #bababa;
  font-size: 15px;
  font-weight: 700;
  text-decoration: none;
  transition: color 0.2s ease;
}

.nav-link:hover,
.nav-link.active {
  color: #81b64c;
}

.nav-icon {
  font-size: 20px;
  display: flex;
  align-items: center;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 14px;
}

.btn-cabinet {
  background: #81b64c;
  color: #ffffff;
  border: none;
  padding: 11px 24px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 800;
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  transition: background 0.2s ease, transform 0.1s ease;
}

.btn-cabinet:hover {
  background: #95bb4a;
}

.btn-cabinet:active {
  transform: scale(0.97);
}

.btn-profile {
  background: #2b2926;
  border: 1px solid #3c3a37;
  color: #ffffff;
  padding: 9px 16px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  font-weight: 700;
  font-size: 14px;
  transition: border-color 0.2s ease;
}

.btn-profile:hover {
  border-color: #81b64c;
}

.user-elo {
  background: #1a1917;
  color: #81b64c;
  padding: 3px 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 800;
}

.btn-icon {
  font-size: 18px;
  display: flex;
  align-items: center;
}

@media (max-width: 768px) {
  .header__wrapper {
    justify-content: center;
    padding: 12px 16px;
  }

  .header-logo {
    margin-right: 16px;
  }

  .header-nav {
    gap: 16px;
  }
}
</style>