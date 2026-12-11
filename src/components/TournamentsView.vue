<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp
} from 'firebase/firestore'
import { db } from '../firebase.js'
import { currentUser } from '../utils/storage.js'
import { ROLES_HIERARCHY, getRoleLevel } from '../rolesConfig.js'

const emit = defineEmits(['open-profile', 'start-game'])

const tournaments = ref([])
const isLoading = ref(true)
const activeFilter = ref('all') // 'all' | 'live' | 'upcoming' | 'finished'
const selectedTournament = ref(null)

// Модальне вікно створення турніру (для Адміністратора і вище)
const showCreateModal = ref(false)
const isCreating = ref(false)
const createError = ref('')
const form = ref({
  title: '',
  timeControl: '5+0 Бліц',
  format: 'Арена (60 хв)',
  startsAtText: 'Сьогодні о 20:00',
  status: 'upcoming', // 'live' | 'upcoming' | 'finished'
  minElo: 0,
  maxElo: 3000,
  prize: 'Відзнака переможця + 50 Elo'
})

const isAdminOrHigher = computed(() => {
  if (!currentUser.value) return false
  const adminRole = ROLES_HIERARCHY.find((r) => r.id === 'admin')
  const adminLvl = adminRole ? adminRole.level : 10
  return getRoleLevel(currentUser.value) >= adminLvl
})

let unsubTournaments = null

onMounted(() => {
  const qTourn = query(collection(db, 'chess_tournaments'), orderBy('createdAt', 'desc'))
  unsubTournaments = onSnapshot(
    qTourn,
    (snap) => {
      tournaments.value = snap.docs.map((d) => ({
        id: d.id,
        ...d.data(),
        participants: Array.isArray(d.data().participants) ? d.data().participants : []
      }))
      if (selectedTournament.value) {
        const updated = tournaments.value.find((t) => t.id === selectedTournament.value.id)
        selectedTournament.value = updated || null
      }
      isLoading.value = false
    },
    () => {
      isLoading.value = false
    }
  )
})

onUnmounted(() => {
  if (unsubTournaments) unsubTournaments()
})

const filteredTournaments = computed(() => {
  if (activeFilter.value === 'all') return tournaments.value
  return tournaments.value.filter((t) => t.status === activeFilter.value)
})

const isUserJoined = (tournament) => {
  if (!currentUser.value) return false
  const myNick = currentUser.value.nickname?.toLowerCase()
  return (tournament.participants || []).some((p) => p.nickname?.toLowerCase() === myNick)
}

const sortedLeaderboard = (tournament) => {
  return [...(tournament.participants || [])].sort(
    (a, b) => (b.points || 0) - (a.points || 0) || (b.elo || 1200) - (a.elo || 1200)
  )
}

const toggleJoinTournament = async (tournament) => {
  if (!currentUser.value) {
    window.dispatchEvent(new CustomEvent('open-chess-auth', { detail: { tab: 'login' } }))
    return
  }

  const myNick = currentUser.value.nickname
  const myElo = Number(currentUser.value.elo ?? 1200)
  const list = [...(tournament.participants || [])]
  const existingIdx = list.findIndex((p) => p.nickname?.toLowerCase() === myNick.toLowerCase())

  if (existingIdx !== -1) {
    list.splice(existingIdx, 1)
  } else {
    if (tournament.minElo && myElo < Number(tournament.minElo)) {
      alert(`Для участі потрібен рейтинг від ${tournament.minElo} Elo (ваш: ${myElo}).`)
      return
    }
    if (tournament.maxElo && myElo > Number(tournament.maxElo)) {
      alert(`Максимальний рейтинг для цього турніру — ${tournament.maxElo} Elo.`)
      return
    }
    list.push({
      nickname: myNick,
      elo: myElo,
      points: 0,
      joinedAt: Date.now()
    })
  }

  await updateDoc(doc(db, 'chess_tournaments', tournament.id), {
    participants: list
  })
}

const handleCreateTournament = async () => {
  if (!form.value.title.trim() || isCreating.value) return
  isCreating.value = true
  createError.value = ''

  try {
    await addDoc(collection(db, 'chess_tournaments'), {
      title: form.value.title.trim(),
      timeControl: form.value.timeControl,
      format: form.value.format,
      startsAtText: form.value.startsAtText.trim() || 'Скоро',
      status: form.value.status,
      minElo: Number(form.value.minElo) || 0,
      maxElo: Number(form.value.maxElo) || 3000,
      prize: form.value.prize.trim(),
      organizer: currentUser.value?.nickname || 'Адміністрація Chess.ua',
      participants: currentUser.value
        ? [{ nickname: currentUser.value.nickname, elo: currentUser.value.elo ?? 1200, points: 0 }]
        : [],
      createdAt: serverTimestamp()
    })
    form.value.title = ''
    showCreateModal.value = false
  } catch (e) {
    createError.value = e?.message || 'Не вдалося створити турнір.'
  } finally {
    isCreating.value = false
  }
}

const changeTournamentStatus = async (tournament, newStatus) => {
  await updateDoc(doc(db, 'chess_tournaments', tournament.id), {
    status: newStatus
  })
}

const removeTournament = async (tournament) => {
  if (!confirm(`Видалити турнір «${tournament.title}»?`)) return
  await deleteDoc(doc(db, 'chess_tournaments', tournament.id))
  if (selectedTournament.value?.id === tournament.id) {
    selectedTournament.value = null
  }
}

const statusLabelMap = {
  live: '🔴 Триває зараз',
  upcoming: '🟢 Реєстрація відкрита',
  finished: '🏁 Завершено'
}
</script>

<template>
  <section class="tournaments-page">
    <div class="tournaments-container">
      <!-- Верхня шапка -->
      <header class="tourn-header">
        <div>
          <h1>🏆 Турніри Chess.ua</h1>
          <p class="tourn-subtitle">
            Офіційні бліц- та рапід-арени української шахової спільноти
          </p>
        </div>

        <div class="tourn-header-actions">
          <button
            v-if="isAdminOrHigher"
            type="button"
            class="btn-create-tourn"
            @click="showCreateModal = true"
          >
            + Створити турнір
          </button>
        </div>
      </header>

      <!-- Фільтри статусу -->
      <div class="tourn-filter-bar">
        <button
          type="button"
          :class="{ active: activeFilter === 'all' }"
          @click="activeFilter = 'all'"
        >
          Усі турніри ({{ tournaments.length }})
        </button>
        <button
          type="button"
          :class="{ active: activeFilter === 'live' }"
          @click="activeFilter = 'live'"
        >
          🔴 Активні
        </button>
        <button
          type="button"
          :class="{ active: activeFilter === 'upcoming' }"
          @click="activeFilter = 'upcoming'"
        >
          🟢 Майбутні
        </button>
        <button
          type="button"
          :class="{ active: activeFilter === 'finished' }"
          @click="activeFilter = 'finished'"
        >
          🏁 Завершені
        </button>
      </div>

      <!-- Сітка карток турнірів -->
      <div v-if="isLoading" class="tourn-empty-box">
        Завантаження списку турнірів...
      </div>

      <div v-else-if="filteredTournaments.length === 0" class="tourn-empty-box">
        <span class="empty-trophy">🏆</span>
        <h3>У цій категорії поки немає турнірів</h3>
        <p>
          {{
            isAdminOrHigher
              ? 'Натисніть «+ Створити турнір», щоб запустити перше змагання на платформі.'
              : 'Слідкуйте за оголошеннями адміністрації — найближчий турнір з’явиться тут.'
          }}
        </p>
      </div>

      <div v-else class="tourn-cards-grid">
        <article
          v-for="t in filteredTournaments"
          :key="t.id"
          class="tourn-card"
          :class="{ 'is-live': t.status === 'live' }"
        >
          <div class="tourn-card-top">
            <span class="status-pill" :class="t.status">
              {{ statusLabelMap[t.status] || statusLabelMap.upcoming }}
            </span>
            <span class="time-pill">⚡ {{ t.timeControl }}</span>
          </div>

          <h2 class="tourn-title" @click="selectedTournament = t">{{ t.title }}</h2>

          <div class="tourn-meta-grid">
            <div class="meta-item">
              <span>Формат</span>
              <strong>{{ t.format }}</strong>
            </div>
            <div class="meta-item">
              <span>Старт</span>
              <strong>{{ t.startsAtText }}</strong>
            </div>
            <div class="meta-item">
              <span>Учасників</span>
              <strong>👥 {{ t.participants.length }}</strong>
            </div>
            <div class="meta-item">
              <span>Рейтинг Elo</span>
              <strong>
                {{ t.minElo > 0 || t.maxElo < 3000 ? `${t.minElo}–${t.maxElo}` : 'Без обмежень' }}
              </strong>
            </div>
          </div>

          <div v-if="t.prize" class="tourn-prize-row">
            🎁 <span>{{ t.prize }}</span>
          </div>

          <!-- Топ-3 учасники -->
          <div v-if="t.participants.length > 0" class="mini-standings">
            <div
              v-for="(p, idx) in sortedLeaderboard(t).slice(0, 3)"
              :key="p.nickname"
              class="mini-standing-row"
            >
              <span class="rank-badge">#{{ idx + 1 }}</span>
              <button
                type="button"
                class="player-nick-link"
                @click="emit('open-profile', p.nickname)"
              >
                {{ p.nickname }}
              </button>
              <span class="player-elo-muted">({{ p.elo }})</span>
              <strong class="player-pts">{{ p.points || 0 }} оч.</strong>
            </div>
          </div>

          <!-- Кнопки дій -->
          <div class="tourn-card-footer">
            <button
              type="button"
              class="btn-details"
              @click="selectedTournament = t"
            >
              Таблиця ({{ t.participants.length }})
            </button>

            <button
              v-if="t.status === 'live' && isUserJoined(t)"
              type="button"
              class="btn-play-now"
              @click="emit('start-game')"
            >
              ⚔️ Грати зараз
            </button>

            <button
              v-else-if="t.status !== 'finished'"
              type="button"
              :class="isUserJoined(t) ? 'btn-leave' : 'btn-join'"
              @click="toggleJoinTournament(t)"
            >
              {{ isUserJoined(t) ? '✓ Ви зареєстровані (Вийти)' : 'Взяти участь' }}
            </button>
          </div>

          <!-- Панель керування для Адміністратора -->
          <div v-if="isAdminOrHigher" class="admin-tourn-controls">
            <button
              v-if="t.status !== 'live'"
              type="button"
              @click="changeTournamentStatus(t, 'live')"
            >
              Запустити
            </button>
            <button
              v-if="t.status !== 'finished'"
              type="button"
              @click="changeTournamentStatus(t, 'finished')"
            >
              Завершити
            </button>
            <button
              type="button"
              class="danger"
              @click="removeTournament(t)"
            >
              Видалити
            </button>
          </div>
        </article>
      </div>
    </div>

    <!-- Модальне вікно турнірної таблиці -->
    <Teleport to="body">
      <div
        v-if="selectedTournament"
        class="modal-backdrop"
        @click.self="selectedTournament = null"
      >
        <div class="modal-box">
          <div class="modal-head">
            <div>
              <h3>🏆 {{ selectedTournament.title }}</h3>
              <small>
                {{ selectedTournament.timeControl }} • {{ selectedTournament.format }} • Організатор:
                {{ selectedTournament.organizer }}
              </small>
            </div>
            <button type="button" class="close-btn" @click="selectedTournament = null">✕</button>
          </div>

          <div v-if="selectedTournament.participants.length === 0" class="modal-empty">
            Поки що ніхто не зареєструвався. Станьте першим учасником!
          </div>

          <div v-else class="standings-table-wrap">
            <table class="standings-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Гравець</th>
                  <th>Рейтинг Elo</th>
                  <th>Очки</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(p, idx) in sortedLeaderboard(selectedTournament)"
                  :key="p.nickname"
                >
                  <td>{{ idx + 1 }}</td>
                  <td>
                    <button
                      type="button"
                      class="player-nick-link"
                      @click="
                        selectedTournament = null;
                        emit('open-profile', p.nickname)
                      "
                    >
                      {{ p.nickname }}
                    </button>
                  </td>
                  <td>{{ p.elo }}</td>
                  <td><strong>{{ p.points || 0 }}</strong></td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="modal-footer">
            <button
              v-if="selectedTournament.status !== 'finished'"
              type="button"
              :class="isUserJoined(selectedTournament) ? 'btn-leave' : 'btn-join'"
              @click="toggleJoinTournament(selectedTournament)"
            >
              {{ isUserJoined(selectedTournament) ? 'Скасувати участь' : 'Зареєструватися у турнір' }}
            </button>
          </div>
        </div>
      </div>

      <!-- Модальне вікно створення турніру -->
      <div
        v-if="showCreateModal"
        class="modal-backdrop"
        @click.self="showCreateModal = false"
      >
        <div class="modal-box">
          <div class="modal-head">
            <h3>🏆 Новий турнір Chess.ua</h3>
            <button type="button" class="close-btn" @click="showCreateModal = false">✕</button>
          </div>

          <form class="create-form" @submit.prevent="handleCreateTournament">
            <label>
              Назва турніру
              <input
                v-model="form.title"
                type="text"
                placeholder="Наприклад: Вечірній Бліц Кубок України"
                required
              />
            </label>

            <div class="form-row-2">
              <label>
                Контроль часу
                <select v-model="form.timeControl">
                  <option>1+0 Куля</option>
                  <option>3+0 Бліц</option>
                  <option>3+2 Бліц</option>
                  <option>5+0 Бліц</option>
                  <option>10+0 Рапід</option>
                  <option>15+10 Рапід</option>
                </select>
              </label>

              <label>
                Формат
                <select v-model="form.format">
                  <option>Арена (60 хв)</option>
                  <option>Арена (90 хв)</option>
                  <option>Швейцарка (7 турів)</option>
                  <option>Олімпійська система</option>
                </select>
              </label>
            </div>

            <div class="form-row-2">
              <label>
                Час старту
                <input v-model="form.startsAtText" type="text" placeholder="Сьогодні о 20:00" />
              </label>

              <label>
                Статус
                <select v-model="form.status">
                  <option value="upcoming">Реєстрація відкрита</option>
                  <option value="live">Триває зараз</option>
                  <option value="finished">Завершено</option>
                </select>
              </label>
            </div>

            <div class="form-row-2">
              <label>
                Мін. Elo
                <input v-model.number="form.minElo" type="number" min="0" max="3000" />
              </label>
              <label>
                Макс. Elo
                <input v-model.number="form.maxElo" type="number" min="100" max="3500" />
              </label>
            </div>

            <label>
              Приз / нагорода
              <input v-model="form.prize" type="text" />
            </label>

            <div v-if="createError" class="form-error">{{ createError }}</div>

            <div class="modal-footer">
              <button type="button" class="btn-details" @click="showCreateModal = false">
                Скасувати
              </button>
              <button type="submit" class="btn-join" :disabled="isCreating">
                {{ isCreating ? 'Створення...' : 'Опублікувати турнір' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.tournaments-page {
  background: #161512;
  color: #e5e7eb;
  min-height: calc(100vh - 54px);
  padding: 24px 24px 48px;
}

.tournaments-container {
  max-width: 1140px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.tourn-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.tourn-header h1 {
  margin: 0;
  font-size: 26px;
  font-weight: 900;
  color: #ffffff;
}

.tourn-subtitle {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: #989795;
}

.btn-create-tourn {
  background: #81b64c;
  color: #ffffff;
  border: none;
  border-radius: 7px;
  padding: 10px 16px;
  font-size: 13.5px;
  font-weight: 800;
  cursor: pointer;
}

.btn-create-tourn:hover {
  background: #95bb4a;
}

.tourn-filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tourn-filter-bar button {
  background: #262421;
  border: 1px solid #363431;
  color: #cfcdc9;
  border-radius: 7px;
  padding: 7px 14px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.tourn-filter-bar button.active {
  background: #81b64c;
  border-color: #81b64c;
  color: #ffffff;
}

.tourn-empty-box {
  background: #262421;
  border: 1px solid #363431;
  border-radius: 10px;
  padding: 44px 20px;
  text-align: center;
  color: #989795;
}

.empty-trophy {
  font-size: 42px;
  display: block;
  margin-bottom: 10px;
}

.tourn-empty-box h3 {
  margin: 0 0 6px;
  color: #ffffff;
}

.tourn-cards-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
}

.tourn-card {
  background: #262421;
  border: 1px solid #363431;
  border-radius: 10px;
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.tourn-card.is-live {
  border-color: #81b64c;
  box-shadow: 0 0 0 1px rgba(129, 182, 76, 0.25);
}

.tourn-card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.status-pill {
  font-size: 11.5px;
  font-weight: 800;
  padding: 3px 9px;
  border-radius: 999px;
  background: #1b1917;
}

.status-pill.live {
  color: #f87171;
  border: 1px solid rgba(248, 113, 113, 0.35);
}

.status-pill.upcoming {
  color: #a3e635;
  border: 1px solid rgba(163, 230, 53, 0.35);
}

.status-pill.finished {
  color: #9ca3af;
}

.time-pill {
  background: #312e2b;
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  padding: 3px 9px;
  border-radius: 5px;
}

.tourn-title {
  margin: 0;
  font-size: 18px;
  font-weight: 900;
  color: #ffffff;
  cursor: pointer;
}

.tourn-title:hover {
  color: #81b64c;
}

.tourn-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
  background: #1d1b19;
  border-radius: 7px;
  padding: 10px 12px;
}

.meta-item {
  display: flex;
  flex-direction: column;
}

.meta-item span {
  font-size: 11px;
  color: #8c8a87;
}

.meta-item strong {
  font-size: 13px;
  color: #ffffff;
}

.tourn-prize-row {
  font-size: 12.5px;
  color: #fbbf24;
  font-weight: 700;
}

.mini-standings {
  display: flex;
  flex-direction: column;
  gap: 4px;
  border-top: 1px solid #33302c;
  padding-top: 8px;
}

.mini-standing-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
}

.rank-badge {
  color: #81b64c;
  font-weight: 800;
  width: 24px;
}

.player-nick-link {
  background: transparent;
  border: none;
  padding: 0;
  color: #ffffff;
  font-weight: 700;
  cursor: pointer;
}

.player-nick-link:hover {
  text-decoration: underline;
  color: #81b64c;
}

.player-elo-muted {
  color: #8c8a87;
  font-size: 11.5px;
}

.player-pts {
  margin-left: auto;
  color: #dcdad7;
}

.tourn-card-footer {
  display: flex;
  gap: 8px;
  margin-top: auto;
}

.btn-details {
  background: #312e2b;
  border: 1px solid #45423e;
  color: #e5e7eb;
  border-radius: 6px;
  padding: 8px 12px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.btn-details:hover {
  background: #3d3935;
}

.btn-join,
.btn-play-now {
  flex: 1;
  background: #81b64c;
  border: none;
  color: #ffffff;
  border-radius: 6px;
  padding: 8px 12px;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
}

.btn-join:hover,
.btn-play-now:hover {
  background: #95bb4a;
}

.btn-leave {
  flex: 1;
  background: rgba(129, 182, 76, 0.16);
  border: 1px solid #81b64c;
  color: #d9f99d;
  border-radius: 6px;
  padding: 8px 12px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.admin-tourn-controls {
  display: flex;
  gap: 6px;
  border-top: 1px dashed #3a3733;
  padding-top: 8px;
}

.admin-tourn-controls button {
  background: #1c1a18;
  border: 1px solid #3c3a37;
  color: #cfcdc9;
  font-size: 11.5px;
  padding: 4px 8px;
  border-radius: 4px;
  cursor: pointer;
}

.admin-tourn-controls button.danger {
  color: #f87171;
  margin-left: auto;
}

/* Модальні вікна */
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.78);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 3500;
  padding: 16px;
}

.modal-box {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 10px;
  width: 100%;
  max-width: 520px;
  padding: 18px 20px;
  color: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.modal-head h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 900;
}

.modal-head small {
  color: #989795;
  font-size: 12px;
}

.close-btn {
  background: transparent;
  border: none;
  color: #989795;
  font-size: 18px;
  cursor: pointer;
}

.modal-empty {
  text-align: center;
  padding: 24px 0;
  color: #989795;
  font-size: 13.5px;
}

.standings-table-wrap {
  max-height: 320px;
  overflow-y: auto;
}

.standings-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.standings-table th,
.standings-table td {
  padding: 8px 10px;
  text-align: left;
  border-bottom: 1px solid #33302c;
}

.standings-table th {
  color: #989795;
  font-size: 11.5px;
}

.create-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.create-form label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12.5px;
  font-weight: 700;
  color: #cfcdc9;
}

.create-form input,
.create-form select {
  background: #181715;
  border: 1px solid #3c3a37;
  border-radius: 6px;
  padding: 8px 10px;
  color: #ffffff;
  font-size: 13.5px;
  outline: none;
}

.form-row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.form-error {
  color: #f87171;
  font-size: 12.5px;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

@media (max-width: 820px) {
  .tourn-cards-grid {
    grid-template-columns: 1fr;
  }
}
</style>