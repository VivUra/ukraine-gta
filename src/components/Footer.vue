<template>
  <footer class="app-footer">
    <div class="container-footer">
      <div class="footer-main-grid">
        <div class="footer-logo-block">
          <a href="#" class="footer-brand" @click.prevent="$emit('open-home')">
            <span class="chess-emblem">♞</span>
            <span class="brand-text">Chess<span class="accent">.ua</span></span>
          </a>
        </div>

        <div class="footer-links-grid">
          <div>
            <h4 class="links-title">Навігація</h4>
            <ul class="links-list">
              <li><a href="#" class="footer-link" @click.prevent="$emit('open-home')">Грати онлайн</a></li>
              <li><a href="#" class="footer-link" @click.prevent="$emit('open-puzzles')">Шахові задачі</a></li>
              <li><a href="#" class="footer-link" @click.prevent="$emit('open-leaderboard')">Таблиця лідерів</a></li>
              <li><a href="#" class="footer-link" @click.prevent="$emit('open-home')">Гра проти бота</a></li>
            </ul>
          </div>

          <div>
            <h4 class="links-title">Інформація</h4>
            <ul class="links-list">
              <li><a href="#" class="footer-link" @click.prevent>Правила чесної гри</a></li>
              <li><a href="#" class="footer-link" @click.prevent>Система рейтингу Elo</a></li>
              <li><a href="#" class="footer-link" @click.prevent>Політика конфіденційності</a></li>
            </ul>
          </div>

          <div>
            <h4 class="links-title">Спільнота</h4>
            <ul class="links-list">
              <li><a href="#" class="footer-link" @click.prevent>Турніри вихідного дня</a></li>
              <li><a href="#" class="footer-link" @click.prevent>Технічна підтримка</a></li>
              <li><a href="#" class="footer-link" @click.prevent>Про платформу</a></li>
            </ul>
          </div>
        </div>

        <div class="footer-socials-block">
          <div class="socials-grid">
            <a href="#" class="social-button" @click.prevent>
              <Icon icon="ic:baseline-discord" class="social-icon" />
              <span>Discord</span>
            </a>
            <a href="#" class="social-button" @click.prevent>
              <Icon icon="ic:baseline-telegram" class="social-icon" />
              <span>Telegram</span>
            </a>
            <a href="#" class="social-button" @click.prevent>
              <Icon icon="mdi:youtube" class="social-icon" />
              <span>YouTube</span>
            </a>
            <a href="#" class="social-button" @click.prevent>
              <Icon icon="mdi:instagram" class="social-icon" />
              <span>Instagram</span>
            </a>
          </div>
        </div>
      </div>

      <div class="footer-bottom-section">
        <p class="project-description">
          Chess.ua — українська онлайн-платформа для гри в шахи, тренування тактики на шахових задачах та відстеження власного рейтингу Elo.
        </p>

        <div class="copyright-divider"></div>

        <p class="copyright-text">
          Усі права захищені © 2026 Chess.ua
        </p>
      </div>
    </div>
  </footer>
</template>

<script setup>
import { Icon } from '@iconify/vue'

defineEmits(['open-home', 'open-puzzles', 'open-leaderboard'])
</script>

<style scoped>
.app-footer {
  background-color: #1a1917;
  padding: 50px 0 28px 0;
  border-top: 1px solid #312e2b;
  color: #bababa;
}

.container-footer {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 24px;
}

.footer-main-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 36px;
  margin-bottom: 40px;
}

@media (min-width: 1024px) {
  .footer-main-grid {
    grid-template-columns: 180px 1fr 270px;
    gap: 48px;
  }
}

.footer-logo-block {
  display: flex;
  align-items: flex-start;
}

.footer-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  text-decoration: none;
}

.chess-emblem {
  font-size: 32px;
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

.footer-links-grid {
  display: grid;
  grid-template-columns: repeat(1, minmax(0, 1fr));
  gap: 28px;
}

@media (min-width: 640px) {
  .footer-links-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.links-title {
  color: #ffffff;
  font-size: 15px;
  font-weight: 700;
  margin: 0 0 14px 0;
}

.links-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.footer-link {
  color: #989795;
  font-size: 13.5px;
  text-decoration: none;
  transition: color 0.2s ease;
}

.footer-link:hover {
  color: #81b64c;
}

.socials-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.social-button {
  display: flex;
  align-items: center;
  gap: 10px;
  background-color: #262421;
  border: 1px solid #3c3a37;
  border-radius: 8px;
  padding: 11px 14px;
  color: #bababa;
  font-size: 13.5px;
  font-weight: 600;
  text-decoration: none;
  transition: border-color 0.2s ease, color 0.2s ease, transform 0.2s ease;
}

.social-button:hover {
  border-color: #81b64c;
  color: #ffffff;
  transform: translateY(-2px);
}

.social-icon {
  font-size: 20px;
  color: #81b64c;
}

.footer-bottom-section {
  display: flex;
  flex-direction: column;
}

.project-description {
  color: #7a7875;
  font-size: 12.5px;
  line-height: 1.6;
  max-width: 760px;
  margin: 0 0 22px 0;
}

.copyright-divider {
  height: 1px;
  background-color: #312e2b;
  margin-bottom: 20px;
}

.copyright-text {
  color: #7a7875;
  font-size: 13px;
  text-align: center;
  margin: 0;
}
</style>