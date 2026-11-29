<template>
  <DropdownMenuRoot>
    <DropdownMenuTrigger class="lang-trigger">
      <span class="flag"><Icon :icon="currentLang.icon" /></span>
      <span class="lang-text">{{ currentLang.label }}</span>
      <span class="arrow"><Icon icon="tabler:chevron-down" /></span>
    </DropdownMenuTrigger>

    <DropdownMenuPortal>
      <DropdownMenuContent class="lang-dropdown-content" :side-offset="8" align="end">
        <DropdownMenuItem
          v-for="lang in languages"
          :key="lang.code"
          class="lang-item"
          @select="changeLanguage(lang)"
        >
          <span class="flag"><Icon :icon="lang.icon" /></span>
          <span>{{ lang.label }}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<script setup>
import { ref } from 'vue'
import { Icon } from '@iconify/vue'
import {
  DropdownMenuRoot,
  DropdownMenuTrigger,
  DropdownMenuPortal,
  DropdownMenuContent,
  DropdownMenuItem
} from 'reka-ui'

const emit = defineEmits(['change-language'])

const languages = [
  { code: 'uk', label: 'Українська', icon: 'twemoji:flag-ukraine' },
  { code: 'en', label: 'English', icon: 'flagpack:gb-ukm' },
  { code: 'pl', label: 'Polska', icon: 'twemoji:flag-poland' },
  { code: 'es', label: 'Español', icon: 'twemoji:flag-spain' }
]

const currentLang = ref(languages[0])

const changeLanguage = (lang) => {
  currentLang.value = lang
  emit('change-language', lang.code)
}
</script>

<style scoped>
.lang-trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  background: #2b2926;
  border: 1px solid #3c3a37;
  border-radius: 8px;
  padding: 9px 14px;
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.2s ease, background-color 0.2s ease;
}

.lang-trigger:hover {
  border-color: #81b64c;
  background-color: #312e2b;
}

.flag {
  display: flex;
  align-items: center;
  font-size: 18px;
}

.arrow {
  font-size: 13px;
  color: #989795;
  display: flex;
  align-items: center;
}

:global(.lang-dropdown-content) {
  min-width: 175px;
  background-color: #262421;
  border: 1px solid #3c3a37;
  border-radius: 8px;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65);
  z-index: 1200;
}

:global(.lang-item) {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  color: #bababa;
  font-size: 14px;
  font-weight: 600;
  border-radius: 6px;
  cursor: pointer;
  outline: none;
  transition: background-color 0.15s ease, color 0.15s ease;
}

:global(.lang-item[data-highlighted]) {
  background-color: #312e2b;
  color: #81b64c;
}

@media (max-width: 768px) {
  .lang-text {
    display: none;
  }

  .lang-trigger {
    padding: 9px 10px;
  }
}
</style>