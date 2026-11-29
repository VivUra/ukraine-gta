<script setup>
import { Icon } from '@iconify/vue'
import { Sheet, SheetContent, SheetTrigger } from './ui/sheet'
import Dropdown from './Dropdown.vue'
import { currentUser } from '../utils/storage.js'

defineEmits(['open-home', 'open-puzzles', 'open-leaderboard', 'open-auth'])
</script>

<template>
  <Sheet>
    <SheetTrigger class="mobile-actions">
      <Icon class="menu-bar" icon="lucide:menu" />
    </SheetTrigger>

    <SheetContent side="left" class="header-sheet-content">
      <div class="menu-logo">
        <span class="chess-emblem">♞</span>
        <span class="brand-text">Chess<span class="accent">.ua</span></span>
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

      <div class="sheet-divider"></div>

      <Dropdown />

      <button
        v-if="currentUser"
        type="button"
        class="btn-profile"
        @click="$emit('open-auth')"
      >
        <span class="user-nick">{{ currentUser.nickname }}</span>
        <span class="user-elo">{{ currentUser.elo ?? 1200 }} Elo</span>
      </button>

      <button
        v-else
        type="button"
        class="btn-cabinet"
        @click="$emit('open-auth')"
      >
        <span class="btn-icon">
          <Icon icon="carbon:user-avatar-filled" />
        </span>
        <span class="btn-text">Увійти</span>
      </button>
    </SheetContent>
  </Sheet>
</template>

<style scoped>
.mobile-actions {
  display: none;
}

.menu-bar {
  width: 28px;
  height: 28px;
  color: #bababa;
}

@media (max-width: 1199px) {
  .mobile-actions {
    display: flex;
    align-items: center;
    justify-content: center;
    background: #2b2926;
    border: 1px solid #3c3a37;
    padding: 8px;
    border-radius: 8px;
    cursor: pointer;
    transition: border-color 0.2s ease;
  }

  .mobile-actions:hover {
    border-color: #81b64c;
  }
}

:global(.header-sheet-content) {
  top: 76px !important;
  background-color: #21201d !important;
  border-right: 1px solid #312e2b !important;
  border-left: none !important;
  color: #ffffff;
  padding: 32px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
  height: calc(100vh - 76px);
  width: 100%;
  max-width: 320px;
}

.menu-logo {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}

.chess-emblem {
  font-size: 30px;
  color: #81b64c;
  line-height: 1;
}

.brand-text {
  font-size: 22px;
  font-weight: 800;
  color: #ffffff;
}

.brand-text .accent {
  color: #81b64c;
}

.header-nav {
  width: 100%;
  max-width: 240px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.nav-link {
  display: flex;
  align-items: center;
  gap: 14px;
  color: #bababa;
  text-decoration: none;
  font-size: 16px;
  font-weight: 700;
  padding: 8px 12px;
  border-radius: 8px;
  transition: color 0.2s ease, background-color 0.2s ease;
}

.nav-link:hover,
.nav-link.active {
  color: #81b64c;
  background-color: #2b2926;
}

.nav-icon {
  font-size: 22px;
  display: flex;
  align-items: center;
}

.sheet-divider {
  width: 100%;
  max-width: 240px;
  height: 1px;
  background-color: #312e2b;
}

.btn-cabinet {
  width: 100%;
  max-width: 240px;
  justify-content: center;
  background: #81b64c;
  color: #ffffff;
  border: none;
  padding: 13px 24px;
  border-radius: 8px;
  font-size: 15px;
  font-weight: 800;
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  transition: background-color 0.2s ease, transform 0.1s ease;
}

.btn-cabinet:hover {
  background: #95bb4a;
}

.btn-cabinet:active {
  transform: scale(0.97);
}

.btn-profile {
  width: 100%;
  max-width: 240px;
  justify-content: space-between;
  background: #2b2926;
  border: 1px solid #3c3a37;
  color: #ffffff;
  padding: 11px 16px;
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
  font-size: 20px;
  display: flex;
  align-items: center;
}
</style>