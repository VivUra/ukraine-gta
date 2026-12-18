<template>
    <div class="logs-panel">
      <div class="logs-header">
        <div>
          <h2>Журнал дій адміністрації</h2>
          <p class="logs-subtitle">Усі записи автоматично видаляються через 30 днів</p>
        </div>
  
        <button type="button" class="btn-refresh" @click="loadLogs" :disabled="loading">
          <Icon icon="mdi:refresh" /> {{ loading ? 'Оновлення...' : 'Оновити' }}
        </button>
      </div>
  
      <div class="logs-filters">
        <button
          v-for="f in filters"
          :key="f.id"
          type="button"
          class="filter-chip"
          :class="{ active: activeFilter === f.id }"
          @click="activeFilter = f.id"
        >
          {{ f.label }}
        </button>
      </div>
  
      <div v-if="loading" class="logs-empty">Завантаження логів...</div>
  
      <div v-else-if="filteredLogs.length === 0" class="logs-empty">
        У цій категорії поки що немає записів за останні 30 днів.
      </div>
  
      <div v-else class="logs-list">
        <div v-for="log in filteredLogs" :key="log.id" class="log-row">
          <div class="log-badge" :class="`badge-${log.actionType}`">
            {{ getActionLabel(log.actionType) }}
          </div>
  
          <div class="log-main">
            <div class="log-text">
              <strong>{{ log.actorNickname }}</strong>
              <span v-if="log.target" class="log-target"> → {{ log.target }}</span>
            </div>
            <div v-if="log.details" class="log-details">{{ log.details }}</div>
          </div>
  
          <div class="log-date">{{ formatDate(log.createdAtMs) }}</div>
        </div>
      </div>
    </div>
  </template>
  
  <script setup>
  import { ref, computed, onMounted } from 'vue'
  import { Icon } from '@iconify/vue'
  import { fetchAdminLogs } from '../utils/adminLogger.js'
  
  const logs = ref([])
  const loading = ref(false)
  const activeFilter = ref('all')
  
  const filters = [
    { id: 'all', label: 'Усі' },
    { id: 'role', label: 'Ролі' },
    { id: 'punishment', label: 'Покарання' },
    { id: 'tournament', label: 'Турніри' },
    { id: 'broadcast', label: 'Розсилки' }
  ]
  
  const loadLogs = async () => {
    loading.value = true
    try {
      logs.value = await fetchAdminLogs(200)
    } finally {
      loading.value = false
    }
  }
  
  onMounted(loadLogs)
  
  const filteredLogs = computed(() => {
    if (activeFilter.value === 'all') return logs.value
    return logs.value.filter((l) => l.actionType === activeFilter.value)
  })
  
  const getActionLabel = (type) => {
    const map = {
      role: 'Роль',
      punishment: 'Покарання',
      tournament: 'Турнір',
      broadcast: 'Розсилка'
    }
    return map[type] || 'Дія'
  }
  
  const formatDate = (ms) => {
    if (!ms) return ''
    return new Date(ms).toLocaleString('uk-UA', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }
  </script>
  
  <style scoped>
  .logs-panel {
    background: #262421;
    border: 1px solid #3c3a37;
    border-radius: 10px;
    padding: 18px;
    color: #ffffff;
  }
  
  .logs-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 14px;
  }
  
  .logs-header h2 {
    margin: 0;
    font-size: 19px;
    font-weight: 800;
  }
  
  .logs-subtitle {
    margin: 4px 0 0;
    font-size: 12.5px;
    color: #989795;
  }
  
  .btn-refresh {
    background: #312e2b;
    border: 1px solid #45423e;
    color: #e5e7eb;
    padding: 8px 13px;
    border-radius: 7px;
    font-size: 13px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
  }
  
  .btn-refresh:hover {
    border-color: #81b64c;
  }
  
  .logs-filters {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 14px;
  }
  
  .filter-chip {
    background: #1e1d1a;
    border: 1px solid #3c3a37;
    color: #bababa;
    padding: 6px 12px;
    border-radius: 999px;
    font-size: 12.5px;
    font-weight: 700;
    cursor: pointer;
  }
  
  .filter-chip.active {
    background: #81b64c;
    border-color: #81b64c;
    color: #ffffff;
  }
  
  .logs-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  
  .log-row {
    display: flex;
    align-items: center;
    gap: 12px;
    background: #1e1d1a;
    border: 1px solid #312e2b;
    border-radius: 8px;
    padding: 10px 12px;
    flex-wrap: wrap;
  }
  
  .log-badge {
    font-size: 11px;
    font-weight: 800;
    padding: 3px 8px;
    border-radius: 5px;
    min-width: 82px;
    text-align: center;
  }
  
  .badge-role { background: rgba(37, 99, 235, 0.25); color: #93c5fd; }
  .badge-punishment { background: rgba(220, 38, 38, 0.25); color: #fca5a5; }
  .badge-tournament { background: rgba(129, 182, 76, 0.25); color: #bef264; }
  .badge-broadcast { background: rgba(245, 158, 11, 0.25); color: #fde68a; }
  
  .log-main {
    flex: 1;
    min-width: 200px;
  }
  
  .log-text {
    font-size: 13.5px;
  }
  
  .log-target {
    color: #81b64c;
    font-weight: 700;
  }
  
  .log-details {
    font-size: 12.5px;
    color: #bababa;
    margin-top: 2px;
  }
  
  .log-date {
    font-size: 11.5px;
    color: #989795;
    white-space: nowrap;
  }
  
  .logs-empty {
    text-align: center;
    padding: 28px;
    color: #989795;
    font-size: 13.5px;
  }
  </style>