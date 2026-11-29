<template>
  <section class="system-requirements">
    <div class="container">
      <div class="accordion-header" @click="toggleAccordion" :class="{ 'is-open': isOpen }">
        <div class="header-left">
          <div class="requirements-badge">
            <Icon icon="mdi:chess-king" class="badge-icon" />
          </div>
          <h2 class="header-title">Технічні вимоги та правила Chess.ua</h2>
        </div>
        <button type="button" class="toggle-btn" aria-label="Розгорнути або згорнути">
          <Icon :icon="isOpen ? 'mdi:minus' : 'mdi:plus'" />
        </button>
      </div>

      <div class="accordion-content" :class="{ show: isOpen }">
        <div class="requirements-grid">
          <!-- ЛІВА КАРТКА: ПІДТРИМКА ПРИСТРОЇВ -->
          <div class="req-card">
            <div class="card-top">
              <span class="type-badge web">WEB</span>
              <h3 class="card-title">Підтримка пристроїв</h3>
            </div>
            <ul class="specs-list">
              <li v-for="(spec, index) in deviceSpecs" :key="index" class="spec-item">
                <Icon icon="ph:check-circle-fill" class="check-icon" />
                <div class="spec-text">
                  <span class="label">{{ spec.label }}</span>
                  <span class="value" v-html="spec.value"></span>
                </div>
              </li>
            </ul>
          </div>

          <!-- ПРАВА КАРТКА: ПРАВИЛА ТА РЕЙТИНГ -->
          <div class="req-card">
            <div class="card-top">
              <span class="type-badge fair">FAIR PLAY</span>
              <h3 class="card-title">Правила та рейтинг Elo</h3>
            </div>
            <ul class="specs-list">
              <li v-for="(rule, index) in platformRules" :key="index" class="spec-item">
                <Icon icon="ph:check-circle-fill" class="check-icon" />
                <div class="spec-text">
                  <span class="label">{{ rule.label }}</span>
                  <span class="value" v-html="rule.value"></span>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref } from 'vue'
import { Icon } from '@iconify/vue'

const isOpen = ref(false)

const toggleAccordion = () => {
  isOpen.value = !isOpen.value
}

const deviceSpecs = ref([
  { label: 'Платформи', value: '<strong>Windows, macOS, Linux, Android, iOS</strong>' },
  { label: 'Браузери', value: '<strong>Chrome, Safari, Firefox, Edge, Opera</strong>' },
  { label: 'Встановлення', value: '<strong>Не потрібне (гра прямо в браузері)</strong>' },
  { label: 'Інтернет-з’єднання', value: '<strong>Від 1 Мбіт/с (стабільний пінг)</strong>' },
  { label: 'Екран', value: '<strong>Адаптивна шахівниця під будь-який дисплей</strong>' }
])

const platformRules = ref([
  { label: 'Стартовий рейтинг', value: '<strong>1200 Elo для нових гравців</strong>' },
  { label: 'Нарахування очок', value: '<strong>Перемога у партії або задачі підвищує Elo</strong>' },
  { label: 'Чесна гра (Fair Play)', value: '<strong>Заборонено використання шахових рушіїв під час гри</strong>' },
  { label: 'Збереження прогресу', value: '<strong>Автоматична синхронізація у хмарі</strong>' },
  { label: 'Вартість участі', value: '<strong>Повністю безкоштовно</strong>' }
])
</script>

<style scoped>
.system-requirements {
  background-color: #1a1917;
  color: #ffffff;
  padding: 40px 0;
  border-bottom: 1px solid #312e2b;
}

.container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 24px;
}

.accordion-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background-color: #262421;
  border: 1px solid #3c3a37;
  padding: 18px 24px;
  border-radius: 10px;
  cursor: pointer;
  user-select: none;
  transition: background-color 0.25s ease, border-color 0.25s ease;
}

.accordion-header:hover {
  background-color: #2b2926;
  border-color: #81b64c;
}

.accordion-header.is-open {
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
  border-bottom: 1px solid #312e2b;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 14px;
}

.requirements-badge {
  background: #81b64c;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.badge-icon {
  font-size: 19px;
  color: #ffffff;
}

.header-title {
  font-size: 17px;
  font-weight: 800;
  letter-spacing: 0.2px;
  margin: 0;
}

.toggle-btn {
  background: #312e2b;
  border: 1px solid #3c3a37;
  color: #bababa;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  cursor: pointer;
  flex-shrink: 0;
  transition: all 0.2s ease;
}

.accordion-header:hover .toggle-btn {
  color: #ffffff;
  border-color: #81b64c;
}

.accordion-content {
  max-height: 0;
  overflow: hidden;
  opacity: 0;
  transition: max-height 0.4s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.3s ease;
  background-color: #262421;
  border: 1px solid #3c3a37;
  border-top: none;
  border-bottom-left-radius: 10px;
  border-bottom-right-radius: 10px;
}

.accordion-content.show {
  max-height: 1200px;
  opacity: 1;
  padding: 26px;
}

.requirements-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
}

.req-card {
  background-color: #1e1d1a;
  border: 1px solid #312e2b;
  border-radius: 10px;
  padding: 20px;
}

.card-top {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
}

.type-badge {
  font-size: 10.5px;
  font-weight: 800;
  padding: 3px 8px;
  border-radius: 5px;
  color: #ffffff;
}

.type-badge.web {
  background: #312e2b;
  border: 1px solid #81b64c;
  color: #81b64c;
}

.type-badge.fair {
  background: #81b64c;
  color: #ffffff;
}

.card-title {
  font-size: 18px;
  font-weight: 800;
  margin: 0;
}

.specs-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
}

.spec-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 0;
  border-bottom: 1px solid #312e2b;
}

.spec-item:last-child {
  border-bottom: none;
}

.check-icon {
  color: #81b64c;
  font-size: 18px;
  flex-shrink: 0;
}

.spec-text {
  display: flex;
  justify-content: space-between;
  width: 100%;
  font-size: 13.5px;
  gap: 12px;
}

.label {
  color: #989795;
}

.value {
  color: #ffffff;
  text-align: right;
}

@media (max-width: 992px) {
  .container {
    padding: 0 16px;
  }

  .accordion-header {
    padding: 15px 18px;
  }

  .header-title {
    font-size: 15px;
  }

  .requirements-grid {
    grid-template-columns: 1fr;
    gap: 18px;
  }

  .accordion-content.show {
    padding: 18px;
  }

  .spec-text {
    flex-direction: column;
    align-items: flex-start;
    gap: 3px;
  }

  .value {
    text-align: left;
  }
}
</style>