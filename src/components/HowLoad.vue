<template>
  <section class="how-to-start">
    <div class="hero__title-wrapper">
      <h1 class="hero__title">
        Як <span class="text-gradient">почати грати</span>
      </h1>
    </div>

    <div class="container">
      <div class="content-wrapper">
        <!-- ЛІВА КОЛОНКА: ВІЗУАЛЬНЕ ПРЕВ'Ю ШАХІВНИЦІ -->
        <div class="image-preview">
          <div class="chess-board-card">
            <div class="board-top-bar">
              <span class="player-badge">🤖 Бот (1200 Elo)</span>
              <span class="timer-pill">10:00</span>
            </div>

            <div class="mini-board">
              <div
                v-for="sq in 64"
                :key="sq"
                class="mini-square"
                :class="getSquareColor(sq - 1)"
              >
                <span class="mini-piece">{{ getInitialPiece(sq - 1) }}</span>
              </div>
            </div>

            <div class="board-bottom-bar">
              <span class="player-badge active">♞ Ти (1200 Elo)</span>
              <span class="timer-pill active">10:00</span>
            </div>
          </div>
        </div>

        <!-- ПРАВА КОЛОНКА: ІНСТРУКЦІЯ У 4 КРОКИ -->
        <div class="info-steps">
          <h2 class="title">Розпочати партію дуже легко!</h2>
          <p class="subtitle">Жодних завантажень — усе працює миттєво у твоєму браузері.</p>

          <div class="download-block">
            <button type="button" class="download-btn" @click="$emit('start-game')">
              <Icon icon="mdi:chess-knight" height="22" /> Грати в шахи зараз
            </button>
            <div class="os-info">
              <Icon icon="mdi:devices" class="icon-os" />
              <span>Працює на ПК, телефоні та планшеті</span>
            </div>
          </div>

          <hr class="divider" />

          <h3 class="steps-heading">Як це працює</h3>

          <div class="steps-list">
            <div
              v-for="step in steps"
              :key="step.id"
              class="step-item"
              :class="{ active: activeStepId === step.id, 'text-muted': activeStepId !== step.id }"
              @click="setActiveStep(step.id)"
            >
              <div class="step-indicator">{{ step.id }}</div>
              <div class="step-text">{{ step.text }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref } from 'vue'
import { Icon } from '@iconify/vue'

defineEmits(['start-game'])

const activeStepId = ref(1)

const steps = ref([
  {
    id: 1,
    text: 'Створи безкоштовний акаунт за 10 секунд — достатньо вказати лише ігровий нікнейм та пароль.'
  },
  {
    id: 2,
    text: 'Обери режим гри: партія проти комп’ютерного суперника, тренування на тактичних задачах або аналіз дебютів.'
  },
  {
    id: 3,
    text: 'Перемагай у партіях, розв’язуй задачі та автоматично підвищуй свій особистий рейтинг Elo.'
  },
  {
    id: 4,
    text: 'Ділися цікавими партіями та обговорюй стратегії з іншими шахістами на форумі Chess.ua!'
  }
])

const setActiveStep = (id) => {
  activeStepId.value = id
}

const getSquareColor = (index) => {
  const row = Math.floor(index / 8)
  const col = index % 8
  return (row + col) % 2 === 0 ? 'light' : 'dark'
}

const initialPieces = {
  0: '♜', 1: '♞', 2: '♝', 3: '♛', 4: '♚', 5: '♝', 6: '♞', 7: '♜',
  8: '♟', 9: '♟', 10: '♟', 11: '♟', 12: '♟', 13: '♟', 14: '♟', 15: '♟',
  48: '♙', 49: '♙', 50: '♙', 51: '♙', 52: '♙', 53: '♙', 54: '♙', 55: '♙',
  56: '♖', 57: '♘', 58: '♗', 59: '♕', 60: '♔', 61: '♗', 62: '♘', 63: '♖'
}

const getInitialPiece = (index) => initialPieces[index] || ''
</script>

<style scoped>
.how-to-start {
  background-color: #1a1917;
  color: #ffffff;
  padding: 50px 0 70px;
  border-bottom: 1px solid #312e2b;
  overflow: hidden;
}

.hero__title-wrapper {
  overflow: hidden;
  text-align: center;
  margin-bottom: 10px;
}

.hero__title {
  font-size: 46px;
  font-weight: 900;
  letter-spacing: -0.5px;
  color: #ffffff;
  margin: 0;
  line-height: 1.15;
}

.text-gradient {
  color: #81b64c;
  display: inline-block;
}

.container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 40px 24px 0;
}

.content-wrapper {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 56px;
}

/* ЛІВА КОЛОНКА: ШАХОВА ДОШКА */
.image-preview {
  flex: 1;
  display: flex;
  justify-content: center;
  perspective: 1200px;
}

.chess-board-card {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 14px;
  padding: 16px;
  width: 100%;
  max-width: 400px;
  transform: rotateY(10deg) rotateX(2deg) scale(1);
  box-shadow: -18px 18px 45px rgba(0, 0, 0, 0.55);
  transition: transform 0.5s cubic-bezier(0.25, 1, 0.5, 1), border-color 0.3s ease;
}

.image-preview:hover .chess-board-card {
  transform: rotateY(2deg) rotateX(0deg) scale(1.03);
  border-color: #81b64c;
}

.board-top-bar,
.board-bottom-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 4px;
}

.board-top-bar {
  margin-bottom: 10px;
}

.board-bottom-bar {
  margin-top: 10px;
}

.player-badge {
  font-size: 13px;
  font-weight: 700;
  color: #989795;
}

.player-badge.active {
  color: #ffffff;
}

.timer-pill {
  background: #1a1917;
  border: 1px solid #3c3a37;
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 800;
  color: #989795;
}

.timer-pill.active {
  color: #81b64c;
  border-color: #81b64c;
}

.mini-board {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  aspect-ratio: 1 / 1;
  border-radius: 8px;
  overflow: hidden;
  border: 2px solid #3c3a37;
}

.mini-square {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
  user-select: none;
}

.mini-square.light {
  background-color: #eeeed2;
  color: #1a1917;
}

.mini-square.dark {
  background-color: #769656;
  color: #1a1917;
}

/* ПРАВА КОЛОНКА */
.info-steps {
  flex: 1;
}

.title {
  font-size: 30px;
  font-weight: 800;
  margin: 0 0 10px 0;
  color: #ffffff;
}

.subtitle {
  color: #989795;
  font-size: 15px;
  margin: 0 0 28px 0;
}

.download-block {
  display: flex;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
}

.download-btn {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  background: #81b64c;
  color: #fff;
  border: none;
  font-weight: 800;
  padding: 15px 28px;
  border-radius: 10px;
  font-size: 15px;
  cursor: pointer;
  box-shadow: 0 4px 18px rgba(129, 182, 76, 0.25);
  transition: background-color 0.2s ease, transform 0.15s ease;
}

.download-btn:hover {
  background: #95bb4a;
  transform: translateY(-2px);
}

.os-info {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #989795;
  font-size: 13.5px;
}

.icon-os {
  width: 18px;
  height: 18px;
  color: #81b64c;
}

.divider {
  border: 0;
  height: 1px;
  background: #312e2b;
  margin: 32px 0 24px 0;
}

.steps-heading {
  color: #81b64c;
  font-size: 13px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 1px;
  margin: 0 0 20px 0;
  border-left: 3px solid #81b64c;
  padding-left: 10px;
}

.steps-list {
  display: flex;
  flex-direction: column;
  gap: 18px;
  position: relative;
}

.step-item {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  cursor: pointer;
  transition: opacity 0.25s ease;
}

.step-indicator {
  width: 24px;
  height: 24px;
  background-color: #262421;
  border: 1px solid #3c3a37;
  border-radius: 6px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 800;
  color: #989795;
  transition: all 0.25s ease;
}

.step-text {
  font-size: 15px;
  line-height: 1.55;
  color: #e5e7eb;
}

.text-muted {
  opacity: 0.45;
}

.step-item:hover {
  opacity: 0.85;
}

.step-item.active {
  opacity: 1;
}

.step-item.active .step-indicator {
  background: #81b64c;
  border-color: #81b64c;
  color: #ffffff;
}

@media (max-width: 1024px) {
  .content-wrapper {
    flex-direction: column-reverse;
    gap: 36px;
  }

  .chess-board-card {
    transform: none;
  }

  .image-preview:hover .chess-board-card {
    transform: scale(1.02);
  }

  .hero__title {
    font-size: 36px;
  }
}

@media (max-width: 767px) {
  .hero__title {
    font-size: 30px;
  }

  .mini-square {
    font-size: 18px;
  }
}
</style>