<script setup>
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { Chess } from 'chess.js'
import { Icon } from '@iconify/vue'
import { collection, query, where, onSnapshot, orderBy, limit } from 'firebase/firestore'
import { db } from '../firebase.js'
import { currentUser } from '../utils/storage.js'
import { getLocalSavedGames } from '../utils/gameHistoryStorage.js'
import ChessBoardWidget from './ChessBoardWidget.vue'

const emit = defineEmits(['open-profile', 'start-game', 'open-bots'])

const savedRaw = localStorage.getItem('chess_ua_board_settings_v2')
const settings = reactive({
  pieceStyle: 'neo',
  boardTheme: 'green',
  showCoordinates: 'inside',
  highlightLastMove: true,
  soundEnabled: true,
  ...(savedRaw ? JSON.parse(savedRaw) : {})
})

const BOARD_THEMES = {
  green: { light: '#ebecd0', dark: '#739552' },
  icy: { light: '#dae9f4', dark: '#7395b5' },
  wood: { light: '#e8cfa6', dark: '#a66d4f' },
  blue: { light: '#dee3e6', dark: '#4b7399' },
  purple: { light: '#e2d9f3', dark: '#7b61a8' }
}
const activeBoardTheme = computed(() => BOARD_THEMES[settings.boardTheme] || BOARD_THEMES.green)

const activeCategory = ref('all') // 'all' | 'online' | 'bot' | 'tournament' | 'friend'
const searchQuery = ref('')
const isLoading = ref(true)

const onlineGamesRaw = ref([])
const savedHistoryRaw = ref([])
const localGamesRaw = ref(getLocalSavedGames())

let unsubOnline = null
let unsubSaved = null

const myNick = computed(() => currentUser.value?.nickname?.trim() || '')
const myNickLower = computed(() => myNick.value.toLowerCase())

onMounted(() => {
  const qOnline = query(
    collection(db, 'chess_online_games'),
    where('status', '==', 'finished'),
    limit(150)
  )
  unsubOnline = onSnapshot(
    qOnline,
    (snap) => {
      onlineGamesRaw.value = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      isLoading.value = false
    },
    () => {
      isLoading.value = false
    }
  )

  const qSaved = query(
    collection(db, 'chess_game_history'),
    orderBy('createdAtMs', 'desc'),
    limit(150)
  )
  unsubSaved = onSnapshot(
    qSaved,
    (snap) => {
      savedHistoryRaw.value = snap.docs.map((d) => ({ docId: d.id, ...d.data() }))
    },
    () => {}
  )
})

onUnmounted(() => {
  if (unsubOnline) unsubOnline()
  if (unsubSaved) unsubSaved()
})

const normalizeGameRecord = (raw, source) => {
  const wNick = raw.white?.nick || 'Білі'
  const bNick = raw.black?.nick || 'Чорні'
  const wLower = wNick.trim().toLowerCase()
  const bLower = bNick.trim().toLowerCase()

  let category = raw.category || 'online'
  if (raw.tournamentId || raw.tournamentTitle) {
    category = 'tournament'
  } else if (raw.isFriendChallenge || raw.challengeType === 'friend') {
    category = 'friend'
  } else if (
    raw.isBot ||
    wLower.includes('бот') ||
    bLower.includes('бот') ||
    wLower.startsWith('bot ') ||
    bLower.startsWith('bot ')
  ) {
    category = 'bot'
  }

  const createdMs =
    raw.createdAtMs ||
    (raw.createdAt?.toMillis ? raw.createdAt.toMillis() : Date.now())

  const tc =
    raw.timeControl ||
    (raw.minutes !== undefined ? `${raw.minutes}+${raw.increment ?? 0}` : 'Без часу')

  return {
    id: raw.id || raw.docId || `${source}-${createdMs}`,
    category,
    tournamentTitle: raw.tournamentTitle || '',
    white: {
      nick: wNick,
      elo: raw.white?.elo ?? 1200
    },
    black: {
      nick: bNick,
      elo: raw.black?.elo ?? 1200
    },
    winner: raw.winner || 'draw',
    winReason: raw.winReason || 'Партію завершено',
    timeControl: tc,
    rated: raw.rated !== false,
    history: Array.isArray(raw.history) ? raw.history : Array.isArray(raw.moves) ? raw.moves : [],
    finalFen: raw.finalFen || raw.fen || '',
    createdAtMs: createdMs
  }
}

const allMyGames = computed(() => {
  const map = new Map()

  for (const g of onlineGamesRaw.value) {
    const norm = normalizeGameRecord(g, 'online')
    map.set(norm.id, norm)
  }
  for (const g of savedHistoryRaw.value) {
    const norm = normalizeGameRecord(g, 'saved')
    if (!map.has(norm.id)) map.set(norm.id, norm)
  }
  for (const g of localGamesRaw.value) {
    const norm = normalizeGameRecord(g, 'local')
    if (!map.has(norm.id)) map.set(norm.id, norm)
  }

  let list = Array.from(map.values())

  // Показуємо партії поточного користувача (або всі останні, якщо гість)
  if (myNickLower.value) {
    list = list.filter(
      (g) =>
        g.white.nick.trim().toLowerCase() === myNickLower.value ||
        g.black.nick.trim().toLowerCase() === myNickLower.value
    )
  }

  return list.sort((a, b) => b.createdAtMs - a.createdAtMs)
})

const getMyOutcome = (game) => {
  if (game.winner === 'draw') return 'draw'
  const amWhite = game.white.nick.trim().toLowerCase() === myNickLower.value
  const amBlack = game.black.nick.trim().toLowerCase() === myNickLower.value
  if (!amWhite && !amBlack) {
    return game.winner === 'w' ? 'win' : 'loss'
  }
  if ((amWhite && game.winner === 'w') || (amBlack && game.winner === 'b')) return 'win'
  return 'loss'
}

const statsSummary = computed(() => {
  let wins = 0
  let losses = 0
  let draws = 0
  for (const g of allMyGames.value) {
    const out = getMyOutcome(g)
    if (out === 'win') wins++
    else if (out === 'loss') losses++
    else draws++
  }
  return { total: allMyGames.value.length, wins, losses, draws }
})

const filteredGames = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return allMyGames.value.filter((g) => {
    if (activeCategory.value !== 'all' && g.category !== activeCategory.value) return false
    if (q) {
      const matchWhite = g.white.nick.toLowerCase().includes(q)
      const matchBlack = g.black.nick.toLowerCase().includes(q)
      const matchTourn = g.tournamentTitle.toLowerCase().includes(q)
      if (!matchWhite && !matchBlack && !matchTourn) return false
    }
    return true
  })
})

const categoryBadgeMap = {
  online: { label: '⚡ Онлайн гра', cls: 'cat-online' },
  bot: { label: '🤖 Проти бота', cls: 'cat-bot' },
  tournament: { label: '🏆 Турнірна', cls: 'cat-tourn' },
  friend: { label: '🤝 Виклик другу', cls: 'cat-friend' }
}

const formatDateTime = (ms) => {
  if (!ms) return ''
  const d = new Date(ms)
  return d.toLocaleString('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

// МОДАЛЬНИЙ ПЕРЕГЛЯДАЧ ХОДІВ ПАРТІЇ
const inspectedGame = ref(null)
const replayStep = ref(0)
const replayFlipped = ref(false)
const copyPgnToast = ref(false)

const replayStates = computed(() => {
  if (!inspectedGame.value) return []
  const ch = new Chess()
  const states = [{ fen: ch.fen(), lastMove: [] }]
  for (const san of inspectedGame.value.history || []) {
    try {
      const m = ch.move(san)
      if (m) {
        states.push({ fen: ch.fen(), lastMove: [m.from, m.to] })
      }
    } catch {
      break
    }
  }
  if (states.length === 1 && inspectedGame.value.finalFen) {
    states.push({ fen: inspectedGame.value.finalFen, lastMove: [] })
  }
  return states
})

const currentReplayState = computed(() => {
  return replayStates.value[replayStep.value] || { fen: new Chess().fen(), lastMove: [] }
})

const replayMovePairs = computed(() => {
  if (!inspectedGame.value) return []
  const hist = inspectedGame.value.history || []
  const pairs = []
  for (let i = 0; i < hist.length; i += 2) {
    pairs.push({
      num: Math.floor(i / 2) + 1,
      white: hist[i],
      whiteIdx: i + 1,
      black: hist[i + 1] || '',
      blackIdx: i + 2
    })
  }
  return pairs
})

const openReplayModal = (game) => {
  inspectedGame.value = game
  replayFlipped.value =
    game.black.nick.trim().toLowerCase() === myNickLower.value
  replayStep.value = Math.max(0, (game.history || []).length)
}

const copyGamePgn = async () => {
  if (!inspectedGame.value) return
  const g = inspectedGame.value
  const ch = new Chess()
  for (const san of g.history || []) {
    try {
      ch.move(san)
    } catch {}
  }
  const pgnText = `[Event "${g.tournamentTitle || categoryBadgeMap[g.category]?.label || 'Chess.ua'}"]\n[White "${g.white.nick}"]\n[Black "${g.black.nick}"]\n[Result "${g.winner === 'w' ? '1-0' : g.winner === 'b' ? '0-1' : '1/2-1/2'}"]\n\n${ch.pgn()}`
  try {
    await navigator.clipboard.writeText(pgnText)
    copyPgnToast.value = true
    setTimeout(() => (copyPgnToast.value = false), 2200)
  } catch {}
}
</script>

<template>
  <section class="history-page">
    <div class="history-container">
      <header class="history-header">
        <div>
          <h1>📜 Історія партій</h1>
          <p class="history-subtitle">
            Архів усіх ваших ігор: онлайн-матчі, партії з ботами, турнірні тури та виклики друзям
          </p>
        </div>

        <div class="stats-pills">
          <div class="stat-box">
            <span>Усього</span>
            <strong>{{ statsSummary.total }}</strong>
          </div>
          <div class="stat-box win">
            <span>Перемоги</span>
            <strong>{{ statsSummary.wins }}</strong>
          </div>
          <div class="stat-box draw">
            <span>Нічиї</span>
            <strong>{{ statsSummary.draws }}</strong>
          </div>
          <div class="stat-box loss">
            <span>Поразки</span>
            <strong>{{ statsSummary.losses }}</strong>
          </div>
        </div>
      </header>

      <!-- ФІЛЬТРИ КАТЕГОРІЙ ТА ПОШУК -->
      <div class="history-controls">
        <div class="category-tabs">
          <button
            type="button"
            :class="{ active: activeCategory === 'all' }"
            @click="activeCategory = 'all'"
          >
            Усі партії ({{ allMyGames.length }})
          </button>
          <button
            type="button"
            :class="{ active: activeCategory === 'online' }"
            @click="activeCategory = 'online'"
          >
            ⚡ Проти гравців
          </button>
          <button
            type="button"
            :class="{ active: activeCategory === 'bot' }"
            @click="activeCategory = 'bot'"
          >
            🤖 Проти ботів
          </button>
          <button
            type="button"
            :class="{ active: activeCategory === 'tournament' }"
            @click="activeCategory = 'tournament'"
          >
            🏆 Турнірні
          </button>
          <button
            type="button"
            :class="{ active: activeCategory === 'friend' }"
            @click="activeCategory = 'friend'"
          >
            🤝 Виклики другу
          </button>
        </div>

        <div class="search-box">
          <Icon icon="mdi:magnify" class="search-ico" />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Пошук за суперником або турніром..."
          />
        </div>
      </div>

      <!-- СПИСОК ПАРТІЙ -->
      <div v-if="isLoading" class="empty-history-card">
        Завантаження архіву партій...
      </div>

      <div v-else-if="filteredGames.length === 0" class="empty-history-card">
        <span class="empty-icon">♟️</span>
        <h3>У цій категорії ще немає зіграних партій</h3>
        <p>Зіграйте онлайн-партію, турнірний матч або партію проти бота, і вона з’явиться тут.</p>
        <div class="empty-actions">
          <button type="button" class="btn-green" @click="emit('start-game')">
            ⚡ Грати онлайн
          </button>
          <button type="button" class="btn-dark" @click="emit('open-bots')">
            🤖 Грати з ботом
          </button>
        </div>
      </div>

      <div v-else class="games-table-card">
        <div
          v-for="g in filteredGames"
          :key="g.id"
          class="game-row"
          @click="openReplayModal(g)"
        >
          <div class="col-type">
            <span class="cat-badge" :class="categoryBadgeMap[g.category]?.cls">
              {{ categoryBadgeMap[g.category]?.label }}
            </span>
            <span v-if="g.tournamentTitle" class="tourn-name-sub">
              {{ g.tournamentTitle }}
            </span>
            <span class="tc-sub">⏱ {{ g.timeControl }}</span>
          </div>

          <div class="col-players">
            <div class="player-line">
              <span class="sq-white"></span>
              <strong :class="{ winner: g.winner === 'w' }">{{ g.white.nick }}</strong>
              <span class="elo-muted">({{ g.white.elo }})</span>
            </div>
            <div class="player-line">
              <span class="sq-black"></span>
              <strong :class="{ winner: g.winner === 'b' }">{{ g.black.nick }}</strong>
              <span class="elo-muted">({{ g.black.elo }})</span>
            </div>
          </div>

          <div class="col-result">
            <span class="outcome-pill" :class="getMyOutcome(g)">
              {{
                getMyOutcome(g) === 'win'
                  ? '+ Перемога'
                  : getMyOutcome(g) === 'loss'
                    ? '− Поразка'
                    : '= Нічия'
              }}
            </span>
            <small class="reason-text">{{ g.winReason }}</small>
          </div>

          <div class="col-moves">
            <strong>{{ Math.ceil(g.history.length / 2) }} ходів</strong>
            <small>{{ formatDateTime(g.createdAtMs) }}</small>
          </div>

          <div class="col-action">
            <button type="button" class="btn-review" @click.stop="openReplayModal(g)">
              <Icon icon="mdi:eye-outline" /> Переглянути
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- МОДАЛЬНИЙ ПЕРЕГЛЯДАЧ ПАРТІЇ -->
    <Teleport to="body">
      <div
        v-if="inspectedGame"
        class="replay-backdrop"
        @click.self="inspectedGame = null"
      >
        <div class="replay-modal">
          <div class="replay-head">
            <div>
              <h3>
                ⬜ {{ inspectedGame.white.nick }} ({{ inspectedGame.white.elo }}) vs ⬛
                {{ inspectedGame.black.nick }} ({{ inspectedGame.black.elo }})
              </h3>
              <small>
                {{ categoryBadgeMap[inspectedGame.category]?.label }}
                <template v-if="inspectedGame.tournamentTitle">
                  • {{ inspectedGame.tournamentTitle }}
                </template>
                • {{ inspectedGame.winReason }}
              </small>
            </div>
            <button type="button" class="close-btn" @click="inspectedGame = null">✕</button>
          </div>

          <div class="replay-body">
            <div class="replay-board-wrap">
              <ChessBoardWidget
                :fen="currentReplayState.fen"
                :orientation="replayFlipped ? 'b' : 'w'"
                :interactive="false"
                :last-move="currentReplayState.lastMove"
                :light-color="activeBoardTheme.light"
                :dark-color="activeBoardTheme.dark"
                :piece-style="settings.pieceStyle"
                :show-coordinates="settings.showCoordinates"
              />
            </div>

            <div class="replay-sidebar">
              <div class="moves-scroll-list">
                <div v-if="replayMovePairs.length === 0" class="no-moves-note">
                  Запис ходів для цієї партії відсутній.
                </div>
                <div
                  v-for="pair in replayMovePairs"
                  :key="pair.num"
                  class="move-pair-row"
                >
                  <span class="move-num">{{ pair.num }}.</span>
                  <button
                    type="button"
                    class="move-btn"
                    :class="{ active: replayStep === pair.whiteIdx }"
                    @click="replayStep = pair.whiteIdx"
                  >
                    {{ pair.white }}
                  </button>
                  <button
                    v-if="pair.black"
                    type="button"
                    class="move-btn"
                    :class="{ active: replayStep === pair.blackIdx }"
                    @click="replayStep = pair.blackIdx"
                  >
                    {{ pair.black }}
                  </button>
                </div>
              </div>

              <div class="replay-nav-controls">
                <button
                  type="button"
                  title="На початок"
                  :disabled="replayStep <= 0"
                  @click="replayStep = 0"
                >
                  ⏮
                </button>
                <button
                  type="button"
                  title="Попередній хід"
                  :disabled="replayStep <= 0"
                  @click="replayStep = Math.max(0, replayStep - 1)"
                >
                  ◀
                </button>
                <button
                  type="button"
                  title="Наступний хід"
                  :disabled="replayStep >= replayStates.length - 1"
                  @click="replayStep = Math.min(replayStates.length - 1, replayStep + 1)"
                >
                  ▶
                </button>
                <button
                  type="button"
                  title="В кінець"
                  :disabled="replayStep >= replayStates.length - 1"
                  @click="replayStep = replayStates.length - 1"
                >
                  ⏭
                </button>
                <button
                  type="button"
                  title="Перевернути дошку"
                  @click="replayFlipped = !replayFlipped"
                >
                  ⇅
                </button>
              </div>

              <button type="button" class="btn-copy-pgn" @click="copyGamePgn">
                {{ copyPgnToast ? '✓ PGN скопійовано!' : '📋 Скопіювати PGN партії' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.history-page {
  background: #161512;
  color: #e5e7eb;
  min-height: calc(100vh - 54px);
  padding: 24px 24px 48px;
}

.history-container {
  max-width: 1120px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.history-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
}

.history-header h1 {
  margin: 0;
  font-size: 26px;
  font-weight: 900;
  color: #ffffff;
}

.history-subtitle {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: #989795;
}

.stats-pills {
  display: flex;
  gap: 8px;
}

.stat-box {
  background: #262421;
  border: 1px solid #363431;
  border-radius: 8px;
  padding: 8px 14px;
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 76px;
}

.stat-box span {
  font-size: 11px;
  color: #989795;
}

.stat-box strong {
  font-size: 18px;
  font-weight: 900;
  color: #ffffff;
}

.stat-box.win strong {
  color: #81b64c;
}

.stat-box.loss strong {
  color: #f87171;
}

.stat-box.draw strong {
  color: #fbbf24;
}

.history-controls {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.category-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.category-tabs button {
  background: #262421;
  border: 1px solid #363431;
  color: #cfcdc9;
  border-radius: 7px;
  padding: 7px 13px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.category-tabs button.active {
  background: #81b64c;
  border-color: #81b64c;
  color: #ffffff;
}

.search-box {
  position: relative;
  min-width: 260px;
}

.search-ico {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  color: #8c8a87;
  font-size: 17px;
}

.search-box input {
  width: 100%;
  background: #262421;
  border: 1px solid #363431;
  border-radius: 7px;
  padding: 8px 12px 8px 34px;
  color: #ffffff;
  font-size: 13px;
  outline: none;
}

.empty-history-card {
  background: #262421;
  border: 1px solid #363431;
  border-radius: 10px;
  padding: 46px 20px;
  text-align: center;
  color: #989795;
}

.empty-icon {
  font-size: 40px;
  display: block;
  margin-bottom: 8px;
}

.empty-actions {
  display: flex;
  justify-content: center;
  gap: 10px;
  margin-top: 14px;
}

.btn-green {
  background: #81b64c;
  border: none;
  color: #ffffff;
  border-radius: 7px;
  padding: 9px 16px;
  font-weight: 800;
  cursor: pointer;
}

.btn-dark {
  background: #312e2b;
  border: 1px solid #45423e;
  color: #ffffff;
  border-radius: 7px;
  padding: 9px 16px;
  font-weight: 700;
  cursor: pointer;
}

.games-table-card {
  background: #262421;
  border: 1px solid #363431;
  border-radius: 10px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.game-row {
  display: grid;
  grid-template-columns: 185px 1fr 165px 145px 135px;
  align-items: center;
  gap: 12px;
  padding: 13px 16px;
  border-bottom: 1px solid #312e2b;
  cursor: pointer;
  transition: background 0.14s ease;
}

.game-row:last-child {
  border-bottom: none;
}

.game-row:hover {
  background: #2d2a27;
}

.col-type {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.cat-badge {
  font-size: 11px;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: 999px;
  background: #1b1917;
}

.cat-online {
  color: #a3e635;
}

.cat-bot {
  color: #60a5fa;
}

.cat-tourn {
  color: #fbbf24;
}

.cat-friend {
  color: #f472b6;
}

.tourn-name-sub {
  font-size: 11px;
  color: #fbbf24;
  max-width: 170px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tc-sub {
  font-size: 11.5px;
  color: #8c8a87;
}

.col-players {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.player-line {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
}

.sq-white,
.sq-black {
  width: 11px;
  height: 11px;
  border-radius: 2px;
  border: 1px solid #57534e;
}

.sq-white {
  background: #ffffff;
}

.sq-black {
  background: #161512;
}

.player-line strong.winner {
  color: #a3e635;
}

.elo-muted {
  color: #8c8a87;
  font-size: 12px;
}

.col-result {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
}

.outcome-pill {
  font-size: 12px;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: 5px;
}

.outcome-pill.win {
  background: rgba(129, 182, 76, 0.2);
  color: #a3e635;
}

.outcome-pill.loss {
  background: rgba(239, 68, 68, 0.2);
  color: #f87171;
}

.outcome-pill.draw {
  background: rgba(251, 191, 36, 0.18);
  color: #fde68a;
}

.reason-text {
  font-size: 11px;
  color: #989795;
}

.col-moves {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12.5px;
}

.col-moves small {
  color: #8c8a87;
  font-size: 11px;
}

.btn-review {
  background: #312e2b;
  border: 1px solid #45423e;
  color: #ffffff;
  border-radius: 6px;
  padding: 7px 11px;
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
}

.btn-review:hover {
  background: #81b64c;
  border-color: #81b64c;
}

/* МОДАЛЬНИЙ ПЕРЕГЛЯДАЧ */
.replay-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.82);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 4000;
  padding: 16px;
}

.replay-modal {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 10px;
  width: 100%;
  max-width: 820px;
  padding: 18px 20px;
  color: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.replay-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.replay-head h3 {
  margin: 0;
  font-size: 16.5px;
  font-weight: 900;
}

.replay-head small {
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

.replay-body {
  display: grid;
  grid-template-columns: minmax(280px, 460px) 1fr;
  gap: 18px;
  align-items: stretch;
}

.replay-board-wrap {
  width: 100%;
  aspect-ratio: 1 / 1;
}

.replay-sidebar {
  background: #1b1917;
  border: 1px solid #312e2b;
  border-radius: 8px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.moves-scroll-list {
  flex: 1;
  max-height: 310px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.no-moves-note {
  color: #8c8a87;
  font-size: 12.5px;
  text-align: center;
  padding: 24px 8px;
}

.move-pair-row {
  display: grid;
  grid-template-columns: 34px 1fr 1fr;
  gap: 4px;
  align-items: center;
  font-size: 12.5px;
}

.move-num {
  color: #8c8a87;
  font-family: monospace;
}

.move-btn {
  background: transparent;
  border: none;
  color: #e5e7eb;
  text-align: left;
  padding: 4px 7px;
  border-radius: 4px;
  font-weight: 700;
  cursor: pointer;
}

.move-btn:hover {
  background: #2b2926;
}

.move-btn.active {
  background: #81b64c;
  color: #ffffff;
}

.replay-nav-controls {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 5px;
}

.replay-nav-controls button {
  background: #2b2926;
  border: 1px solid #3f3d39;
  color: #ffffff;
  border-radius: 5px;
  padding: 7px 0;
  font-size: 14px;
  cursor: pointer;
}

.replay-nav-controls button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.btn-copy-pgn {
  background: #312e2b;
  border: 1px solid #45423e;
  color: #ffffff;
  border-radius: 6px;
  padding: 8px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.btn-copy-pgn:hover {
  background: #3d3935;
}

@media (max-width: 860px) {
  .game-row {
    grid-template-columns: 1fr;
    gap: 8px;
  }
  .replay-body {
    grid-template-columns: 1fr;
  }
}
</style>