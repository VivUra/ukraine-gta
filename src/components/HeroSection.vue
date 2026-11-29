<template>
  <section class="hero">
    <div class="hero__bg"></div>

    <div class="container hero__container">
      <div class="hero__content">
        <div class="online-counter">
          <span class="online-counter__badge">
            <span class="pulse-dot"></span>
            Онлайн
          </span>
          <span class="online-counter__text">Українська шахова спільнота</span>
        </div>

        <div class="hero__title-wrapper">
          <h1 class="hero__title">
            Грай у шахи <span class="text-gradient">онлайн на Chess.ua</span>
          </h1>
        </div>

        <p class="hero__description">
          <span class="text-white font-bold">Chess.ua</span> — сучасна українська шахова платформа. Змагайся з гравцями та комп'ютерними ботами, розв'язуй тактичні задачі, підвищуй свій рейтинг Elo та обговорюй партії на форумі.
        </p>

        <div class="hero__interactive">
          <div class="hero__buttons">
            <button type="button" class="btn-play" @click="handlePlayNow">
              <span class="btn-play__icon">♞</span>
              <span>Грати зараз</span>
            </button>

            <button type="button" class="btn-more" @click="handleOpenPuzzles">
              <span class="btn-more__icon">
                <Icon icon="mdi:puzzle" />
              </span>
              <span>Шахові задачі</span>
            </button>
          </div>

          <div class="hero__subtext">
            <Icon icon="mdi:web" class="web-icon" />
            <span>Безкоштовно прямо у браузері • Без завантаження програм</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { Icon } from '@iconify/vue'
import { currentUser } from '../utils/storage.js'

const emit = defineEmits(['start-game', 'open-puzzles', 'open-forum'])

const handlePlayNow = () => {
  if (!currentUser.value) {
    window.dispatchEvent(new CustomEvent('open-chess-auth', { detail: { tab: 'login' } }))
    return
  }

  emit('start-game')
  const target = document.getElementById('game-rooms')
  if (target) {
    target.scrollIntoView({ behavior: 'smooth' })
  }
}

const handleOpenPuzzles = () => {
  emit('open-puzzles')
  const target = document.getElementById('game-rooms')
  if (target) {
    target.scrollIntoView({ behavior: 'smooth' })
  }
}
</script>

<style scoped>
.hero {
  position: relative;
  width: 100%;
  background-color: #1a1917;
  display: flex;
  align-items: center;
  padding: 84px 20px;
  overflow: hidden;
  border-bottom: 1px solid #312e2b;
}

/* Декоративний шаховий візерунок на фоні */
.hero__bg {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(45deg, rgba(129, 182, 76, 0.04) 25%, transparent 25%),
    linear-gradient(-45deg, rgba(129, 182, 76, 0.04) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, rgba(129, 182, 76, 0.04) 75%),
    linear-gradient(-45deg, transparent 75%, rgba(129, 182, 76, 0.04) 75%);
  background-size: 64px 64px;
  background-position: 0 0, 0 32px, 32px -32px, -32px 0;
  mask-image: radial-gradient(circle at center, black 25%, transparent 80%);
  -webkit-mask-image: radial-gradient(circle at center, black 25%, transparent 80%);
  z-index: 1;
}

.hero__container {
  position: relative;
  z-index: 2;
  max-width: 1100px;
  margin: 0 auto;
  width: 100%;
}

.hero__content {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  margin: 0 auto;
}

.online-counter {
  display: flex;
  align-items: center;
  gap: 10px;
  background-color: #262421;
  border: 1px solid #3c3a37;
  padding: 6px 16px 6px 6px;
  border-radius: 999px;
  margin-bottom: 24px;
}

.online-counter__badge {
  background-color: #312e2b;
  color: #ffffff;
  font-size: 13px;
  font-weight: 800;
  padding: 5px 12px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  gap: 7px;
}

.pulse-dot {
  width: 8px;
  height: 8px;
  background-color: #81b64c;
  border-radius: 50%;
  box-shadow: 0 0 0 0 rgba(129, 182, 76, 0.7);
  animation: pulse 1.6s infinite;
}

.online-counter__text {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.7px;
  color: #bababa;
}

.hero__title-wrapper {
  overflow: hidden;
  display: inline-block;
  margin-bottom: 20px;
}

.hero__title {
  margin: 0;
  font-size: 56px;
  font-weight: 900;
  letter-spacing: -0.5px;
  color: #ffffff;
  line-height: 1.12;
  animation: slideUp 0.8s cubic-bezier(0.25, 1, 0.5, 1) forwards;
  transform: translateY(100%);
  opacity: 0;
}

.text-gradient {
  color: #81b64c;
  display: inline-block;
}

.hero__description {
  font-size: 16px;
  font-weight: 400;
  line-height: 1.65;
  max-width: 680px;
  color: #bababa;
  margin: 0 0 34px;
}

.text-white {
  color: #ffffff;
}

.font-bold {
  font-weight: 700;
}

.hero__interactive {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
}

.hero__buttons {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  justify-content: center;
}

.btn-play {
  background: #81b64c;
  color: #ffffff;
  border: none;
  padding: 16px 36px;
  border-radius: 10px;
  font-size: 16px;
  font-weight: 800;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 10px;
  transition: background-color 0.2s ease, transform 0.15s ease;
  box-shadow: 0 6px 20px rgba(129, 182, 76, 0.25);
}

.btn-play:hover {
  background: #95bb4a;
  transform: translateY(-2px);
}

.btn-play__icon {
  font-size: 20px;
  line-height: 1;
}

.btn-more {
  background-color: #262421;
  color: #ffffff;
  border: 1px solid #3c3a37;
  padding: 16px 32px;
  border-radius: 10px;
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 10px;
  transition: border-color 0.2s ease, background-color 0.2s ease, transform 0.15s ease;
}

.btn-more:hover {
  background-color: #2f2c29;
  border-color: #81b64c;
  transform: translateY(-2px);
}

.btn-more__icon {
  font-size: 20px;
  display: flex;
  align-items: center;
  color: #81b64c;
}

.hero__subtext {
  font-size: 13px;
  color: #989795;
  display: flex;
  align-items: center;
  gap: 8px;
}

.web-icon {
  font-size: 16px;
  color: #81b64c;
}

@keyframes pulse {
  0% {
    transform: scale(0.95);
    box-shadow: 0 0 0 0 rgba(129, 182, 76, 0.7);
  }
  70% {
    transform: scale(1);
    box-shadow: 0 0 0 6px rgba(129, 182, 76, 0);
  }
  100% {
    transform: scale(0.95);
    box-shadow: 0 0 0 0 rgba(129, 182, 76, 0);
  }
}

@keyframes slideUp {
  0% {
    transform: translateY(100%);
    opacity: 0;
  }
  100% {
    transform: translateY(0);
    opacity: 1;
  }
}

@media (max-width: 768px) {
  .hero {
    padding: 52px 16px;
  }

  .hero__title {
    font-size: 36px;
  }

  .hero__buttons {
    flex-direction: column;
    width: 100%;
  }

  .btn-play,
  .btn-more {
    width: 100%;
    justify-content: center;
  }
}
</style>