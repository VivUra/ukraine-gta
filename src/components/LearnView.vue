<script setup>
import { ref, computed, watch } from 'vue'

const props = defineProps({
  initialTab: {
    type: String,
    default: 'lessons' // 'lessons' | 'openings' | 'endgames'
  }
})

const emit = defineEmits(['open-puzzles', 'open-analysis', 'open-online'])

const activeTab = ref(props.initialTab || 'lessons')
watch(
  () => props.initialTab,
  (val) => {
    if (val) activeTab.value = val
  }
)

// === ЗБЕРЕЖЕННЯ ПРОГРЕСУ ===
const STORAGE_KEY = 'chess_ua_learn_pieces_v1'
const loadProgress = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
  } catch {
    return {}
  }
}
const progressMap = ref(loadProgress())
const saveProgress = () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progressMap.value))
  } catch {}
}

// === ДАНІ ЕТАПУ «ШАХОВІ ФІГУРИ» ===
const PIECES_STAGES = [
  {
    id: 'rook',
    number: 1,
    name: 'Тура',
    subtitle: 'Рухається прямими лініями',
    icon: 'wR',
    levels: [
      {
        fen: '8/8/8/8/8/8/8/4R3',
        stars: ['e7'],
        text: 'Натисніть на туру й доведіть її до зірки!'
      },
      {
        fen: '8/8/8/8/3R4/8/8/8',
        stars: ['d6', 'g4', 'b4', 'g1'],
        text: 'Чим менше ходів ви зробите, тим більше очок ви отримаєте!'
      },
      {
        fen: '8/8/8/8/8/8/8/R6R',
        stars: ['a7', 'a5', 'h7', 'h5', 'd7', 'd5'],
        text: 'Використовуйте дві тури, аби прискорити процес!'
      },
      {
        fen: '8/8/8/8/6R1/8/8/R7',
        stars: ['a5', 'c7', 'c4', 'e6', 'e2', 'g7'],
        text: 'Використовуйте дві тури, аби прискорити процес!'
      }
    ]
  },
  {
    id: 'bishop',
    number: 2,
    name: 'Слон',
    subtitle: 'Переміщається діагоналями',
    icon: 'wB',
    levels: [
      {
        fen: '8/8/8/8/8/8/1B6/8',
        stars: ['d4', 'c5', 'a7', 'f2', 'g1'],
        text: 'Чим менше ходів ви зробите, тим більше очок ви отримаєте!'
      },
      {
        fen: '8/8/8/8/8/4B3/8/8',
        stars: ['b6', 'e3', 'h6', 'a1', 'c1'],
        text: 'Зберіть усі зірки!'
      },
      {
        fen: '8/8/8/8/8/8/2B5/8',
        stars: ['b3', 'd3', 'c4', 'b1', 'e1'],
        text: 'Зберіть усі зірки!'
      },
      {
        fen: '8/8/8/8/8/3B4/8/2B5',
        stars: ['c5', 'e5', 'e3', 'c3', 'f6', 'g7', 'b2', 'd2'],
        text: 'Поля білого кольору контролює один слон, поля чорного кольору — інший. Вам потрібні обидва!'
      }
    ]
  },
  {
    id: 'queen',
    number: 3,
    name: 'Ферзь',
    subtitle: 'Ферзь = тура + слон',
    icon: 'wQ',
    levels: [
      {
        fen: '8/8/8/8/8/8/4Q3/8',
        stars: ['a6', 'e6', 'h6', 'e1'],
        text: 'Зберіть усі зірки!'
      },
      {
        fen: '8/8/8/8/8/8/8/3Q4',
        stars: ['a4', 'd7', 'h4', 'e1'],
        text: 'Зберіть усі зірки!'
      },
      {
        fen: '8/8/8/8/8/8/8/7Q',
        stars: ['a1', 'a8', 'h8', 'd5', 'b3'],
        text: 'Зберіть усі зірки!'
      },
      {
        fen: '8/8/8/8/8/8/8/3Q4',
        stars: ['g7', 'h7', 'h4', 'b5', 'c2', 'g2'],
        text: 'Зберіть усі зірки!'
      }
    ]
  },
  {
    id: 'king',
    number: 4,
    name: 'Король',
    subtitle: 'Найважливіша фігура',
    icon: 'wK',
    levels: [
      {
        fen: '8/8/8/8/4K3/8/8/8',
        stars: ['e5'],
        text: 'Король ходить на одну клітинку в будь-якому напрямку!'
      },
      {
        fen: '8/8/8/8/8/8/1K6/8',
        stars: ['c3'],
        text: 'Дійдіть королем до зірки!'
      },
      {
        fen: '8/8/8/8/3K4/8/8/8',
        stars: ['e4', 'f5', 'g5', 'g4', 'f3', 'e3'],
        text: 'Зберіть усі зірки! Не поспішайте.'
      }
    ]
  },
  {
    id: 'knight',
    number: 5,
    name: 'Кінь',
    subtitle: 'Він ходить літерою «Г»',
    icon: 'wN',
    levels: [
      {
        fen: '8/8/8/8/8/8/8/1N6',
        stars: ['c3', 'd5', 'f4', 'e2', 'g3'],
        text: 'Зберіть усі зірки!'
      },
      {
        fen: '8/8/8/8/3N4/8/8/8',
        stars: ['e6', 'c6', 'b5', 'b3', 'c2', 'e2', 'f3', 'f5'],
        text: 'Кінь може стрибати через перешкоди! Виберіться та зберіть усі зірки!'
      },
      {
        fen: '8/8/8/8/4N3/8/8/8',
        stars: ['f6', 'g4', 'f2', 'd2', 'c4', 'd6', 'g7'],
        text: 'Зберіть усі зірки!'
      }
    ]
  },
  {
    id: 'pawn',
    number: 6,
    name: 'Пішак',
    subtitle: 'Ходить лише вперед',
    icon: 'wP',
    levels: [
      {
        fen: '8/8/8/8/8/8/4P3/8',
        stars: ['e8'],
        text: 'Пішаки ходять лише на одне поле вперед. Але досягнувши кінця дошки, вони перетворюються на сильну фігуру!'
      },
      {
        fen: '8/8/8/8/8/8/3P4/8',
        stars: ['d8', 'c6', 'b4', 'e5', 'f7'],
        text: 'У більшості випадків краще перетворити на ферзя. Але іноді перетворення в коня може бути кориснішим!'
      },
      {
        fen: '8/8/8/8/8/2p5/1P6/8',
        stars: ['c3', 'b4'],
        text: 'Пішаки рухаються вперед, але б’ють по діагоналі!'
      },
      {
        fen: '8/8/8/8/8/8/PPP3P1/8',
        stars: ['a5', 'b5', 'c5', 'g4'],
        text: 'Використовуйте всіх пішаків! Необов’язково перетворюватись.'
      },
      {
        fen: '8/8/8/8/8/8/2PPP3/8',
        stars: ['c5', 'd5', 'e5', 'e6'],
        text: 'Пішак на першому ходу може ходити на два поля вперед! Зберіть усі зірки!'
      }
    ]
  }
]

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const PRAISES = ['Чудово!', 'Так, так, так!', 'Прекрасно!', 'Добре!', 'Успіх.', 'Ви молодці!']

// === СТАН ПОТОЧНОЇ ГРИ ===
const activeStageId = ref('rook')
const activeLevelIdx = ref(0)
const board = ref({}) // { 'e2': 'wR', ... }
const stars = ref(new Set())
const selectedSq = ref(null)
const lastMove = ref(null) // { from, to }
const movesCount = ref(0)
const levelFeedback = ref('')
const stageCompletedModal = ref(false)
const pendingPromotion = ref(null) // { from, to }

const activeStage = computed(() =>
  PIECES_STAGES.find((s) => s.id === activeStageId.value) || PIECES_STAGES[0]
)
const activeLevel = computed(() =>
  activeStage.value.levels[activeLevelIdx.value] || activeStage.value.levels[0]
)

const getPieceImg = (code) =>
  `https://lichess1.org/assets/_Q6w6Y9/piece/cburnett/${code}.svg`

const sqToCoords = (sq) => ({ f: FILES.indexOf(sq[0]), r: Number(sq[1]) - 1 })
const coordsToSq = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? `${FILES[f]}${r + 1}` : null)

const parseFenToMap = (fen) => {
  const map = {}
  const rows = fen.split(' ')[0].split('/')
  for (let rIdx = 0; rIdx < 8; rIdx++) {
    let f = 0
    const rank = 8 - rIdx
    for (const ch of rows[rIdx] || '') {
      if (/[1-8]/.test(ch)) {
        f += Number(ch)
      } else {
        const color = ch === ch.toUpperCase() ? 'w' : 'b'
        map[`${FILES[f]}${rank}`] = `${color}${ch.toUpperCase()}`
        f++
      }
    }
  }
  return map
}

const loadLevel = (stageId, levelIdx) => {
  activeStageId.value = stageId
  activeLevelIdx.value = levelIdx
  stageCompletedModal.value = false
  pendingPromotion.value = null
  levelFeedback.value = ''
  selectedSq.value = null
  lastMove.value = null
  movesCount.value = 0

  const stage = PIECES_STAGES.find((s) => s.id === stageId)
  const lvl = stage.levels[levelIdx]
  board.value = parseFenToMap(lvl.fen)
  stars.value = new Set(lvl.stars)
}

// Завантажуємо перший рівень одразу
loadLevel('rook', 0)

// === РОЗРАХУНОК ДОЗВОЛЕНИХ ХОДІВ ===
const getLegalMoves = (fromSq) => {
  const piece = board.value[fromSq]
  if (!piece || !piece.startsWith('w')) return []
  const type = piece[1]
  const { f, r } = sqToCoords(fromSq)
  const moves = []

  const pushSlide = (dirs) => {
    for (const [df, dr] of dirs) {
      let nf = f + df
      let nr = r + dr
      while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
        const sq = coordsToSq(nf, nr)
        const target = board.value[sq]
        if (!target) {
          moves.push(sq)
        } else {
          if (target.startsWith('b')) moves.push(sq)
          break
        }
        nf += df
        nr += dr
      }
    }
  }

  if (type === 'R') {
    pushSlide([[1, 0], [-1, 0], [0, 1], [0, -1]])
  } else if (type === 'B') {
    pushSlide([[1, 1], [1, -1], [-1, 1], [-1, -1]])
  } else if (type === 'Q') {
    pushSlide([
      [1, 0], [-1, 0], [0, 1], [0, -1],
      [1, 1], [1, -1], [-1, 1], [-1, -1]
    ])
  } else if (type === 'K') {
    for (let df = -1; df <= 1; df++) {
      for (let dr = -1; dr <= 1; dr++) {
        if (df === 0 && dr === 0) continue
        const sq = coordsToSq(f + df, r + dr)
        if (sq && (!board.value[sq] || board.value[sq].startsWith('b'))) {
          moves.push(sq)
        }
      }
    }
  } else if (type === 'N') {
    const jumps = [
      [1, 2], [2, 1], [2, -1], [1, -2],
      [-1, -2], [-2, -1], [-2, 1], [-1, 2]
    ]
    for (const [df, dr] of jumps) {
      const sq = coordsToSq(f + df, r + dr)
      if (sq && (!board.value[sq] || board.value[sq].startsWith('b'))) {
        moves.push(sq)
      }
    }
  } else if (type === 'P') {
    // 1 клітинка вперед
    const oneUp = coordsToSq(f, r + 1)
    if (oneUp && !board.value[oneUp]) {
      moves.push(oneUp)
      // 2 клітинки вперед з 2-ї горизонталі
      if (r === 1) {
        const twoUp = coordsToSq(f, r + 2)
        if (twoUp && !board.value[twoUp]) moves.push(twoUp)
      }
    }
    // Взяття по діагоналі
    for (const df of [-1, 1]) {
      const capSq = coordsToSq(f + df, r + 1)
      if (capSq && (board.value[capSq]?.startsWith('b') || stars.value.has(capSq))) {
        moves.push(capSq)
      }
    }
  }

  return moves
}

const legalMoves = computed(() =>
  selectedSq.value ? new Set(getLegalMoves(selectedSq.value)) : new Set()
)

// === ХІД ПО КЛІТИНЦІ ===
const handleSquareClick = (sq) => {
  if (stageCompletedModal.value || pendingPromotion.value) return
  const piece = board.value[sq]

  // Якщо клікнули на допустимий хід
  if (selectedSq.value && legalMoves.value.has(sq)) {
    const movingPiece = board.value[selectedSq.value]
    const rank = Number(sq[1])

    // Якщо це пішак і він доходить до 8-ї горизонталі — питаємо перетворення
    if (movingPiece === 'wP' && rank === 8) {
      pendingPromotion.value = { from: selectedSq.value, to: sq }
      return
    }

    executeMove(selectedSq.value, sq, movingPiece)
    return
  }

  // Інакше обираємо свою білу фігуру
  if (piece && piece.startsWith('w')) {
    selectedSq.value = selectedSq.value === sq ? null : sq
  } else {
    selectedSq.value = null
  }
}

const executeMove = (from, to, finalPiece) => {
  const nextBoard = { ...board.value }
  delete nextBoard[from]
  nextBoard[to] = finalPiece
  board.value = nextBoard

  lastMove.value = { from, to }
  selectedSq.value = null
  movesCount.value++

  if (stars.value.has(to)) {
    const nextStars = new Set(stars.value)
    nextStars.delete(to)
    stars.value = nextStars
  }

  // Перевірка завершення рівня
  if (stars.value.size === 0) {
    levelFeedback.value = PRAISES[activeLevelIdx.value % PRAISES.length]

    const prevDone = progressMap.value[activeStage.value.id] || 0
    if (activeLevelIdx.value + 1 > prevDone) {
      progressMap.value = {
        ...progressMap.value,
        [activeStage.value.id]: activeLevelIdx.value + 1
      }
      saveProgress()
    }

    setTimeout(() => {
      if (activeLevelIdx.value + 1 < activeStage.value.levels.length) {
        loadLevel(activeStage.value.id, activeLevelIdx.value + 1)
      } else {
        stageCompletedModal.value = true
      }
    }, 650)
  }
}

const confirmPromotion = (type) => {
  if (!pendingPromotion.value) return
  const { from, to } = pendingPromotion.value
  pendingPromotion.value = null
  executeMove(from, to, `w${type}`)
}

const goNextStage = () => {
  const idx = PIECES_STAGES.findIndex((s) => s.id === activeStageId.value)
  const next = PIECES_STAGES[(idx + 1) % PIECES_STAGES.length]
  loadLevel(next.id, 0)
}

const getStageStarsCount = (stageId) => {
  const stage = PIECES_STAGES.find((s) => s.id === stageId)
  if (!stage) return 0
  const done = progressMap.value[stageId] || 0
  if (done >= stage.levels.length) return 3
  if (done >= Math.ceil(stage.levels.length * 0.6)) return 2
  if (done > 0) return 1
  return 0
}

const boardSquares = computed(() => {
  const list = []
  for (let rIdx = 0; rIdx < 8; rIdx++) {
    const rank = 8 - rIdx
    for (let fIdx = 0; fIdx < 8; fIdx++) {
      const file = FILES[fIdx]
      list.push({
        sq: `${file}${rank}`,
        rank,
        file,
        isLight: (rIdx + fIdx) % 2 === 0,
        showRank: fIdx === 7,
        showFile: rIdx === 7
      })
    }
  }
  return list
})
</script>

<template>
  <div class="learn-wrap">
    <!-- ЛІВИЙ СПИСОК ЕТАПІВ (ЯК НА LICHESS) -->
    <aside class="stages-sidebar">
      <div class="stages-head">
        <span>♟️</span>
        <span>Шахові фігури</span>
      </div>

      <button
        v-for="stage in PIECES_STAGES"
        :key="stage.id"
        type="button"
        class="stage-row"
        :class="{ active: activeStageId === stage.id }"
        @click="loadLevel(stage.id, 0)"
      >
        <img :src="getPieceImg(stage.icon)" :alt="stage.name" class="stage-mini-icon" />
        <span class="stage-name">{{ stage.name }}</span>
        <span class="stage-stars">
          <span
            v-for="n in 3"
            :key="n"
            :class="n <= getStageStarsCount(stage.id) ? 'star-on' : 'star-off'"
          >
            ★
          </span>
        </span>
      </button>

      <div class="other-groups">
        <button type="button" class="other-btn" @click="emit('open-puzzles', 'rated')">
          🧩 Основи та задачі
        </button>
        <button type="button" class="other-btn" @click="emit('open-analysis')">
          🔍 Аналіз партій
        </button>
      </div>
    </aside>

    <!-- ЦЕНТР: ІНТЕРАКТИВНА ДОШКА 8x8 -->
    <main class="board-stage">
      <div class="chess-board">
        <div
          v-for="cell in boardSquares"
          :key="cell.sq"
          class="sq"
          :class="{
            light: cell.isLight,
            dark: !cell.isLight,
            selected: selectedSq === cell.sq,
            last: lastMove && (lastMove.from === cell.sq || lastMove.to === cell.sq),
            clickable: legalMoves.has(cell.sq) || board[cell.sq]?.startsWith('w')
          }"
          @click="handleSquareClick(cell.sq)"
        >
          <!-- Зірка -->
          <div v-if="stars.has(cell.sq)" class="star-target">⭐</div>

          <!-- Зелена крапка дозволеного ходу -->
          <div
            v-if="legalMoves.has(cell.sq) && !board[cell.sq]"
            class="move-dot"
          ></div>

          <!-- Рамка для взяття -->
          <div
            v-if="legalMoves.has(cell.sq) && board[cell.sq]"
            class="capture-ring"
          ></div>

          <!-- Фігура -->
          <img
            v-if="board[cell.sq]"
            :src="getPieceImg(board[cell.sq])"
            :alt="board[cell.sq]"
            class="piece-img"
            draggable="false"
          />

          <span v-if="cell.showRank" class="coord-rank">{{ cell.rank }}</span>
          <span v-if="cell.showFile" class="coord-file">{{ cell.file }}</span>
        </div>

        <!-- Модальне вікно «Перетворення пішака» -->
        <div v-if="pendingPromotion" class="promo-overlay">
          <div class="promo-card">
            <h3>Перетворення пішака</h3>
            <p>Оберіть фігуру, яку захочете!</p>
            <div class="promo-choices">
              <button
                v-for="opt in ['Q', 'N', 'R', 'B']"
                :key="opt"
                type="button"
                class="promo-btn"
                @click="confirmPromotion(opt)"
              >
                <img :src="getPieceImg('w' + opt)" :alt="opt" />
              </button>
            </div>
          </div>
        </div>

        <!-- Модальне вікно «Етап завершено» -->
        <div v-if="stageCompletedModal" class="promo-overlay">
          <div class="complete-card">
            <div class="big-stars">★★★</div>
            <h3>Етап {{ activeStage.number }} завершено</h3>
            <p>Вітаємо, ви навчилися ходити фігурою «{{ activeStage.name }}»!</p>
            <div class="complete-actions">
              <button type="button" class="btn-primary" @click="goNextStage">
                ДАЛІ ЙТИ →
              </button>
              <button
                type="button"
                class="btn-secondary"
                @click="loadLevel(activeStage.id, 0)"
              >
                ↺ ПРОЙТИ ЩЕ РАЗ
              </button>
            </div>
          </div>
        </div>
      </div>
    </main>

    <!-- ПРАВА ПАНЕЛЬ: ІНСТРУКЦІЯ ТА ПРОГРЕС -->
    <aside class="info-panel">
      <div class="piece-header">
        <img :src="getPieceImg(activeStage.icon)" :alt="activeStage.name" class="piece-big-ico" />
        <div>
          <h2>{{ activeStage.name }}</h2>
          <span>{{ activeStage.subtitle }}</span>
        </div>
      </div>

      <div v-if="levelFeedback" class="praise-banner">
        <strong>{{ levelFeedback }}</strong>
        <div class="praise-stars">★★★</div>
      </div>

      <div v-else class="instruction-box">
        <p>{{ activeLevel.text }}</p>
      </div>

      <!-- Індикатор рівнів -->
      <div class="levels-progress">
        <button
          v-for="(lvl, idx) in activeStage.levels"
          :key="idx"
          type="button"
          class="lvl-pill"
          :class="{
            current: idx === activeLevelIdx,
            done: idx < (progressMap[activeStage.id] || 0)
          }"
          @click="loadLevel(activeStage.id, idx)"
        >
          {{ idx < (progressMap[activeStage.id] || 0) ? '★' : idx + 1 }}
        </button>
      </div>

      <div class="stats-row">
        <span>Рівень: <strong>{{ activeLevelIdx + 1 }} / {{ activeStage.levels.length }}</strong></span>
        <span>Ходів: <strong>{{ movesCount }}</strong></span>
      </div>

      <button type="button" class="btn-reset" @click="loadLevel(activeStage.id, activeLevelIdx)">
        ↺ Скинути рівень
      </button>
    </aside>
  </div>
</template>

<style scoped>
.learn-wrap {
  display: grid;
  grid-template-columns: 230px minmax(300px, 560px) 270px;
  gap: 20px;
  justify-content: center;
  align-items: start;
  max-width: 1180px;
  margin: 0 auto;
  padding: 24px 16px 40px;
  color: #ffffff;
}

/* ЛІВА ПАНЕЛЬ */
.stages-sidebar {
  background: #211f1c;
  border: 1px solid #35322e;
  border-radius: 12px;
  overflow: hidden;
}

.stages-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 14px;
  font-size: 13.5px;
  font-weight: 800;
  color: #d6d3d1;
  background: #191815;
  border-bottom: 1px solid #2e2b27;
}

.stage-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 14px;
  background: transparent;
  border: none;
  border-bottom: 1px solid #2a2824;
  color: #d6d3d1;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  text-align: left;
}

.stage-row:hover {
  background: #2a2824;
}

.stage-row.active {
  background: rgba(129, 182, 76, 0.18);
  color: #ffffff;
  border-left: 3px solid #81b64c;
}

.stage-mini-icon {
  width: 24px;
  height: 24px;
  object-fit: contain;
}

.stage-name {
  flex: 1;
}

.stage-stars {
  font-size: 12px;
  letter-spacing: 1px;
}

.star-on {
  color: #f59e0b;
}

.star-off {
  color: #4b4844;
}

.other-groups {
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.other-btn {
  width: 100%;
  background: #2b2926;
  border: 1px solid #3c3a37;
  color: #d6d3d1;
  border-radius: 7px;
  padding: 8px 10px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  text-align: left;
}

/* ДОШКА 8x8 */
.board-stage {
  width: 100%;
}

.chess-board {
  position: relative;
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  grid-template-rows: repeat(8, 1fr);
  width: 100%;
  aspect-ratio: 1 / 1;
  border-radius: 8px;
  overflow: hidden;
  border: 3px solid #3c3a37;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
}

.sq {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  user-select: none;
}

.sq.light {
  background: #f0d9b5;
}

.sq.dark {
  background: #b58863;
}

.sq.selected {
  background: rgba(129, 182, 76, 0.72) !important;
}

.sq.last {
  box-shadow: inset 0 0 0 999px rgba(155, 199, 0, 0.35);
}

.sq.clickable {
  cursor: pointer;
}

.piece-img {
  width: 84%;
  height: 84%;
  object-fit: contain;
  position: relative;
  z-index: 2;
  pointer-events: none;
}

.star-target {
  position: absolute;
  font-size: 28px;
  z-index: 1;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.35));
  animation: pulseStar 1.4s ease-in-out infinite;
}

@keyframes pulseStar {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.12); }
}

.move-dot {
  width: 28%;
  height: 28%;
  border-radius: 50%;
  background: rgba(20, 85, 30, 0.55);
  z-index: 3;
}

.capture-ring {
  position: absolute;
  inset: 4px;
  border-radius: 50%;
  border: 5px solid rgba(20, 85, 30, 0.55);
  z-index: 3;
}

.coord-rank {
  position: absolute;
  top: 2px;
  right: 3px;
  font-size: 10px;
  font-weight: 800;
  color: rgba(0, 0, 0, 0.45);
}

.coord-file {
  position: absolute;
  bottom: 2px;
  left: 3px;
  font-size: 10px;
  font-weight: 800;
  color: rgba(0, 0, 0, 0.45);
}

/* МОДАЛКИ */
.promo-overlay {
  position: absolute;
  inset: 0;
  background: rgba(17, 17, 16, 0.82);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 20;
  padding: 16px;
}

.promo-card,
.complete-card {
  background: #24221f;
  border: 1px solid #413d38;
  border-radius: 14px;
  padding: 22px 24px;
  text-align: center;
  max-width: 340px;
  width: 100%;
}

.promo-card h3,
.complete-card h3 {
  margin: 0 0 6px;
  font-size: 20px;
  font-weight: 900;
}

.promo-card p,
.complete-card p {
  margin: 0 0 16px;
  font-size: 13.5px;
  color: #a8a29e;
}

.promo-choices {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.promo-btn {
  background: #312e2b;
  border: 2px solid #45423e;
  border-radius: 10px;
  padding: 8px;
  cursor: pointer;
}

.promo-btn:hover {
  border-color: #81b64c;
  background: #3b3733;
}

.promo-btn img {
  width: 100%;
  height: auto;
}

.big-stars {
  font-size: 38px;
  color: #f59e0b;
  letter-spacing: 6px;
  margin-bottom: 6px;
}

.complete-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.btn-primary {
  background: #3b82f6;
  color: #ffffff;
  border: none;
  border-radius: 8px;
  padding: 10px 14px;
  font-weight: 900;
  cursor: pointer;
}

.btn-secondary {
  background: #312e2b;
  color: #ffffff;
  border: 1px solid #45423e;
  border-radius: 8px;
  padding: 9px 14px;
  font-weight: 700;
  cursor: pointer;
}

/* ПРАВА ПАНЕЛЬ */
.info-panel {
  background: #211f1c;
  border: 1px solid #35322e;
  border-radius: 12px;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.piece-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid #2e2b27;
}

.piece-big-ico {
  width: 48px;
  height: 48px;
  background: #2d2a26;
  border-radius: 10px;
  padding: 4px;
}

.piece-header h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 900;
}

.piece-header span {
  font-size: 12.5px;
  color: #989795;
}

.praise-banner {
  background: #629924;
  border-radius: 10px;
  padding: 14px;
  text-align: center;
  font-size: 20px;
}

.praise-stars {
  color: #fde047;
  font-size: 22px;
  letter-spacing: 4px;
  margin-top: 4px;
}

.instruction-box {
  background: #171614;
  border: 1px solid #2e2b27;
  border-radius: 10px;
  padding: 14px;
}

.instruction-box p {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: #e5e7eb;
}

.levels-progress {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.lvl-pill {
  flex: 1;
  min-width: 36px;
  height: 32px;
  border-radius: 6px;
  border: 1px solid #3c3a37;
  background: #2b2926;
  color: #989795;
  font-weight: 800;
  cursor: pointer;
}

.lvl-pill.current {
  border-color: #3b82f6;
  background: #3b82f6;
  color: #ffffff;
}

.lvl-pill.done {
  border-color: #81b64c;
  background: rgba(129, 182, 76, 0.25);
  color: #fde047;
}

.stats-row {
  display: flex;
  justify-content: space-between;
  font-size: 12.5px;
  color: #989795;
}

.stats-row strong {
  color: #ffffff;
}

.btn-reset {
  width: 100%;
  background: #2b2926;
  border: 1px solid #413d38;
  color: #d6d3d1;
  border-radius: 8px;
  padding: 9px;
  font-weight: 700;
  cursor: pointer;
}

.btn-reset:hover {
  background: #383531;
}

@media (max-width: 980px) {
  .learn-wrap {
    grid-template-columns: 1fr;
  }
  .chess-board {
    max-width: 480px;
    margin: 0 auto;
  }
}
</style>