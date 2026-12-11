<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { currentUser } from '../utils/storage.js'
import { forumTopics, forumReplies, profilePosts } from '../forumStore.js'

const selectedMode = ref('all') // 'all' | 'online' | 'bots'
const hoveredPointIdx = ref(null)
const liveTick = ref(0)
let pollTimer = null

// Зчитуємо реальні зіграні партії з localStorage (якщо вони зберігаються ареною або історією)
const storedGames = computed(() => {
  // liveTick змушує Vue перечитувати localStorage у реальному часі
  void liveTick.value
  const possibleKeys = [
    'chess_ua_games_history',
    'chess_games_history',
    'chessua_match_history',
    'played_games'
  ]
  for (const key of possibleKeys) {
    try {
      const raw = localStorage.getItem(key)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.length > 0) return parsed
      }
    } catch (e) {}
  }
  return []
})

// Усі зареєстровані гравці з localStorage
const registeredUsersCount = computed(() => {
  void liveTick.value
  try {
    const raw = localStorage.getItem('chess_ua_users') || localStorage.getItem('users')
    if (raw) {
      const list = JSON.parse(raw)
      if (Array.isArray(list) && list.length > 0) return list.length
    }
  } catch (e) {}
  return currentUser.value ? 1 : 0
})

// Фільтрація партій поточного гравця або платформи
const filteredGames = computed(() => {
  const nick = currentUser.value?.nickname?.toLowerCase()
  const list = storedGames.value.filter((g) => {
    if (nick && g.player && g.player.toLowerCase() !== nick) return false
    if (selectedMode.value === 'bots') return g.mode === 'bots' || Boolean(g.botId)
    if (selectedMode.value === 'online') return g.mode !== 'bots' && !g.botId
    return true
  })
  return list
})

// Підрахунок перемог, нічиїх та поразок у реальному часі
const resultsSummary = computed(() => {
  let wins = 0
  let draws = 0
  let losses = 0
  let whiteWins = 0
  let whiteTotal = 0
  let blackWins = 0
  let blackTotal = 0

  for (const g of filteredGames.value) {
    const res = g.result || g.outcome // 'win' | 'draw' | 'loss' | '1-0' | '0-1' | '1/2-1/2'
    const color = g.color || g.playerColor || 'w'

    let isWin = res === 'win' || (res === '1-0' && color === 'w') || (res === '0-1' && color === 'b')
    let isDraw = res === 'draw' || res === '1/2-1/2'

    if (isWin) wins++
    else if (isDraw) draws++
    else losses++

    if (color === 'w') {
      whiteTotal++
      if (isWin) whiteWins++
    } else {
      blackTotal++
      if (isWin) blackWins++
    }
  }

  // Якщо реальних партій у localStorage ще 0 — беремо статистику з профілю користувача, якщо вона є
  if (filteredGames.value.length === 0 && currentUser.value) {
    wins = Number(currentUser.value.wins || 0)
    draws = Number(currentUser.value.draws || 0)
    losses = Number(currentUser.value.losses || 0)
  }

  const total = wins + draws + losses
  const winPct = total ? Math.round((wins / total) * 100) : 0
  const drawPct = total ? Math.round((draws / total) * 100) : 0
  const lossPct = total ? Math.max(0, 100 - winPct - drawPct) : 0

  return {
    wins,
    draws,
    losses,
    total,
    winPct,
    drawPct,
    lossPct,
    whiteWinRate: whiteTotal ? Math.round((whiteWins / whiteTotal) * 100) : 0,
    blackWinRate: blackTotal ? Math.round((blackWins / blackTotal) * 100) : 0
  }
})

// Побудова точок для живого SVG-графіка рейтингу Elo
const ratingSeries = computed(() => {
  const currentElo = Number(currentUser.value?.elo ?? 1200)
  const games = filteredGames.value.slice(-12)

  if (games.length > 0) {
    const points = games.map((g, idx) => {
      const eloVal = Number(g.eloAfter ?? g.rating ?? currentElo)
      const delta = Number(g.eloDelta ?? 0)
      return {
        label: `#${idx + 1}`,
        elo: eloVal,
        delta,
        opponent: g.opponent || 'Суперник'
      }
    })
    return points
  }

  // Якщо історія партій ще порожня — показуємо стартову точку 1200 і поточний реальний Elo гравця
  if (currentElo !== 1200) {
    return [
      { label: 'Старт', elo: 1200, delta: 0, opponent: 'Початковий рейтинг' },
      { label: 'Зараз', elo: currentElo, delta: currentElo - 1200, opponent: 'Поточний Elo' }
    ]
  }

  return [
    { label: 'Старт', elo: currentElo, delta: 0, opponent: 'Початковий рейтинг' },
    { label: 'Зараз', elo: currentElo, delta: 0, opponent: 'Поточний Elo' }
  ]
})

const chartGeometry = computed(() => {
  const pts = ratingSeries.value
  const W = 620
  const H = 220
  const padL = 46
  const padR = 20
  const padT = 22
  const padB = 30

  const elos = pts.map((p) => p.elo)
  const rawMin = Math.min(...elos)
  const rawMax = Math.max(...elos)
  const spread = Math.max(40, rawMax - rawMin)
  const minVal = Math.floor((rawMin - spread * 0.25) / 10) * 10
  const maxVal = Math.ceil((rawMax + spread * 0.25) / 10) * 10
  const range = Math.max(20, maxVal - minVal)

  const usableW = W - padL - padR
  const usableH = H - padT - padB

  const coords = pts.map((p, idx) => {
    const x = pts.length === 1 ? padL + usableW / 2 : padL + (idx / (pts.length - 1)) * usableW
    const y = padT + usableH - ((p.elo - minVal) / range) * usableH
    return { ...p, x, y }
  })

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ')
  const areaPath =
    coords.length > 0
      ? `M ${coords[0].x},${padT + usableH} ` +
        coords.map((c) => `L ${c.x},${c.y}`).join(' ') +
        ` L ${coords[coords.length - 1].x},${padT + usableH} Z`
      : ''

  const yTicks = [0, 0.5, 1].map((t) => ({
    val: Math.round(minVal + t * range),
    y: padT + usableH - t * usableH
  }))

  return { W, H, coords, polyline, areaPath, yTicks }
})

// SVG-сегменти для кільцевої діаграми (Donut Chart)
const donutSegments = computed(() => {
  const { wins, draws, losses, total } = resultsSummary.value
  const radius = 54
  const circumference = 2 * Math.PI * radius

  if (total === 0) {
    return {
      radius,
      circumference,
      empty: true,
      winDash: `0 ${circumference}`,
      drawDash: `0 ${circumference}`,
      lossDash: `0 ${circumference}`,
      drawOffset: 0,
      lossOffset: 0
    }
  }

  const winLen = (wins / total) * circumference
  const drawLen = (draws / total) * circumference
  const lossLen = (losses / total) * circumference

  return {
    radius,
    circumference,
    empty: false,
    winDash: `${winLen} ${circumference}`,
    drawDash: `${drawLen} ${circumference}`,
    lossDash: `${lossLen} ${circumference}`,
    drawOffset: -winLen,
    lossOffset: -(winLen + drawLen)
  }
})

// Жива статистика спільноти з forumStore.js
const communityStats = computed(() => {
  const topics = forumTopics.value.length
  const replies = forumReplies.value.length
  const posts = profilePosts.value.length
  const games = storedGames.value.length
  const maxVal = Math.max(1, topics, replies, posts, games)

  return [
    { label: 'Теми форуму', value: topics, pct: Math.round((topics / maxVal) * 100), color: '#81b64c' },
    { label: 'Відповіді у темах', value: replies, pct: Math.round((replies / maxVal) * 100), color: '#38bdf8' },
    { label: 'Дописи у профілях', value: posts, pct: Math.round((posts / maxVal) * 100), color: '#f59e0b' },
    { label: 'Зіграні партії', value: games, pct: Math.round((games / maxVal) * 100), color: '#a855f7' }
  ]
})

const handleStorageSync = () => {
  liveTick.value++
}

onMounted(() => {
  window.addEventListener('storage', handleStorageSync)
  pollTimer = setInterval(() => {
    liveTick.value++
  }, 2000)
})

onUnmounted(() => {
  window.removeEventListener('storage', handleStorageSync)
  if (pollTimer) clearInterval(pollTimer)
})
</script>

<template>
  <section class="stats-page-wrap">
    <div class="stats-container">
      <!-- Шапка сторінки -->
      <header class="stats-header">
        <div>
          <div class="live-pill">
            <span class="live-dot"></span> Оновлюється в реальному часі
          </div>
          <h1>📊 Статистика Chess.ua</h1>
          <p class="stats-subtitle">
            Актуальні показники рейтингу Elo, результатів партій та активності спільноти
          </p>
        </div>

        <div class="mode-filter-tabs">
          <button
            type="button"
            :class="{ active: selectedMode === 'all' }"
            @click="selectedMode = 'all'"
          >
            Усі ігри
          </button>
          <button
            type="button"
            :class="{ active: selectedMode === 'online' }"
            @click="selectedMode = 'online'"
          >
            Онлайн
          </button>
          <button
            type="button"
            :class="{ active: selectedMode === 'bots' }"
            @click="selectedMode = 'bots'"
          >
            Проти ботів
          </button>
        </div>
      </header>

      <!-- 4 картки ключових показників -->
      <div class="kpi-cards-grid">
        <div class="kpi-card">
          <span class="kpi-label">Поточний рейтинг Elo</span>
          <strong class="kpi-value green">{{ currentUser?.elo ?? 1200 }}</strong>
          <small class="kpi-note">
            {{ currentUser ? `Гравець: ${currentUser.nickname}` : 'Увійдіть для збереження прогресу' }}
          </small>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">Зіграно партій</span>
          <strong class="kpi-value">{{ resultsSummary.total }}</strong>
          <small class="kpi-note">
            Перемог: {{ resultsSummary.wins }} • Нічиїх: {{ resultsSummary.draws }}
          </small>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">Відсоток перемог</span>
          <strong class="kpi-value">{{ resultsSummary.winPct }}%</strong>
          <small class="kpi-note">
            Білими: {{ resultsSummary.whiteWinRate }}% • Чорними: {{ resultsSummary.blackWinRate }}%
          </small>
        </div>

        <div class="kpi-card">
          <span class="kpi-label">Активність форуму</span>
          <strong class="kpi-value">{{ forumTopics.length + forumReplies.length }}</strong>
          <small class="kpi-note">
            Тем: {{ forumTopics.length }} • Гравців у базі: {{ registeredUsersCount }}
          </small>
        </div>
      </div>

      <!-- Основний ряд діаграм -->
      <div class="charts-main-grid">
        <!-- 1. Лінійний графік динаміки рейтингу Elo -->
        <div class="chart-card">
          <div class="chart-card-head">
            <h3>📈 Динаміка рейтингу Elo</h3>
            <span class="chart-badge">Поточний: {{ currentUser?.elo ?? 1200 }}</span>
          </div>

          <div class="svg-line-holder">
            <svg :viewBox="`0 0 ${chartGeometry.W} ${chartGeometry.H}`" class="elo-line-svg">
              <defs>
                <linearGradient id="eloAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#81b64c" stop-opacity="0.38" />
                  <stop offset="100%" stop-color="#81b64c" stop-opacity="0.0" />
                </linearGradient>
              </defs>

              <!-- Горизонтальні лінії сітки -->
              <g v-for="(tick, i) in chartGeometry.yTicks" :key="i">
                <line
                  x1="46"
                  :y1="tick.y"
                  :x2="chartGeometry.W - 20"
                  :y2="tick.y"
                  stroke="#33302c"
                  stroke-dasharray="4 4"
                />
                <text x="8" :y="tick.y + 4" fill="#8c8a87" font-size="11" font-weight="700">
                  {{ tick.val }}
                </text>
              </g>

              <!-- Заливка під кривою -->
              <path v-if="chartGeometry.areaPath" :d="chartGeometry.areaPath" fill="url(#eloAreaGrad)" />

              <!-- Лінія графіка -->
              <polyline
                fill="none"
                stroke="#81b64c"
                stroke-width="3"
                stroke-linecap="round"
                stroke-linejoin="round"
                :points="chartGeometry.polyline"
              />

              <!-- Інтерактивні точки -->
              <g
                v-for="(pt, idx) in chartGeometry.coords"
                :key="idx"
                class="chart-point-group"
                @mouseenter="hoveredPointIdx = idx"
                @mouseleave="hoveredPointIdx = null"
              >
                <circle
                  :cx="pt.x"
                  :cy="pt.y"
                  :r="hoveredPointIdx === idx ? 7 : 5"
                  fill="#81b64c"
                  stroke="#1a1917"
                  stroke-width="2"
                />
                <text
                  :x="pt.x"
                  :y="chartGeometry.H - 8"
                  text-anchor="middle"
                  fill="#989795"
                  font-size="11"
                >
                  {{ pt.label }}
                </text>
              </g>
            </svg>

            <!-- Підказка при наведенні на точку -->
            <div
              v-if="hoveredPointIdx !== null && chartGeometry.coords[hoveredPointIdx]"
              class="point-tooltip"
            >
              <strong>{{ chartGeometry.coords[hoveredPointIdx].elo }} Elo</strong>
              <span
                v-if="chartGeometry.coords[hoveredPointIdx].delta !== 0"
                :class="chartGeometry.coords[hoveredPointIdx].delta > 0 ? 'pos' : 'neg'"
              >
                ({{ chartGeometry.coords[hoveredPointIdx].delta > 0 ? '+' : '' }}{{ chartGeometry.coords[hoveredPointIdx].delta }})
              </span>
              <small>{{ chartGeometry.coords[hoveredPointIdx].opponent }}</small>
            </div>
          </div>
        </div>

        <!-- 2. Кільцева діаграма результатів (Перемоги / Нічиї / Поразки) -->
        <div class="chart-card">
          <div class="chart-card-head">
            <h3>🎯 Баланс результатів</h3>
            <span class="chart-badge">Всього: {{ resultsSummary.total }}</span>
          </div>

          <div class="donut-layout">
            <div class="donut-svg-box">
              <svg viewBox="0 0 140 140" class="donut-svg">
                <circle
                  cx="70"
                  cy="70"
                  :r="donutSegments.radius"
                  fill="none"
                  stroke="#2f2d2a"
                  stroke-width="16"
                />
                <template v-if="!donutSegments.empty">
                  <!-- Перемоги -->
                  <circle
                    cx="70"
                    cy="70"
                    :r="donutSegments.radius"
                    fill="none"
                    stroke="#81b64c"
                    stroke-width="16"
                    :stroke-dasharray="donutSegments.winDash"
                    stroke-dashoffset="0"
                    transform="rotate(-90 70 70)"
                  />
                  <!-- Нічиї -->
                  <circle
                    cx="70"
                    cy="70"
                    :r="donutSegments.radius"
                    fill="none"
                    stroke="#9ca3af"
                    stroke-width="16"
                    :stroke-dasharray="donutSegments.drawDash"
                    :stroke-dashoffset="donutSegments.drawOffset"
                    transform="rotate(-90 70 70)"
                  />
                  <!-- Поразки -->
                  <circle
                    cx="70"
                    cy="70"
                    :r="donutSegments.radius"
                    fill="none"
                    stroke="#ef4444"
                    stroke-width="16"
                    :stroke-dasharray="donutSegments.lossDash"
                    :stroke-dashoffset="donutSegments.lossOffset"
                    transform="rotate(-90 70 70)"
                  />
                </template>
              </svg>

              <div class="donut-center-text">
                <strong>{{ resultsSummary.winPct }}%</strong>
                <small>перемог</small>
              </div>
            </div>

            <div class="donut-legend">
              <div class="legend-item">
                <span class="dot win"></span>
                <span>Перемоги</span>
                <strong>{{ resultsSummary.wins }} ({{ resultsSummary.winPct }}%)</strong>
              </div>
              <div class="legend-item">
                <span class="dot draw"></span>
                <span>Нічиї</span>
                <strong>{{ resultsSummary.draws }} ({{ resultsSummary.drawPct }}%)</strong>
              </div>
              <div class="legend-item">
                <span class="dot loss"></span>
                <span>Поразки</span>
                <strong>{{ resultsSummary.losses }} ({{ resultsSummary.lossPct }}%)</strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 3. Жива стовпчаста діаграма активності спільноти Chess.ua -->
      <div class="chart-card community-bars-card">
        <div class="chart-card-head">
          <h3>🏛️ Жива активність платформи Chess.ua</h3>
          <span class="chart-badge">Синхронізовано з форумом та іграми</span>
        </div>

        <div class="bars-list">
          <div v-for="bar in communityStats" :key="bar.label" class="bar-row">
            <span class="bar-label">{{ bar.label }}</span>
            <div class="bar-track">
              <div
                class="bar-fill"
                :style="{ width: `${Math.max(4, bar.pct)}%`, backgroundColor: bar.color }"
              ></div>
            </div>
            <strong class="bar-num">{{ bar.value }}</strong>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.stats-page-wrap {
  background: #161512;
  color: #e5e7eb;
  min-height: calc(100vh - 54px);
  padding: 22px 24px 40px;
}

.stats-container {
  max-width: 1140px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.stats-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 14px;
}

.live-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  background: rgba(129, 182, 76, 0.14);
  border: 1px solid rgba(129, 182, 76, 0.4);
  color: #a3e635;
  font-size: 12px;
  font-weight: 800;
  padding: 4px 10px;
  border-radius: 999px;
  margin-bottom: 8px;
}

.live-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #81b64c;
  animation: pulseDot 1.6s infinite;
}

@keyframes pulseDot {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.4; transform: scale(0.8); }
}

.stats-header h1 {
  margin: 0;
  font-size: 26px;
  font-weight: 900;
  color: #ffffff;
}

.stats-subtitle {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: #989795;
}

.mode-filter-tabs {
  display: flex;
  background: #262421;
  border: 1px solid #363431;
  border-radius: 8px;
  padding: 3px;
  gap: 4px;
}

.mode-filter-tabs button {
  background: transparent;
  border: none;
  color: #cfcdc9;
  font-size: 13px;
  font-weight: 700;
  padding: 7px 14px;
  border-radius: 6px;
  cursor: pointer;
}

.mode-filter-tabs button.active {
  background: #81b64c;
  color: #ffffff;
}

/* KPI картки */
.kpi-cards-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
}

.kpi-card {
  background: #262421;
  border: 1px solid #363431;
  border-radius: 8px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.kpi-label {
  font-size: 12px;
  font-weight: 700;
  color: #989795;
}

.kpi-value {
  font-size: 26px;
  font-weight: 900;
  color: #ffffff;
}

.kpi-value.green {
  color: #81b64c;
}

.kpi-note {
  font-size: 12px;
  color: #bababa;
}

/* Графіки */
.charts-main-grid {
  display: grid;
  grid-template-columns: 1.45fr 1fr;
  gap: 16px;
}

.chart-card {
  background: #262421;
  border: 1px solid #363431;
  border-radius: 8px;
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.chart-card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.chart-card-head h3 {
  margin: 0;
  font-size: 15.5px;
  font-weight: 800;
  color: #ffffff;
}

.chart-badge {
  background: #1b1917;
  border: 1px solid #363431;
  color: #989795;
  font-size: 11.5px;
  font-weight: 700;
  padding: 3px 9px;
  border-radius: 5px;
}

.svg-line-holder {
  position: relative;
}

.elo-line-svg {
  width: 100%;
  height: auto;
  display: block;
}

.chart-point-group {
  cursor: pointer;
}

.point-tooltip {
  position: absolute;
  top: 8px;
  right: 12px;
  background: #181715;
  border: 1px solid #81b64c;
  border-radius: 6px;
  padding: 6px 10px;
  font-size: 12px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.point-tooltip .pos {
  color: #81b64c;
  font-weight: 800;
}

.point-tooltip .neg {
  color: #ef4444;
  font-weight: 800;
}

.point-tooltip small {
  color: #989795;
}

/* Donut Chart */
.donut-layout {
  display: flex;
  align-items: center;
  justify-content: space-around;
  gap: 16px;
  flex: 1;
}

.donut-svg-box {
  position: relative;
  width: 150px;
  height: 150px;
  flex-shrink: 0;
}

.donut-svg {
  width: 100%;
  height: 100%;
}

.donut-center-text {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.donut-center-text strong {
  font-size: 22px;
  font-weight: 900;
  color: #ffffff;
}

.donut-center-text small {
  font-size: 11px;
  color: #989795;
}

.donut-legend {
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: 1;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.legend-item strong {
  margin-left: auto;
  color: #ffffff;
}

.dot {
  width: 10px;
  height: 10px;
  border-radius: 3px;
}

.dot.win { background: #81b64c; }
.dot.draw { background: #9ca3af; }
.dot.loss { background: #ef4444; }

/* Horizontal Bars */
.bars-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.bar-row {
  display: grid;
  grid-template-columns: 170px 1fr 54px;
  align-items: center;
  gap: 12px;
  font-size: 13px;
}

.bar-track {
  height: 12px;
  background: #181715;
  border-radius: 6px;
  overflow: hidden;
}

.bar-fill {
  height: 100%;
  border-radius: 6px;
  transition: width 0.35s ease;
}

.bar-num {
  text-align: right;
  color: #ffffff;
}

@media (max-width: 960px) {
  .kpi-cards-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .charts-main-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 560px) {
  .kpi-cards-grid {
    grid-template-columns: 1fr;
  }
  .bar-row {
    grid-template-columns: 120px 1fr 44px;
  }
}
</style>