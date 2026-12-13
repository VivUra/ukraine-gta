<script setup>
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { Chess } from 'chess.js'
import { Icon } from '@iconify/vue'
import { currentUser, updateUserProfile } from '../utils/storage.js'
import ChessBoardWidget from './ChessBoardWidget.vue'

const props = defineProps({
  initialMode: { type: String, default: 'rated' } // 'rated' | 'daily' | 'rush'
})

const emit = defineEmits(['open-home'])

const savedRaw = localStorage.getItem('chess_ua_board_settings_v2')
const settings = reactive({
  pieceStyle: 'neo',
  boardTheme: 'green',
  showCoordinates: 'inside',
  pieceNotation: 'figurine',
  moveMethod: 'both',
  highlightLastMove: true,
  soundEnabled: true,
  showLegalMoves: true,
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

const DIFFICULTIES = [
  { id: 'normal', label: 'За моїм рейтингом', range: 'Авто' },
  { id: 'easiest', label: 'Початківець', range: '800–1100' },
  { id: 'easier', label: 'Легкий', range: '1100–1450' },
  { id: 'harder', label: 'Складний', range: '1600–2000' },
  { id: 'hardest', label: 'Майстер', range: '2000+' }
]

const THEMES = [
  { id: '', label: 'Усі тактичні теми' },
  { id: 'mateIn1', label: 'Мат в 1 хід' },
  { id: 'mateIn2', label: 'Мат в 2 ходи' },
  { id: 'fork', label: 'Подвійний удар (Вилка)' },
  { id: 'pin', label: 'Зв’язка' },
  { id: 'skewer', label: 'Лінійний удар' },
  { id: 'discoveredAttack', label: 'Відкритий напад' },
  { id: 'backRankMate', label: 'Мат по останній горизонталі' },
  { id: 'sacrifice', label: 'Жертва' },
  { id: 'endgame', label: 'Ендшпіль' }
]

// Локальний резервний пул задач (на випадок таймауту або ліміту зовнішнього API)
const FALLBACK_PUZZLES = [
  {
    id: 'ua-001',
    rating: 950,
    themes: ['mateIn1', 'backRankMate'],
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1',
    moves: ['g8f8', 'd1d8']
  },
  {
    id: 'ua-002',
    rating: 1120,
    themes: ['fork'],
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
    moves: ['f6e4', 'd1e2', 'd7d5', 'c4b3']
  },
  {
    id: 'ua-003',
    rating: 1280,
    themes: ['mateIn2', 'sacrifice'],
    fen: 'r1b2rk1/pp1p1ppp/2n5/2b1P3/2B5/2P2Q2/PP3PPP/R1B2RK1 b - - 0 1',
    moves: ['c6e5', 'f3f7', 'f8f7', 'c4f7']
  },
  {
    id: 'ua-004',
    rating: 1450,
    themes: ['pin', 'middlegame'],
    fen: 'r2q1rk1/ppp2ppp/2np1n2/2b1p1B1/2B1P1b1/2NP1N2/PPP2PPP/R2Q1RK1 b - - 0 1',
    moves: ['c6d4', 'c3d5', 'd4f3', 'g2f3']
  },
  {
    id: 'ua-005',
    rating: 1620,
    themes: ['discoveredAttack'],
    fen: 'r1bq1rk1/ppp1bppp/2n5/3np3/2B5/2NP1N2/PPP2PPP/R1BQ1RK1 b - - 0 1',
    moves: ['d5c3', 'b2c3', 'c8g4', 'h2h3']
  },
  {
    id: 'ua-006',
    rating: 1850,
    themes: ['endgame'],
    fen: '8/5pk1/6p1/3R4/5P2/6K1/4r3/8 b - - 0 1',
    moves: ['e2e3', 'g3g4', 'f7f5', 'g4g5']
  }
]

const selectedDifficulty = ref('normal')
const selectedTheme = ref('')
const isLoadingPuzzle = ref(false)
const boardWidgetRef = ref(null)

const puzzleRating = ref(
  Number(
    currentUser.value?.puzzleElo ??
      localStorage.getItem('chess_ua_puzzle_elo') ??
      1200
  )
)
const streakCount = ref(0)
const solvedTodayCount = ref(0)

const currentPuzzle = ref({
  id: '',
  rating: 1200,
  themes: [],
  solutionMoves: [],
  stepIndex: 0
})

const chess = new Chess()
const boardFen = ref(chess.fen())
const lastMove = ref(null)
const playerColor = ref('w')
const puzzleStatus = ref('solving') // 'solving' | 'wrong' | 'solved'
const hintSquares = ref([])
const statusBannerText = ref('')
const ratingDelta = ref(0)
const hadMistakeInCurrent = ref(false)
const seenIds = new Set()

const isBoardFlipped = computed(() => playerColor.value === 'b')

const applyUciMove = (uci) => {
  if (!uci || uci.length < 4) return null
  const from = uci.slice(0, 2)
  const to = uci.slice(2, 4)
  const promotion = uci.length > 4 ? uci[4] : undefined
  return chess.move({ from, to, promotion })
}

const setupPuzzleFromData = (rawPuzzle) => {
  chess.load(rawPuzzle.fen)
  boardFen.value = chess.fen()
  lastMove.value = null
  hintSquares.value = []
  puzzleStatus.value = 'solving'
  ratingDelta.value = 0
  hadMistakeInCurrent.value = false

  currentPuzzle.value = {
    id: rawPuzzle.id || `pz-${Date.now()}`,
    rating: Number(rawPuzzle.rating || 1200),
    themes: Array.isArray(rawPuzzle.themes) ? rawPuzzle.themes : [],
    solutionMoves: [...rawPuzzle.moves],
    stepIndex: 0
  }

  // Перший хід у базі Lichess — це хід суперника, після якого гравець шукає тактику
  const setupMoveUci = rawPuzzle.moves[0]
  setTimeout(() => {
    const oppMove = applyUciMove(setupMoveUci)
    if (oppMove) {
      boardFen.value = chess.fen()
      lastMove.value = { from: oppMove.from, to: oppMove.to }
      currentPuzzle.value.stepIndex = 1
      playerColor.value = chess.turn()
      statusBannerText.value =
        playerColor.value === 'w'
          ? 'Хід білих — знайдіть найкраще продовження!'
          : 'Хід чорних — знайдіть найкраще продовження!'
      boardWidgetRef.value?.playSoundFile('Звук ходу.mp3')
    }
  }, 320)
}

const fetchNextPuzzle = async () => {
  if (isLoadingPuzzle.value) return
  isLoadingPuzzle.value = true
  statusBannerText.value = 'Підбираємо тактичну задачу...'

  try {
    let url = 'https://lichess.org/api/puzzle/next'
    if (props.initialMode === 'daily') {
      url = 'https://lichess.org/api/puzzle/daily'
    } else {
      const params = new URLSearchParams()
      if (selectedDifficulty.value) params.set('difficulty', selectedDifficulty.value)
      if (selectedTheme.value) params.set('angle', selectedTheme.value)
      const qs = params.toString()
      if (qs) url += `?${qs}`
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 4500)
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal
    })
    clearTimeout(timer)

    if (!res.ok) throw new Error('API rate limit')
    const data = await res.json()

    // Lichess повертає game.pgn + puzzle.{id, rating, initialPly, solution, themes}
    const tempChess = new Chess()
    if (data.game?.pgn) {
      tempChess.loadPgn(data.game.pgn)
    }
    const allHist = tempChess.history({ verbose: true })
    const replayChess = new Chess()
    const targetPly = Number(data.puzzle?.initialPly ?? allHist.length - 1)
    for (let i = 0; i < Math.min(targetPly, allHist.length); i++) {
      replayChess.move(allHist[i])
    }

    const oppLastMove = allHist[targetPly]
    if (!oppLastMove || !Array.isArray(data.puzzle?.solution)) {
      throw new Error('Invalid puzzle payload')
    }

    const oppUci = `${oppLastMove.from}${oppLastMove.to}${oppLastMove.promotion || ''}`
    seenIds.add(data.puzzle.id)

    setupPuzzleFromData({
      id: data.puzzle.id,
      rating: data.puzzle.rating,
      themes: data.puzzle.themes || [],
      fen: replayChess.fen(),
      moves: [oppUci, ...data.puzzle.solution]
    })
  } catch {
    // Використовуємо локальний пул без повторів
    let candidates = FALLBACK_PUZZLES.filter((p) => !seenIds.has(p.id))
    if (candidates.length === 0) {
      seenIds.clear()
      candidates = [...FALLBACK_PUZZLES]
    }
    if (selectedTheme.value) {
      const themed = candidates.filter((p) => p.themes.includes(selectedTheme.value))
      if (themed.length > 0) candidates = themed
    }
    const chosen = candidates[Math.floor(Math.random() * candidates.length)]
    seenIds.add(chosen.id)
    setupPuzzleFromData(chosen)
  } finally {
    isLoadingPuzzle.value = false
  }
}

const savePuzzleRating = async (delta) => {
  ratingDelta.value = delta
  puzzleRating.value = Math.max(400, puzzleRating.value + delta)
  localStorage.setItem('chess_ua_puzzle_elo', String(puzzleRating.value))

  if (currentUser.value) {
    await updateUserProfile({
      puzzleElo: puzzleRating.value
    })
  }
}

const handleBoardMove = async ({ from, to, promotion }) => {
  if (puzzleStatus.value === 'solved') return
  if (chess.turn() !== playerColor.value) return

  const expectedUci = currentPuzzle.value.solutionMoves[currentPuzzle.value.stepIndex]
  if (!expectedUci) return

  const userUci = `${from}${to}${promotion || ''}`
  const isMateInOne = (() => {
    const probe = new Chess(chess.fen())
    const m = probe.move({ from, to, promotion: promotion || 'q' })
    return Boolean(m && probe.isCheckmate())
  })()

  const isCorrect =
    userUci === expectedUci ||
    userUci.slice(0, 4) === expectedUci.slice(0, 4) ||
    isMateInOne

  if (!isCorrect) {
    puzzleStatus.value = 'wrong'
    streakCount.value = 0
    statusBannerText.value = 'Неточний хід! Спробуйте іншу ідею.'
    boardWidgetRef.value?.playSoundFile('Звук шаху.mp3')

    if (!hadMistakeInCurrent.value) {
      hadMistakeInCurrent.value = true
      await savePuzzleRating(-9)
    }

    // Показуємо помилковий хід на мить і повертаємо позицію назад
    const tempFen = chess.fen()
    const badMove = chess.move({ from, to, promotion: promotion || 'q' })
    if (badMove) {
      boardFen.value = chess.fen()
      setTimeout(() => {
        chess.load(tempFen)
        boardFen.value = tempFen
        if (puzzleStatus.value === 'wrong') {
          puzzleStatus.value = 'solving'
        }
      }, 650)
    }
    return
  }

  // Правильний хід гравця
  const move = chess.move({ from, to, promotion: promotion || 'q' })
  if (!move) return

  boardFen.value = chess.fen()
  lastMove.value = { from: move.from, to: move.to }
  hintSquares.value = []
  currentPuzzle.value.stepIndex++
  boardWidgetRef.value?.playMoveFeedbackSound(move, boardFen.value)

  // Перевіряємо, чи задача вже повністю розв'язана
  if (
    chess.isCheckmate() ||
    currentPuzzle.value.stepIndex >= currentPuzzle.value.solutionMoves.length
  ) {
    puzzleStatus.value = 'solved'
    solvedTodayCount.value++
    if (!hadMistakeInCurrent.value) {
      streakCount.value++
      await savePuzzleRating(11)
      statusBannerText.value = 'Чудово! Головоломку розв’язано без помилок!'
    } else {
      statusBannerText.value = 'Головоломку розв’язано!'
    }
    return
  }

  // Автоматична відповідь суперника на наступний хід комбінації
  statusBannerText.value = 'Правильний хід! Продовжуйте комбінацію...'
  setTimeout(() => {
    const replyUci = currentPuzzle.value.solutionMoves[currentPuzzle.value.stepIndex]
    const replyMove = applyUciMove(replyUci)
    if (replyMove) {
      boardFen.value = chess.fen()
      lastMove.value = { from: replyMove.from, to: replyMove.to }
      currentPuzzle.value.stepIndex++
      boardWidgetRef.value?.playMoveFeedbackSound(replyMove, boardFen.value)
    }
  }, 380)
}

const showHint = () => {
  if (puzzleStatus.value === 'solved') return
  const expectedUci = currentPuzzle.value.solutionMoves[currentPuzzle.value.stepIndex]
  if (!expectedUci) return
  hadMistakeInCurrent.value = true
  hintSquares.value = [expectedUci.slice(0, 2), expectedUci.slice(2, 4)]
  statusBannerText.value = `Підказка: зверніть увагу на клітинку ${expectedUci.slice(0, 2).toUpperCase()}`
}

const showSolutionAndFinish = () => {
  if (puzzleStatus.value === 'solved') return
  hadMistakeInCurrent.value = true
  streakCount.value = 0

  while (currentPuzzle.value.stepIndex < currentPuzzle.value.solutionMoves.length) {
    const uci = currentPuzzle.value.solutionMoves[currentPuzzle.value.stepIndex]
    const m = applyUciMove(uci)
    if (m) {
      lastMove.value = { from: m.from, to: m.to }
    }
    currentPuzzle.value.stepIndex++
  }
  boardFen.value = chess.fen()
  puzzleStatus.value = 'solved'
  statusBannerText.value = 'Рішення показано. Переходьте до наступної задачі!'
}

watch(
  () => [selectedDifficulty.value, selectedTheme.value, props.initialMode],
  () => {
    fetchNextPuzzle()
  }
)

onMounted(() => {
  fetchNextPuzzle()
})
</script>

<template>
  <section class="puzzles-arena-page">
    <div class="puzzles-layout">
      <!-- ЛІВА ЧАСТИНА: ШАХОВА ДОШКА -->
      <div class="puzzle-board-column">
        <div class="puzzle-player-strip">
          <div class="turn-indicator" :class="playerColor">
            <span class="color-dot" :class="playerColor"></span>
            <strong>{{ playerColor === 'w' ? 'Ваш хід за БІЛИХ' : 'Ваш хід за ЧОРНИХ' }}</strong>
          </div>
          <span class="puzzle-id-tag">Задача #{{ currentPuzzle.id }} • {{ currentPuzzle.rating }} Elo</span>
        </div>

        <div class="board-holder">
          <ChessBoardWidget
            ref="boardWidgetRef"
            :fen="boardFen"
            :flipped="isBoardFlipped"
            :interactive="puzzleStatus !== 'solved' && !isLoadingPuzzle"
            :player-color="playerColor"
            :last-move="lastMove"
            :light-color="activeBoardTheme.light"
            :dark-color="activeBoardTheme.dark"
            :piece-style="settings.pieceStyle"
            :show-coordinates="settings.showCoordinates"
            :show-legal-moves="settings.showLegalMoves"
            :highlight-last-move="settings.highlightLastMove"
            :sound-enabled="settings.soundEnabled"
            @move="handleBoardMove"
          />
        </div>
      </div>

      <!-- ПРАВА ЧАСТИНА: ПАНЕЛЬ КЕРУВАННЯ ЗАДАЧАМИ -->
      <aside class="puzzle-sidebar">
        <div class="sidebar-header">
          <div class="title-row">
            <Icon icon="mdi:puzzle" class="puzzle-main-icon" />
            <div>
              <h2>Шахові головоломки</h2>
              <small>Безкінечна тактична база Lichess</small>
            </div>
          </div>

          <div class="rating-card">
            <div class="rating-main">
              <span class="rating-label">Ваш рейтинг задач</span>
              <div class="rating-num-row">
                <strong>{{ puzzleRating }}</strong>
                <span
                  v-if="ratingDelta !== 0"
                  class="delta-badge"
                  :class="ratingDelta > 0 ? 'plus' : 'minus'"
                >
                  {{ ratingDelta > 0 ? `+${ratingDelta}` : ratingDelta }}
                </span>
              </div>
            </div>

            <div class="streak-box">
              <span>🔥 Серія: <strong>{{ streakCount }}</strong></span>
              <span>✅ Сьогодні: <strong>{{ solvedTodayCount }}</strong></span>
            </div>
          </div>
        </div>

        <!-- НАЛАШТУВАННЯ РІВНЯ ТА ТЕМИ -->
        <div class="filters-box">
          <label>
            Рівень складності
            <select v-model="selectedDifficulty" :disabled="initialMode === 'daily'">
              <option v-for="d in DIFFICULTIES" :key="d.id" :value="d.id">
                {{ d.label }} ({{ d.range }})
              </option>
            </select>
          </label>

          <label>
            Тактична тема
            <select v-model="selectedTheme" :disabled="initialMode === 'daily'">
              <option v-for="t in THEMES" :key="t.id" :value="t.id">
                {{ t.label }}
              </option>
            </select>
          </label>
        </div>

        <!-- СТАТУС ПОТОЧНОЇ ЗАДАЧІ -->
        <div class="puzzle-status-card" :class="puzzleStatus">
          <Icon
            :icon="
              puzzleStatus === 'solved'
                ? 'mdi:check-circle'
                : puzzleStatus === 'wrong'
                  ? 'mdi:close-circle'
                  : 'mdi:lightbulb-on-outline'
            "
            class="status-icon"
          />
          <div>
            <strong>
              {{
                puzzleStatus === 'solved'
                  ? 'Задачу виконано!'
                  : puzzleStatus === 'wrong'
                    ? 'Помилка в розрахунку'
                    : 'Завдання'
              }}
            </strong>
            <p>{{ statusBannerText }}</p>
          </div>
        </div>

        <div v-if="currentPuzzle.themes.length > 0" class="themes-pills">
          <span v-for="th in currentPuzzle.themes.slice(0, 4)" :key="th" class="theme-chip">
            #{{ th }}
          </span>
        </div>

        <!-- КНОПКИ ДІЙ -->
        <div class="puzzle-actions">
          <button
            v-if="puzzleStatus !== 'solved'"
            type="button"
            class="btn-secondary"
            :disabled="isLoadingPuzzle"
            @click="showHint"
          >
            <Icon icon="mdi:help-circle-outline" /> Підказка
          </button>

          <button
            v-if="puzzleStatus !== 'solved'"
            type="button"
            class="btn-secondary"
            :disabled="isLoadingPuzzle"
            @click="showSolutionAndFinish"
          >
            <Icon icon="mdi:eye-outline" /> Показати рішення
          </button>

          <button
            type="button"
            class="btn-next-puzzle"
            :disabled="isLoadingPuzzle"
            @click="fetchNextPuzzle"
          >
            <Icon icon="mdi:arrow-right-bold-circle" />
            {{ isLoadingPuzzle ? 'Завантаження...' : 'Наступна головоломка' }}
          </button>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.puzzles-arena-page {
  background: #262421;
  color: #ffffff;
  min-height: 100vh;
  padding: 20px 24px;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}

.puzzles-layout {
  width: 100%;
  max-width: 1120px;
  display: grid;
  grid-template-columns: minmax(320px, 600px) 360px;
  gap: 24px;
  align-items: start;
  justify-content: center;
}

.puzzle-board-column {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.puzzle-player-strip {
  background: #1d1b19;
  border: 1px solid #33302c;
  border-radius: 8px;
  padding: 10px 14px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13.5px;
}

.turn-indicator {
  display: flex;
  align-items: center;
  gap: 8px;
}

.color-dot {
  width: 14px;
  height: 14px;
  border-radius: 3px;
  border: 1px solid #57534e;
}

.color-dot.w {
  background: #ffffff;
}

.color-dot.b {
  background: #181715;
}

.puzzle-id-tag {
  font-size: 12px;
  color: #989795;
  font-weight: 700;
}

.board-holder {
  width: 100%;
  aspect-ratio: 1 / 1;
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
}

.puzzle-sidebar {
  background: #1d1b19;
  border: 1px solid #33302c;
  border-radius: 10px;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.title-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.puzzle-main-icon {
  font-size: 30px;
  color: #81b64c;
}

.title-row h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 900;
}

.title-row small {
  color: #989795;
  font-size: 12px;
}

.rating-card {
  background: #262421;
  border: 1px solid #383531;
  border-radius: 8px;
  padding: 12px 14px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.rating-label {
  font-size: 11.5px;
  color: #989795;
  display: block;
}

.rating-num-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 2px;
}

.rating-num-row strong {
  font-size: 24px;
  font-weight: 900;
  color: #ffffff;
}

.delta-badge {
  font-size: 12px;
  font-weight: 800;
  padding: 2px 6px;
  border-radius: 4px;
}

.delta-badge.plus {
  background: rgba(129, 182, 76, 0.22);
  color: #a3e635;
}

.delta-badge.minus {
  background: rgba(239, 68, 68, 0.22);
  color: #f87171;
}

.streak-box {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: #cfcdc9;
  text-align: right;
}

.filters-box {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.filters-box label {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12px;
  font-weight: 700;
  color: #cfcdc9;
}

.filters-box select {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 6px;
  padding: 9px 10px;
  color: #ffffff;
  font-size: 13px;
  outline: none;
}

.puzzle-status-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px;
  border-radius: 8px;
  background: #262421;
  border-left: 4px solid #81b64c;
}

.puzzle-status-card.wrong {
  border-left-color: #ef4444;
  background: rgba(239, 68, 68, 0.12);
}

.puzzle-status-card.solved {
  border-left-color: #81b64c;
  background: rgba(129, 182, 76, 0.16);
}

.status-icon {
  font-size: 22px;
  flex-shrink: 0;
  margin-top: 2px;
  color: #81b64c;
}

.puzzle-status-card.wrong .status-icon {
  color: #ef4444;
}

.puzzle-status-card strong {
  font-size: 13.5px;
  display: block;
}

.puzzle-status-card p {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: #d1d5db;
}

.themes-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.theme-chip {
  background: #2b2926;
  color: #989795;
  font-size: 11px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 999px;
}

.puzzle-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.btn-secondary {
  background: #2b2926;
  border: 1px solid #3f3d39;
  color: #e5e7eb;
  border-radius: 7px;
  padding: 10px 14px;
  font-size: 13px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
}

.btn-secondary:hover:not(:disabled) {
  background: #363430;
}

.btn-next-puzzle {
  background: #81b64c;
  border: none;
  color: #ffffff;
  border-radius: 7px;
  padding: 12px 16px;
  font-size: 14px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
}

.btn-next-puzzle:hover:not(:disabled) {
  background: #95bb4a;
}

@media (max-width: 920px) {
  .puzzles-layout {
    grid-template-columns: 1fr;
  }
}
</style>