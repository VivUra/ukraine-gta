<template>
  <div class="chess-rooms-container">
    <div class="rooms-header">
      <h2 class="rooms-title">Ігрові зали <span class="accent">Chess.ua</span></h2>
      <p class="rooms-subtitle">Обери контроль часу та приєднуйся до партії</p>
    </div>

    <div class="rooms-grid">
      <div
        v-for="room in visibleRooms"
        :key="room.id"
        class="room-card"
        @click="$emit('select-mode', room)"
      >
        <div class="room-icon">{{ room.icon }}</div>

        <div class="room-info">
          <div class="room-top-row">
            <span class="room-name">{{ room.name }}</span>
            <span class="room-time">{{ room.timeControl }}</span>
          </div>

          <div class="room-progress-bar">
            <div
              class="progress-fill"
              :style="{ width: Math.min((room.online / room.max) * 100, 100) + '%' }"
            ></div>
          </div>

          <div class="room-online">
            <span class="status-dot"></span>
            <span class="online-count">{{ room.online }}</span>/{{ room.max }} гравців
          </div>
        </div>
      </div>
    </div>

    <button type="button" @click="isExpanded = !isExpanded" class="toggle-btn">
      {{ isExpanded ? 'Згорнути режими' : 'Показати всі режими гри' }}
    </button>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'

defineEmits(['select-mode'])

const rooms = ref([
  { id: 'bullet-1', icon: '⚡', name: 'Куля (Bullet)', timeControl: '1 + 0', online: 412, max: 600 },
  { id: 'blitz-3', icon: '🔥', name: 'Бліц (Blitz)', timeControl: '3 + 2', online: 538, max: 600 },
  { id: 'rapid-10', icon: '⏱️', name: 'Рапід (Rapid)', timeControl: '10 + 0', online: 476, max: 600 },
  { id: 'classical-30', icon: '♔', name: 'Класика', timeControl: '30 + 0', online: 194, max: 600 },
  { id: 'bot-arena', icon: '🤖', name: 'Гра проти бота', timeControl: 'Без ліміту', online: 285, max: 600 },
  { id: 'puzzles-rush', icon: '🧩', name: 'Тактичний штурм', timeControl: '3 хв', online: 219, max: 600 }
])

const isExpanded = ref(false)

const visibleRooms = computed(() => {
  return isExpanded.value ? rooms.value : rooms.value.slice(0, 4)
})
</script>

<style scoped>
.chess-rooms-container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 44px 24px;
  background-color: #1a1917;
  border-bottom: 1px solid #312e2b;
}

.rooms-header {
  margin-bottom: 24px;
}

.rooms-title {
  font-size: 26px;
  font-weight: 900;
  color: #ffffff;
  margin: 0 0 6px 0;
}

.rooms-title .accent {
  color: #81b64c;
}

.rooms-subtitle {
  margin: 0;
  font-size: 14px;
  color: #989795;
}

.rooms-grid {
  display: grid;
  grid-template-columns: repeat(1, 1fr);
  gap: 14px;
  margin-bottom: 18px;
}

@media (min-width: 600px) {
  .rooms-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (min-width: 1024px) {
  .rooms-grid {
    grid-template-columns: repeat(4, 1fr);
  }
}

.room-card {
  display: flex;
  align-items: center;
  background-color: #262421;
  border: 1px solid #3c3a37;
  border-radius: 10px;
  padding: 15px;
  color: #ffffff;
  cursor: pointer;
  transition: transform 0.2s ease, border-color 0.2s ease, background-color 0.2s ease;
}

.room-card:hover {
  transform: translateY(-2px);
  border-color: #81b64c;
  background-color: #2b2926;
}

.room-icon {
  background-color: #1a1917;
  border: 1px solid #3c3a37;
  color: #81b64c;
  font-weight: 800;
  font-size: 20px;
  width: 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  margin-right: 14px;
  flex-shrink: 0;
  transition: background-color 0.2s ease, color 0.2s ease;
}

.room-card:hover .room-icon {
  background-color: #81b64c;
  color: #ffffff;
  border-color: #81b64c;
}

.room-info {
  flex-grow: 1;
  min-width: 0;
}

.room-top-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.room-name {
  font-weight: 700;
  font-size: 14.5px;
  color: #ffffff;
}

.room-time {
  background-color: #1a1917;
  border: 1px solid #3c3a37;
  color: #81b64c;
  font-size: 11.5px;
  font-weight: 800;
  padding: 2px 7px;
  border-radius: 5px;
}

.room-progress-bar {
  background-color: #1a1917;
  height: 5px;
  border-radius: 3px;
  overflow: hidden;
  margin-bottom: 7px;
}

.progress-fill {
  background-color: #81b64c;
  height: 100%;
  border-radius: 3px;
}

.room-online {
  font-size: 12px;
  color: #989795;
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.status-dot {
  width: 6px;
  height: 6px;
  background-color: #81b64c;
  border-radius: 50%;
  margin-right: 6px;
  display: inline-block;
  box-shadow: 0 0 6px #81b64c;
}

.online-count {
  color: #e5e7eb;
  font-weight: 700;
}

.toggle-btn {
  width: 100%;
  background-color: #262421;
  border: 1px solid #3c3a37;
  color: #bababa;
  padding: 12px;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
  border-radius: 8px;
  transition: border-color 0.2s ease, color 0.2s ease, background-color 0.2s ease;
}

.toggle-btn:hover {
  background-color: #2b2926;
  border-color: #81b64c;
  color: #ffffff;
}

@media (max-width: 768px) {
  .chess-rooms-container {
    padding: 32px 16px;
  }

  .rooms-title {
    font-size: 22px;
  }
}
</style>