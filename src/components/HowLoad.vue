<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { Icon } from '@iconify/vue'

const emit = defineEmits(['start-game'])

const deferredPrompt = ref(null)
const isInstalled = ref(false)
const showManualGuide = ref(false)
const statusNotice = ref('')

// Вбудована іконка (гарантовано працює при збірці на Vercel без помилок шляхів)
const appIconSvg = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="28" fill="#141920"/>
  <rect x="20" y="20" width="20" height="20" rx="5" fill="#1f8e3d"/>
  <rect x="88" y="88" width="20" height="20" rx="5" fill="#1f8e3d"/>
  <rect x="40" y="94" width="52" height="8" rx="4" fill="#1f8e3d"/>
  <path d="M40 90h48v-7l-7-6c-3-11 2-22 10-30l-7-13-13-6-5-7-6 7c-10 4-18 13-20 24l11 5 6-5c1 8-4 17-12 23l-5 7v8z" fill="#f3f4f6"/>
</svg>
`)}`

const isIosDevice = computed(() => {
  if (typeof navigator === 'undefined') return false
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
})

const handleBeforeInstallPrompt = (e) => {
  e.preventDefault()
  deferredPrompt.value = e
}

const handleAppInstalled = () => {
  isInstalled.value = true
  deferredPrompt.value = null
  showManualGuide.value = false
  statusNotice.value = 'Ярлик Chess.ua успішно додано на головний екран!'
}

const installAppShortcut = async () => {
  if (deferredPrompt.value) {
    deferredPrompt.value.prompt()
    const { outcome } = await deferredPrompt.value.userChoice
    if (outcome === 'accepted') {
      isInstalled.value = true
      statusNotice.value = 'Встановлюємо ярлик Chess.ua на головний екран...'
    }
    deferredPrompt.value = null
    return
  }

  showManualGuide.value = !showManualGuide.value
}

onMounted(() => {
  if (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  ) {
    isInstalled.value = true
  }

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
  window.addEventListener('appinstalled', handleAppInstalled)
})

onUnmounted(() => {
  window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
  window.removeEventListener('appinstalled', handleAppInstalled)
})
</script>

<template>
  <section class="install-app-section">
    <div class="container">
      <h2 class="section-heading">
        Завантажити <span class="accent-green">Chess.ua</span>
      </h2>

      <div class="install-showcase-grid">
        <!-- ЛІВА КАРТКА: ПРЕВ'Ю ЯРЛИКА НА ЕКРАНІ ПРИСТРОЮ -->
        <div class="device-mockup-wrap">
          <div class="device-screen-card">
            <div class="device-status-bar">
              <span>18:55</span>
              <span class="device-icons">5G • 100%</span>
            </div>

            <div class="homescreen-grid">
              <div class="app-tile muted">
                <div class="tile-box">🌐</div>
                <span>Браузер</span>
              </div>
              <div class="app-tile muted">
                <div class="tile-box">📷</div>
                <span>Камера</span>
              </div>
              <div class="app-tile muted">
                <div class="tile-box">💬</div>
                <span>Чат</span>
              </div>

              <!-- ЯРЛИК CHESS.UA З КАСТОМНОЮ ІКОНКОЮ -->
              <div class="app-tile featured-chess" @click="installAppShortcut">
                <div class="tile-box chess-app-icon">
                  <img :src="appIconSvg" alt="Chess.ua" class="chess-app-svg" />
                  <span class="install-badge-dot">+</span>
                </div>
                <strong>Chess.ua</strong>
              </div>
            </div>

            <div class="mini-board-preview">
              <div class="mini-preview-head">
                <span class="mini-app-title">
                  <img :src="appIconSvg" alt="" class="mini-head-icon" />
                  Chess.ua App
                </span>
                <span class="online-pill">● Без адресного рядка</span>
              </div>
              <div class="mini-checkers">
                <span
                  v-for="n in 16"
                  :key="n"
                  :class="(Math.floor((n - 1) / 4) + ((n - 1) % 4)) % 2 === 0 ? 'sq-l' : 'sq-d'"
                ></span>
              </div>
            </div>
          </div>
        </div>

        <!-- ПРАВА ЧАСТИНА: КНОПКА ЗАВАНТАЖЕННЯ ТА ІНСТРУКЦІЯ -->
        <div class="install-info-col">
          <h3>Додай ярлик на головний екран!</h3>
          <p class="install-subtitle">
            Встанови <strong>Chess.ua</strong> на телефон або комп’ютер у один клік — іконка з’явиться на головному екрані, а гра відкриватиметься миттєво на весь екран.
          </p>

          <div class="install-actions-row">
            <button
              type="button"
              class="btn-download-app"
              @click="installAppShortcut"
            >
              <Icon :icon="isInstalled ? 'mdi:check-circle' : 'mdi:download'" class="btn-ico" />
              <span>
                {{
                  isInstalled
                    ? 'Ярлик уже встановлено'
                    : 'Завантажити на пристрій'
                }}
              </span>
            </button>

            <button
              type="button"
              class="btn-play-browser"
              @click="emit('start-game')"
            >
              ♟️ Грати у браузері
            </button>
          </div>

          <p class="platforms-hint">
            <Icon icon="mdi:cellphone-link" /> Підтримує Android, iPhone (iOS), Windows та macOS
          </p>

          <div v-if="statusNotice" class="install-success-banner">
            ✅ {{ statusNotice }}
          </div>

          <!-- Покрокова підказка, якщо браузер вимагає ручного підтвердження (наприклад iOS Safari) -->
          <div v-if="showManualGuide" class="manual-install-box">
            <strong v-if="isIosDevice">📱 Як додати ярлик на iPhone / iPad (Safari):</strong>
            <strong v-else>💻 Як додати ярлик на головний екран:</strong>
            <ol v-if="isIosDevice">
              <li>Натисніть кнопку <strong>«Поділитися»</strong> (квадрат зі стрілкою вгору внизу екрана).</li>
              <li>Прогорніть список і оберіть <strong>«На екран «Додому»»</strong>.</li>
              <li>Натисніть <strong>«Додати»</strong> — ярлик <strong>Chess.ua</strong> з’явиться серед додатків.</li>
            </ol>
            <ol v-else>
              <li>Натисніть меню браузера (<strong>⋮</strong> або іконку встановлення в адресному рядку справа).</li>
              <li>Оберіть <strong>«Встановити додаток Chess.ua»</strong> або <strong>«Додати на головний екран»</strong>.</li>
              <li>Підтвердіть — ярлик одразу з’явиться на робочому столі або екрані смартфона.</li>
            </ol>
          </div>

          <div class="steps-list-block">
            <div class="steps-caption">ПЕРЕВАГИ ВСТАНОВЛЕННЯ</div>

            <div class="step-row">
              <span class="step-num active">1</span>
              <p>
                <strong>Миттєвий запуск у 1 дотик:</strong> не потрібно щоразу відкривати браузер і вводити адресу сайту.
              </p>
            </div>

            <div class="step-row">
              <span class="step-num">2</span>
              <p>
                <strong>Повноекранний режим:</strong> шахова дошка займає максимум місця без зайвих вкладок браузера.
              </p>
            </div>

            <div class="step-row">
              <span class="step-num">3</span>
              <p>
                <strong>Не займає пам’ять:</strong> легкий веб-ярлик (~1 МБ) завжди має найновішу версію турнірів та головоломок.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.install-app-section {
  padding: 64px 0;
  background: #1a1917;
  border-top: 1px solid #2b2926;
}

.section-heading {
  text-align: center;
  font-size: 34px;
  font-weight: 900;
  margin-bottom: 42px;
  color: #ffffff;
}

.accent-green {
  color: #81b64c;
}

.install-showcase-grid {
  display: grid;
  grid-template-columns: 340px 1fr;
  gap: 48px;
  align-items: center;
  max-width: 980px;
  margin: 0 auto;
}

.device-mockup-wrap {
  display: flex;
  justify-content: center;
}

.device-screen-card {
  width: 290px;
  background: linear-gradient(160deg, #2b2926 0%, #1d1b19 100%);
  border: 3px solid #3c3a37;
  border-radius: 28px;
  padding: 16px 18px 20px;
  box-shadow: 0 22px 45px rgba(0, 0, 0, 0.55);
}

.device-status-bar {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 700;
  color: #989795;
  margin-bottom: 18px;
}

.homescreen-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  margin-bottom: 18px;
}

.app-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  font-size: 10.5px;
  color: #989795;
}

.tile-box {
  width: 50px;
  height: 50px;
  border-radius: 13px;
  background: #312e2b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
}

.app-tile.featured-chess {
  cursor: pointer;
  color: #ffffff;
}

.chess-app-icon {
  position: relative;
  background: transparent;
  padding: 0;
  box-shadow: 0 6px 18px rgba(129, 182, 76, 0.45);
  animation: iconFloatPulse 2.4s ease-in-out infinite;
}

.chess-app-svg {
  width: 100%;
  height: 100%;
  border-radius: 13px;
  display: block;
}

.install-badge-dot {
  position: absolute;
  top: -4px;
  right: -4px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #81b64c;
  color: #1a1917;
  font-size: 13px;
  font-weight: 900;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.5);
}

@keyframes iconFloatPulse {
  0%, 100% { transform: translateY(0) scale(1); }
  50% { transform: translateY(-3px) scale(1.05); }
}

.mini-board-preview {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 14px;
  padding: 10px;
}

.mini-preview-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
  font-weight: 800;
  margin-bottom: 8px;
}

.mini-app-title {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.mini-head-icon {
  width: 15px;
  height: 15px;
  border-radius: 4px;
}

.online-pill {
  color: #81b64c;
  font-size: 10px;
}

.mini-checkers {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  height: 96px;
  border-radius: 8px;
  overflow: hidden;
}

.sq-l {
  background: #ebecd0;
}

.sq-d {
  background: #739552;
}

.install-info-col h3 {
  font-size: 26px;
  font-weight: 900;
  margin-bottom: 8px;
}

.install-subtitle {
  color: #b8b6b3;
  font-size: 14.5px;
  line-height: 1.55;
  margin-bottom: 20px;
}

.install-actions-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 12px;
}

.btn-download-app {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  background: #81b64c;
  color: #ffffff;
  border: none;
  border-radius: 8px;
  padding: 13px 22px;
  font-size: 15px;
  font-weight: 900;
  cursor: pointer;
  box-shadow: 0 4px 0 #5d8734;
  transition: background 0.15s ease, transform 0.1s ease;
}

.btn-download-app:hover {
  background: #95bb4a;
}

.btn-download-app:active {
  transform: translateY(2px);
}

.btn-ico {
  font-size: 20px;
}

.btn-play-browser {
  background: #2b2926;
  color: #ffffff;
  border: 1px solid #45423e;
  border-radius: 8px;
  padding: 13px 18px;
  font-size: 14px;
  font-weight: 800;
  cursor: pointer;
}

.btn-play-browser:hover {
  background: #363430;
}

.platforms-hint {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #989795;
  font-size: 12.5px;
  margin-bottom: 18px;
}

.install-success-banner {
  background: rgba(129, 182, 76, 0.16);
  border: 1px solid #81b64c;
  color: #d9f99d;
  padding: 10px 14px;
  border-radius: 8px;
  font-size: 13.5px;
  font-weight: 700;
  margin-bottom: 16px;
}

.manual-install-box {
  background: #262421;
  border: 1px solid #81b64c;
  border-radius: 8px;
  padding: 12px 16px;
  margin-bottom: 18px;
  font-size: 13px;
}

.manual-install-box strong {
  display: block;
  color: #a3e635;
  margin-bottom: 6px;
}

.manual-install-box ol {
  padding-left: 18px;
  list-style: decimal;
  color: #e5e7eb;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.steps-list-block {
  border-top: 1px solid #2e2c29;
  padding-top: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.steps-caption {
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.8px;
  color: #989795;
  border-left: 3px solid #81b64c;
  padding-left: 8px;
}

.step-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  font-size: 13.5px;
  color: #cfcdc9;
}

.step-num {
  width: 22px;
  height: 22px;
  border-radius: 5px;
  background: #2b2926;
  color: #989795;
  font-size: 12px;
  font-weight: 900;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-top: 1px;
}

.step-num.active {
  background: #81b64c;
  color: #1a1917;
}

@media (max-width: 820px) {
  .install-showcase-grid {
    grid-template-columns: 1fr;
    gap: 28px;
  }
}
</style>