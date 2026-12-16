<script setup>
import { computed } from 'vue'
import { currentUser } from '../utils/storage.js'

const emit = defineEmits(['click'])

const balance = computed(() => {
  const val = Number(currentUser.value?.karbovantsi ?? 0)
  return Number.isFinite(val) ? val : 0
})
</script>

<template>
  <button
    v-if="currentUser"
    type="button"
    class="krb-wallet-pill"
    title="Баланс Карбованців (натисніть, щоб поповнити)"
    @click="emit('click')"
  >
    <span class="krb-coin-wrap">
      <svg
        class="krb-coin-svg"
        viewBox="0 0 36 36"
        width="20"
        height="20"
        aria-hidden="true"
      >
        <!-- Темно-бронзове коло-підкладка -->
        <circle cx="18" cy="18" r="18" fill="#3a2e16" />
        <!-- Об'ємний край монети -->
        <circle cx="17.2" cy="18.6" r="11.5" fill="#d97706" />
        <!-- Основне золоте тіло монети -->
        <circle cx="18" cy="17.6" r="11.5" fill="#fde047" />
        <!-- Діагональні відблиски -->
        <path
          d="M11 11 L15 25 M16 9 L20 26"
          stroke="#fef9c3"
          stroke-width="2"
          stroke-linecap="round"
          opacity="0.65"
        />
        <!-- Внутрішній обідок -->
        <circle
          cx="18"
          cy="17.6"
          r="9.4"
          fill="none"
          stroke="#eab308"
          stroke-width="1.4"
        />
        <!-- Літера К по центру -->
        <text
          x="18"
          y="22.2"
          text-anchor="middle"
          fill="#92400e"
          font-family="Arial Black, Impact, sans-serif"
          font-weight="900"
          font-size="13.5"
        >
          К
        </text>
      </svg>
    </span>

    <span class="krb-amount">{{ balance.toLocaleString('uk-UA') }}</span>
    <span class="krb-plus" title="Поповнити">+</span>
  </button>
</template>

<style scoped>
.krb-wallet-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  background: linear-gradient(180deg, #2b2720 0%, #1f1c17 100%);
  border: 1px solid rgba(250, 204, 21, 0.35);
  border-radius: 999px;
  padding: 4px 10px 4px 5px;
  color: #fef08a;
  font-size: 13px;
  font-weight: 900;
  cursor: pointer;
  transition: all 0.15s ease;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
}

.krb-wallet-pill:hover {
  border-color: #facc15;
  background: linear-gradient(180deg, #363026 0%, #26221b 100%);
  transform: translateY(-1px);
}

.krb-coin-wrap {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.krb-coin-svg {
  display: block;
}

.krb-amount {
  letter-spacing: 0.2px;
  color: #fde047;
}

.krb-plus {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: rgba(250, 204, 21, 0.2);
  color: #fde047;
  font-size: 12px;
  font-weight: 900;
  line-height: 1;
}
</style>