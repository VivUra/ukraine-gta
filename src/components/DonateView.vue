<script setup>
import { ref, computed } from 'vue'
import { currentUser } from '../utils/storage.js'

const MONOBANK_JAR_URL = 'https://send.monobank.ua/jar/MvLe3oM6A'

const presetAmounts = [50, 100, 200, 500, 1000]
const amount = ref(100)
const donorMessage = ref('')
const copiedLink = ref(false)

const calculatedKarb = computed(() => {
  const val = Math.floor(Number(amount.value) || 0)
  return val > 0 ? val : 0
})

const finalComment = computed(() => {
  const nick = currentUser.value?.nickname
    ? `[Chess.ua: ${currentUser.value.nickname}]`
    : '[Chess.ua]'
  const msg = donorMessage.value.trim()
  return msg ? `${nick} ${msg}` : `${nick} На розвиток платформи`
})

const monobankRedirectUrl = computed(() => {
  const cleanAmount = Math.max(1, Math.floor(Number(amount.value) || 0))
  const params = new URLSearchParams()
  if (cleanAmount > 0) {
    params.set('a', String(cleanAmount))
  }
  if (finalComment.value) {
    params.set('t', finalComment.value)
  }
  return `${MONOBANK_JAR_URL}?${params.toString()}`
})

const openAuthModal = () => {
  window.dispatchEvent(new CustomEvent('open-chess-auth', { detail: { tab: 'login' } }))
}

const openMonobankJar = () => {
  window.open(monobankRedirectUrl.value, '_blank', 'noopener,noreferrer')
}

const copyJarLink = () => {
  navigator.clipboard?.writeText(MONOBANK_JAR_URL)
  copiedLink.value = true
  setTimeout(() => {
    copiedLink.value = false
  }, 2500)
}
</script>

<template>
  <div class="donate-page-wrap">
    <div class="container">
      <div class="donate-hero">
        <div class="mono-badge">🐾 Monobank Банка • Курс: 1 ₴ = 1 Карбованець</div>
        <h1>Підтримати розвиток <span class="accent-green">Chess.ua</span></h1>
        <p>
          За кожну гривню підтримки на ваш акаунт автоматично нараховується <strong>1 Карбованець</strong> (50 ₴ = 50 К, 100 ₴ = 100 К).
        </p>
      </div>

      <div class="donate-grid">
        <!-- ЛІВА КАРТКА: КОНСТРУКТОР ДОНАТУ -->
        <div class="donate-card">
          <div v-if="!currentUser" class="auth-warning-box">
            <span>⚠️ Ви не увійшли в акаунт. Увійдіть, щоб Карбованці автоматично зарахувалися на ваш баланс!</span>
            <button type="button" class="btn-mini-login" @click="openAuthModal">
              Увійти
            </button>
          </div>

          <h3>Оберіть суму підтримки (₴)</h3>

          <div class="presets-row">
            <button
              v-for="sum in presetAmounts"
              :key="sum"
              type="button"
              class="preset-btn"
              :class="{ active: Number(amount) === sum }"
              @click="amount = sum"
            >
              <span>{{ sum }} ₴</span>
              <small>+{{ sum }} К</small>
            </button>
          </div>

          <div class="field-group">
            <label>Інша сума (грн)</label>
            <input
              v-model.number="amount"
              type="number"
              min="1"
              max="29999"
              placeholder="Введіть суму в гривнях"
            />
          </div>

          <div class="reward-banner">
            <span>Ви отримаєте на акаунт:</span>
            <strong class="reward-krb-val">+{{ calculatedKarb.toLocaleString('uk-UA') }} Карбованців</strong>
          </div>

          <div class="field-group">
            <label>Повідомлення до донату (не видаляйте тег нікнейму для автозарахування)</label>
            <input
              v-model="donorMessage"
              type="text"
              maxlength="100"
              placeholder="Напр.: Дякую за круту платформу!"
            />
            <small class="preview-comment">
              У коментарі передасться: <strong>{{ finalComment }}</strong>
            </small>
          </div>

          <button type="button" class="btn-mono-pay" @click="openMonobankJar">
            <span>🐾 Поповнити Банку на {{ calculatedKarb }} ₴ (+{{ calculatedKarb }} К)</span>
          </button>

          <div class="direct-link-bar">
            <span class="jar-url-text">{{ MONOBANK_JAR_URL }}</span>
            <button type="button" class="btn-copy-jar" @click="copyJarLink">
              {{ copiedLink ? '✓ Скопійовано' : 'Копіювати посилання' }}
            </button>
          </div>
        </div>

        <!-- ПРАВА КАРТКА: КУДИ ЙДУТЬ КОШТИ -->
        <aside class="donate-side-box">
          <h4>🪙 Як працює зарахування</h4>
          <ul>
            <li><strong>Миттєво:</strong> після оплати Monobank сповіщає наш сервер, і Карбованці одразу з’являються на балансі вгорі.</li>
            <li><strong>Курс 1 до 1:</strong> 50 грн → 50 К, 100 грн → 100 К, 500 грн → 500 К.</li>
            <li><strong>Не змінюйте тег:</strong> при оплаті залиште у коментарі <code>[Chess.ua: ваш_нік]</code>, щоб система впізнала ваш акаунт.</li>
          </ul>

          <div class="mono-methods-note">
            <strong>Зручна оплата:</strong> підтримується Apple Pay, Google Pay, застосунок Monobank або картка будь-якого банку України та світу.
          </div>
        </aside>
      </div>
    </div>
  </div>
</template>

<style scoped>
.donate-page-wrap {
  padding: 36px 0 64px;
  min-height: 80vh;
}

.donate-hero {
  text-align: center;
  max-width: 700px;
  margin: 0 auto 30px;
}

.mono-badge {
  display: inline-block;
  background: rgba(250, 204, 21, 0.14);
  border: 1px solid rgba(250, 204, 21, 0.45);
  color: #fde047;
  font-size: 12px;
  font-weight: 800;
  padding: 5px 14px;
  border-radius: 999px;
  margin-bottom: 12px;
}

.donate-hero h1 {
  font-size: 34px;
  font-weight: 900;
  margin-bottom: 10px;
}

.accent-green {
  color: #81b64c;
}

.donate-hero p {
  color: #b8b6b3;
  font-size: 14.5px;
  line-height: 1.55;
}

.donate-grid {
  display: grid;
  grid-template-columns: 1fr 310px;
  gap: 24px;
  max-width: 920px;
  margin: 0 auto;
  align-items: start;
}

.donate-card {
  background: #262421;
  border: 1px solid #36332f;
  border-radius: 14px;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.auth-warning-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid #f59e0b;
  color: #fde68a;
  padding: 10px 14px;
  border-radius: 8px;
  font-size: 12.5px;
  font-weight: 700;
}

.btn-mini-login {
  background: #81b64c;
  color: #ffffff;
  border: none;
  border-radius: 6px;
  padding: 6px 14px;
  font-weight: 800;
  cursor: pointer;
  flex-shrink: 0;
}

.donate-card h3 {
  font-size: 18px;
  font-weight: 900;
}

.presets-row {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 8px;
}

.preset-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  background: #1a1917;
  border: 1px solid #3d3a36;
  color: #ffffff;
  border-radius: 8px;
  padding: 10px 6px;
  font-size: 14px;
  font-weight: 800;
  cursor: pointer;
  transition: all 0.15s ease;
}

.preset-btn small {
  font-size: 11px;
  color: #fde047;
}

.preset-btn:hover {
  border-color: #81b64c;
}

.preset-btn.active {
  background: #81b64c;
  color: #1a1917;
  border-color: #81b64c;
}

.preset-btn.active small {
  color: #1a1917;
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-group label {
  font-size: 12.5px;
  font-weight: 800;
  color: #d6d3d1;
}

.field-group input {
  background: #1a1917;
  border: 1px solid #3d3a36;
  border-radius: 8px;
  padding: 11px 12px;
  color: #ffffff;
  font-size: 14px;
  outline: none;
}

.field-group input:focus {
  border-color: #81b64c;
}

.reward-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: rgba(250, 204, 21, 0.1);
  border: 1px solid rgba(250, 204, 21, 0.35);
  border-radius: 8px;
  padding: 11px 14px;
  font-size: 13.5px;
}

.reward-krb-val {
  color: #fde047;
  font-size: 15px;
  font-weight: 900;
}

.preview-comment {
  color: #989795;
  font-size: 12px;
}

.btn-mono-pay {
  background: #111111;
  color: #ffffff;
  border: 1px solid #4a4640;
  border-radius: 10px;
  padding: 14px 20px;
  font-size: 16px;
  font-weight: 900;
  cursor: pointer;
  transition: transform 0.12s ease, border-color 0.15s ease;
}

.btn-mono-pay:hover {
  border-color: #81b64c;
  transform: translateY(-1px);
}

.direct-link-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  background: #1a1917;
  border: 1px solid #33302c;
  border-radius: 8px;
  padding: 8px 12px;
}

.jar-url-text {
  font-size: 12px;
  color: #989795;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.btn-copy-jar {
  background: #2f2c28;
  color: #a3e635;
  border: none;
  border-radius: 6px;
  padding: 6px 10px;
  font-size: 11.5px;
  font-weight: 800;
  cursor: pointer;
  flex-shrink: 0;
}

.donate-side-box {
  background: #262421;
  border: 1px solid #36332f;
  border-radius: 12px;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.donate-side-box h4 {
  font-size: 15px;
  font-weight: 900;
}

.donate-side-box ul {
  display: flex;
  flex-direction: column;
  gap: 9px;
  font-size: 12.5px;
  color: #c7c5c1;
  line-height: 1.45;
  padding-left: 16px;
  list-style: disc;
}

.mono-methods-note {
  background: #1a1917;
  border-left: 3px solid #81b64c;
  padding: 10px 12px;
  font-size: 12px;
  color: #b8b6b3;
  line-height: 1.45;
}

@media (max-width: 820px) {
  .donate-grid {
    grid-template-columns: 1fr;
  }

  .presets-row {
    grid-template-columns: repeat(3, 1fr);
  }
}

/* ========== АДАПТАЦІЯ ПІД МОБІЛЬНІ ТЕЛЕФОНИ ========== */
.donate-page-wrap,
.donate-card,
.donate-main-grid {
  max-width: 100%;
  box-sizing: border-box;
  overflow-x: hidden;
}

/* Щоб текст усередині плашок та полів не розпирав картку */
.donate-card * {
  box-sizing: border-box;
  min-width: 0;
}

@media (max-width: 768px) {
  .donate-page-wrap {
    padding: 20px 12px 48px !important;
  }

  .donate-hero-header h1 {
    font-size: 26px !important;
    line-height: 1.2;
  }

  .donate-hero-header p {
    font-size: 13.5px !important;
  }

  .donate-main-grid {
    grid-template-columns: 1fr !important;
    gap: 16px !important;
  }

  .donate-card {
    padding: 16px 14px !important;
    width: 100% !important;
  }

  /* Сітка кнопок сум (50, 100, 200, 500, 1000): 2 або 3 в ряд без обрізання */
  .amount-presets-grid,
  .presets-grid {
    display: grid !important;
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
    gap: 8px !important;
    width: 100% !important;
  }

  .preset-btn {
    width: 100% !important;
    padding: 10px 8px !important;
    font-size: 13.5px !important;
  }

  /* Плашка «Ви отримаєте на акаунт: +100 Карбованців» */
  .reward-preview,
  .krb-reward-box,
  .donate-reward-banner {
    flex-direction: column !important;
    align-items: flex-start !important;
    gap: 4px !important;
    width: 100% !important;
    font-size: 13.5px !important;
    word-break: break-word;
  }

  /* Поля вводу та коментар */
  .donate-card input,
  .donate-card textarea {
    width: 100% !important;
    max-width: 100% !important;
    font-size: 14px !important;
  }

  /* Підказка з тегом [Chess.ua: ...] */
  .comment-hint,
  .donate-hint {
    word-break: break-word;
    overflow-wrap: anywhere;
    font-size: 12px !important;
  }

  .btn-donate-submit,
  .btn-open-jar {
    width: 100% !important;
    font-size: 14px !important;
    padding: 12px 14px !important;
  }
}
</style>