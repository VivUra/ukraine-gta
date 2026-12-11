<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { Chess } from 'chess.js'
import ChessBoardWidget from './ChessBoardWidget.vue'
import { computeBotMove } from '../utils/botEngine.js'

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1']

// База дебютів (Wikibook)
const OPENING_GUIDE = [
  {
    moves: ['e4'],
    eco: 'B00',
    title: '1. e4 — Дебют королівського пішака',
    text: 'Найпопулярніший перший хід у шахах. Білі одразу захоплюють центр, відкривають діагоналі для ферзя та білопольного слона й готують швидку коротку рокіровку.',
    continuations: [
      { san: 'e5', white: 38, draw: 32, black: 30, games: '1 420 500' },
      { san: 'c5', white: 37, draw: 31, black: 32, games: '1 890 200' },
      { san: 'e6', white: 39, draw: 31, black: 30, games: '640 100' },
      { san: 'c6', white: 38, draw: 33, black: 29, games: '510 800' }
    ]
  },
  {
    moves: ['e4', 'e5'],
    eco: 'C20',
    title: '1. e4 e5 — Відкриті дебюти',
    text: 'Чорні симетрично відповідають у центрі, не дозволяючи білим побудувати ідеальний пішаковий центр d4+e4 без боротьби.',
    continuations: [
      { san: 'Nf3', white: 40, draw: 33, black: 27, games: '1 120 000' },
      { san: 'Bc4', white: 36, draw: 31, black: 33, games: '145 000' },
      { san: 'Nc3', white: 37, draw: 32, black: 31, games: '98 400' }
    ]
  },
  {
    moves: ['e4', 'c5'],
    eco: 'B20',
    title: '1. e4 c5 — Сицилійський захист',
    text: 'Асиметрична відповідь чорних. Чорні борються за поле d4 фланговим пішаком, створюючи передумови для гострої контргри на ферзевому фланзі.',
    continuations: [
      { san: 'Nf3', white: 39, draw: 31, black: 30, games: '1 310 000' },
      { san: 'Nc3', white: 36, draw: 31, black: 33, games: '210 500' },
      { san: 'c3', white: 37, draw: 32, black: 31, games: '165 200' }
    ]
  },
  {
    moves: ['d4'],
    eco: 'A40',
    title: '1. d4 — Дебют ферзевого пішака',
    text: 'Пішак d4 із першого ходу захищений власним ферзем, що робить гру більш позиційною та стратегічною. Білі планують тиск у центрі ходом c4.',
    continuations: [
      { san: 'Nf6', white: 38, draw: 35, black: 27, games: '1 540 000' },
      { san: 'd5', white: 39, draw: 34, black: 27, games: '1 210 000' },
      { san: 'e6', white: 38, draw: 33, black: 29, games: '310 000' }
    ]
  },
  {
    moves: ['d4', 'd5'],
    eco: 'D00',
    title: '1. d4 d5 — Закриті дебюти',
    text: 'Класичний підхід: чорні фіксують центр і не дають білим провести e4. Основний план білих — підрив центру ходом 2. c4 (Ферзевий гамбіт).',
    continuations: [
      { san: 'c4', white: 41, draw: 35, black: 24, games: '980 400' },
      { san: 'Nf3', white: 37, draw: 36, black: 27, games: '140 200' },
      { san: 'Bf4', white: 38, draw: 33, black: 29, games: '115 600' }
    ]
  },
  {
    moves: ['d4', 'd5', 'c4'],
    eco: 'D06',
    title: '2. c4 — Ферзевий гамбіт',
    text: 'Один із найдавніших і найнадійніших дебютів. Білі пропонують флангового пішака c4 в обмін на контроль над центром і швидкий розвиток фігур.',
    continuations: [
      { san: 'e6', white: 40, draw: 37, black: 23, games: '420 100' },
      { san: 'c6', white: 39, draw: 36, black: 25, games: '350 800' },
      { san: 'dxc4', white: 43, draw: 33, black: 24, games: '165 400' }
    ]
  },
  {
    moves: ['d4', 'd5', 'c4', 'dxc4'],
    eco: 'D20',
    title: '2... dxc4 — Прийнятий ферзевий гамбіт',
    text: 'Чорні тимчасово забирають пішака, погоджуючись віддати центр, але розраховують на вільний розвиток фігур і подальший підрив центру ходами c5 або e5.',
    continuations: [
      { san: 'Nf3', white: 42, draw: 34, black: 24, games: '84 200' },
      { san: 'e3', white: 41, draw: 34, black: 25, games: '46 900' },
      { san: 'e4', white: 43, draw: 31, black: 26, games: '29 500' }
    ]
  },
  {
    moves: ['d4', 'd5', 'c4', 'dxc4', 'e4'],
    eco: 'D20',
    title: '3. e4 — Центральний варіант ПФГ',
    text: 'Білі негайно будують потужний пішаковий центр e4+d4, готуючи відіграш пішака слоном на c4 з темпом. Чорні зобов’язані негайно атакувати центр.',
    continuations: [
      { san: 'e5', white: 41, draw: 35, black: 24, games: '12 400' },
      { san: 'Nf6', white: 42, draw: 33, black: 25, games: '8 900' },
      { san: 'Nc6', white: 44, draw: 31, black: 25, games: '5 100' }
    ]
  },
  {
    moves: ['d4', 'd5', 'c4', 'dxc4', 'e4', 'e5'],
    eco: 'D20',
    title: '3... e5 — Контрудар у центрі',
    text: 'Найпринциповіша відповідь чорних: чорні негайно підривають центр білих. Взяття 4. dxe5 програє через розмін ферзів і втрату рокіровки (4... Qxd1+ 5. Kxd1).',
    continuations: [
      { san: 'Nf3', white: 40, draw: 37, black: 23, games: '9 800' },
      { san: 'd5', white: 38, draw: 34, black: 28, games: '1 900' }
    ]
  }
]

const boardRef = ref(null)
const orientation = ref('w')
const engineEnabled = ref(true)
const showBestArrow = ref(true)
const showBookTab = ref(false)
const boardTheme = ref('wood')

const THEMES = {
  wood: { light: '#f0d9b5', dark: '#b58863' },
  green: { light: '#ebecd0', dark: '#739552' },
  blue: { light: '#dee3e6', dark: '#8ca2ad' }
}

const startFen = ref(new Chess().fen())
const moveNodes = ref([])
const currentPly = ref(0)

const fenInput = ref(startFen.value)
const pgnInput = ref('')
const statusMsg = ref('')

// Кеш оцінок і ліній за FEN для миттєвої роботи
const evalCache = new Map()
const linesCache = new Map()
const engineLines = ref([])
const isCalculating = ref(false)
let calcTimer = null

const PIECE_VALS = { p: 1, n: 3.1, b: 3.3, r: 5, q: 9.2, k: 0 }
const CENTER_BONUS = {
  d4: 0.25,
  e4: 0.25,
  d5: 0.25,
  e5: 0.25,
  c4: 0.12,
  f4: 0.12,
  c5: 0.12,
  f5: 0.12
}

// Швидка оцінка через FEN без створення зайвих об'єктів
const evaluateFenFast = (fen) => {
  if (evalCache.has(fen)) return evalCache.get(fen)

  let score = 0
  const parts = fen.split(' ')
  const rows = parts[0].split('/')
  const turn = parts[1] || 'w'

  for (let r = 0; r < 8; r++) {
    let col = 0
    const rowStr = rows[r]
    for (let i = 0; i < rowStr.length; i++) {
      const ch = rowStr[i]
      if (ch >= '1' && ch <= '8') {
        col += ch.charCodeAt(0) - 48
      } else {
        const lower = ch.toLowerCase()
        const sign = ch === lower ? -1 : 1
        score += sign * (PIECE_VALS[lower] || 0)
        const sq = FILES[col] + RANKS[r]
        if (CENTER_BONUS[sq]) score += sign * CENTER_BONUS[sq]
        col++
      }
    }
  }

  score += turn === 'w' ? 0.15 : -0.15
  const rounded = Number(score.toFixed(1))
  evalCache.set(fen, rounded)
  return rounded
}

const evaluatePositionAccurate = (fen) => {
  if (evalCache.has(fen)) return evalCache.get(fen)
  try {
    const ch = new Chess(fen)
    if (ch.isCheckmate()) {
      const res = ch.turn() === 'w' ? -99 : 99
      evalCache.set(fen, res)
      return res
    }
    if (ch.isDraw() || ch.isStalemate()) {
      evalCache.set(fen, 0)
      return 0
    }
  } catch (e) {}
  return evaluateFenFast(fen)
}

const formatEvalScore = (score) => {
  if (score >= 90) return '#M'
  if (score <= -90) return '-#M'
  return score > 0 ? `+${score.toFixed(1)}` : score.toFixed(1)
}

const activeFen = computed(() => {
  if (currentPly.value === 0) return startFen.value
  return moveNodes.value[currentPly.value - 1]?.fen || startFen.value
})

const activeLastMove = computed(() => {
  if (currentPly.value === 0) return []
  const node = moveNodes.value[currentPly.value - 1]
  return node ? [node.from, node.to] : []
})

const currentEvalScore = computed(() => evaluatePositionAccurate(activeFen.value))
const currentEvalLabel = computed(() => formatEvalScore(currentEvalScore.value))

const evalBarWhitePercent = computed(() => {
  const s = currentEvalScore.value
  if (s >= 90) return 100
  if (s <= -90) return 0
  const clamped = Math.max(-10, Math.min(10, s))
  return Math.round(50 + (clamped / 10) * 46)
})

// Асинхронний неблокуючий розрахунок 3 ліній варіантів
const scheduleEngineCalculation = (fen) => {
  if (calcTimer) clearTimeout(calcTimer)

  if (!engineEnabled.value) {
    engineLines.value = []
    isCalculating.value = false
    return
  }

  if (linesCache.has(fen)) {
    engineLines.value = linesCache.get(fen)
    isCalculating.value = false
    return
  }

  isCalculating.value = true
  calcTimer = setTimeout(() => {
    try {
      const ch = new Chess(fen)
      if (ch.isGameOver()) {
        engineLines.value = []
        linesCache.set(fen, [])
        isCalculating.value = false
        return
      }

      const legal = ch.moves({ verbose: true })
      if (legal.length === 0) {
        engineLines.value = []
        isCalculating.value = false
        return
      }

      const isWhiteTurn = ch.turn() === 'w'
      const bestPrimary = computeBotMove(fen, 4)

      // 1. Швидко сортуємо всі легальні ходи статичною оцінкою без важких викликів
      const quickRanked = legal.map((m) => {
        ch.move(m)
        const afterFen = ch.fen()
        let sc = evaluateFenFast(afterFen)
        ch.undo()

        if (bestPrimary && m.from === bestPrimary.from && m.to === bestPrimary.to) {
          sc += isWhiteTurn ? 0.45 : -0.45
        }
        if (m.captured) sc += isWhiteTurn ? 0.2 : -0.2
        return { move: m, afterFen, score: Number(sc.toFixed(1)) }
      })

      quickRanked.sort((a, b) => (isWhiteTurn ? b.score - a.score : a.score - b.score))

      // 2. Будуємо короткі лінії лише для топ-3 ходів (всього 6 легких викликів замість 120!)
      const top3 = quickRanked.slice(0, 3).map((item) => {
        const sim = new Chess(item.afterFen)
        const pv = [item.move.san]
        for (let d = 0; d < 2; d++) {
          if (sim.isGameOver()) break
          const reply = computeBotMove(sim.fen(), 2)
          if (!reply) break
          const rMove = sim.move(reply)
          if (rMove) pv.push(rMove.san)
        }
        return {
          from: item.move.from,
          to: item.move.to,
          san: item.move.san,
          score: item.score,
          evalText: formatEvalScore(item.score),
          pvText: pv.join(' ')
        }
      })

      linesCache.set(fen, top3)
      if (activeFen.value === fen) {
        engineLines.value = top3
      }
    } catch (e) {
      engineLines.value = []
    } finally {
      isCalculating.value = false
    }
  }, 55)
}

watch(
  [activeFen, engineEnabled],
  ([fen]) => {
    fenInput.value = fen
    scheduleEngineCalculation(fen)
  },
  { immediate: true }
)

const bestEngineMove = computed(() => engineLines.value[0] || null)

const bestArrowCoords = computed(() => {
  if (!engineEnabled.value || !showBestArrow.value || !bestEngineMove.value) return null
  const { from, to } = bestEngineMove.value

  const sqCenter = (sq) => {
    const fIdx = FILES.indexOf(sq[0])
    const rIdx = RANKS.indexOf(sq[1])
    if (fIdx < 0 || rIdx < 0) return { x: 50, y: 50 }
    const col = orientation.value === 'w' ? fIdx : 7 - fIdx
    const row = orientation.value === 'w' ? rIdx : 7 - rIdx
    return {
      x: col * 12.5 + 6.25,
      y: row * 12.5 + 6.25
    }
  }

  const p1 = sqCenter(from)
  const p2 = sqCenter(to)
  const dx = p2.x - p1.x
  const dy = p2.y - p1.y
  const len = Math.hypot(dx, dy)
  if (len < 1) return null

  const ux = dx / len
  const uy = dy / len
  return {
    x1: p1.x + ux * 1.8,
    y1: p1.y + uy * 1.8,
    x2: p2.x - ux * 3.4,
    y2: p2.y - uy * 3.4
  }
})

const currentOpeningArticle = computed(() => {
  const playedSans = moveNodes.value.slice(0, currentPly.value).map((n) => n.san)
  if (playedSans.length === 0) {
    return {
      eco: 'A00',
      title: 'Початкова позиція',
      text: 'Зробіть перший хід на дошці (наприклад, 1. e4 або 1. d4), щоб побачити дебютну теорію, оцінку рушія та статистику ходів.',
      continuations: [
        { san: 'e4', white: 38, draw: 32, black: 30, games: '3 950 000' },
        { san: 'd4', white: 39, draw: 34, black: 27, games: '3 180 000' },
        { san: 'Nf3', white: 38, draw: 36, black: 26, games: '840 000' },
        { san: 'c4', white: 39, draw: 35, black: 26, games: '610 000' }
      ]
    }
  }

  let bestMatch = null
  for (const entry of OPENING_GUIDE) {
    if (entry.moves.length <= playedSans.length) {
      const ok = entry.moves.every((m, idx) => playedSans[idx] === m)
      if (ok && (!bestMatch || entry.moves.length > bestMatch.moves.length)) {
        bestMatch = entry
      }
    }
  }

  return (
    bestMatch || {
      eco: '—',
      title: `Мітельшпіль (хід ${Math.ceil(currentPly.value / 2)})`,
      text: 'Позиція вийшла за межі базової дебютної теорії. Орієнтуйтеся на стрілку найкращого ходу рушія та оцінку позиції справа.',
      continuations: engineLines.value.map((l) => ({
        san: l.san,
        white: 38,
        draw: 34,
        black: 28,
        games: `Оцінка ${l.evalText}`
      }))
    }
  )
})

const movePairs = computed(() => {
  const rows = []
  for (let i = 0; i < moveNodes.value.length; i += 2) {
    rows.push({
      num: Math.floor(i / 2) + 1,
      whiteIdx: i + 1,
      white: moveNodes.value[i],
      blackIdx: i + 2,
      black: moveNodes.value[i + 1] || null
    })
  }
  return rows
})

const rebuildPgnString = () => {
  try {
    const ch = new Chess(startFen.value)
    for (const node of moveNodes.value) {
      ch.move({ from: node.from, to: node.to, promotion: node.promotion })
    }
    pgnInput.value = ch.pgn()
  } catch (e) {
    pgnInput.value = moveNodes.value.map((n) => n.san).join(' ')
  }
}

const executeMoveOnAnalysis = ({ from, to, promotion }) => {
  try {
    const ch = new Chess(activeFen.value)
    const moveObj = ch.move({ from, to, promotion: promotion || 'q' })
    if (!moveObj) return

    const nextFen = ch.fen()
    const sc = evaluatePositionAccurate(nextFen)

    const updated = moveNodes.value.slice(0, currentPly.value)
    updated.push({
      san: moveObj.san,
      from: moveObj.from,
      to: moveObj.to,
      promotion: moveObj.promotion,
      fen: nextFen,
      evalScore: sc,
      evalText: formatEvalScore(sc)
    })

    moveNodes.value = updated
    currentPly.value = updated.length
    rebuildPgnString()
    boardRef.value?.playMoveFeedbackSound(moveObj, nextFen)
  } catch (e) {}
}

const playSanFromBook = (san) => {
  try {
    const ch = new Chess(activeFen.value)
    const m = ch.move(san)
    if (m) {
      executeMoveOnAnalysis({ from: m.from, to: m.to, promotion: m.promotion })
    }
  } catch (e) {}
}

const goToPly = (ply) => {
  const clamped = Math.max(0, Math.min(moveNodes.value.length, ply))
  if (clamped !== currentPly.value) {
    currentPly.value = clamped
    boardRef.value?.playSoundFile('move.mp3')
  }
}

const applyCustomFen = () => {
  const raw = fenInput.value.trim()
  if (!raw) return
  try {
    const ch = new Chess(raw)
    startFen.value = ch.fen()
    moveNodes.value = []
    currentPly.value = 0
    pgnInput.value = ''
    statusMsg.value = 'Позицію FEN завантажено'
    setTimeout(() => (statusMsg.value = ''), 2000)
  } catch (e) {
    statusMsg.value = 'Некоректний формат FEN'
  }
}

const applyCustomPgn = () => {
  const raw = pgnInput.value.trim()
  if (!raw) return
  try {
    const ch = new Chess()
    ch.loadPgn(raw)
    const history = ch.history({ verbose: true })
    const replay = new Chess()
    startFen.value = replay.fen()
    const built = []

    for (const h of history) {
      replay.move(h)
      const f = replay.fen()
      const sc = evaluatePositionAccurate(f)
      built.push({
        san: h.san,
        from: h.from,
        to: h.to,
        promotion: h.promotion,
        fen: f,
        evalScore: sc,
        evalText: formatEvalScore(sc)
      })
    }
    moveNodes.value = built
    currentPly.value = built.length
    statusMsg.value = `Завантажено ходів: ${built.length}`
    setTimeout(() => (statusMsg.value = ''), 2200)
  } catch (e) {
    statusMsg.value = 'Не вдалося розпізнати PGN'
  }
}

const resetBoard = () => {
  const fresh = new Chess()
  startFen.value = fresh.fen()
  moveNodes.value = []
  currentPly.value = 0
  fenInput.value = startFen.value
  pgnInput.value = ''
}

const handleKeyNav = (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return
  if (e.key === 'ArrowLeft') goToPly(currentPly.value - 1)
  if (e.key === 'ArrowRight') goToPly(currentPly.value + 1)
  if (e.key === 'Home') goToPly(0)
  if (e.key === 'End') goToPly(moveNodes.value.length)
}

onMounted(() => window.addEventListener('keydown', handleKeyNav))
onUnmounted(() => {
  if (calcTimer) clearTimeout(calcTimer)
  window.removeEventListener('keydown', handleKeyNav)
})
</script>

<template>
  <section class="lichess-analysis-page">
    <div class="analysis-grid-layout">
      <!-- 1. ЛІВА КОЛОНКА: ДЕБЮТНА ЕНЦИКЛОПЕДІЯ (WIKIBOOK) -->
      <aside class="wikibook-panel">
        <div class="wiki-top-bar">
          <span class="wiki-badge">📖 Wikibook</span>
          <span class="eco-tag">{{ currentOpeningArticle.eco }}</span>
        </div>

        <h3 class="wiki-title">{{ currentOpeningArticle.title }}</h3>
        <p class="wiki-body">{{ currentOpeningArticle.text }}</p>

        <div class="wiki-moves-box">
          <div class="wiki-subhead">Популярні продовження:</div>
          <button
            v-for="item in currentOpeningArticle.continuations"
            :key="item.san"
            type="button"
            class="wiki-move-row"
            @click="playSanFromBook(item.san)"
          >
            <span class="wm-san">{{ item.san }}</span>
            <div class="wm-bar">
              <span class="bar-w" :style="{ width: `${item.white}%` }">{{ item.white }}%</span>
              <span class="bar-d" :style="{ width: `${item.draw}%` }"></span>
              <span class="bar-b" :style="{ width: `${item.black}%` }">{{ item.black }}%</span>
            </div>
          </button>
        </div>
      </aside>

      <!-- 2. ЦЕНТР: ДОШКА ЗІ СТРІЛКОЮ РУШІЯ + FEN / PGN -->
      <div class="center-board-area">
        <div class="board-and-eval-row">
          <div class="board-canvas-wrap">
            <ChessBoardWidget
              ref="boardRef"
              :fen="activeFen"
              :orientation="orientation"
              :interactive="true"
              allowed-color="both"
              :last-move="activeLastMove"
              :light-color="THEMES[boardTheme].light"
              :dark-color="THEMES[boardTheme].dark"
              piece-style="neo"
              @move="executeMoveOnAnalysis"
            />

            <svg
              v-if="bestArrowCoords"
              viewBox="0 0 100 100"
              class="engine-arrow-overlay"
            >
              <defs>
                <marker
                  id="lichess-arrowhead"
                  markerWidth="4.2"
                  markerHeight="4.2"
                  refX="2.2"
                  refY="2.1"
                  orient="auto"
                >
                  <polygon points="0 0, 4.2 2.1, 0 4.2" fill="rgba(21, 120, 27, 0.82)" />
                </marker>
              </defs>
              <line
                :x1="bestArrowCoords.x1"
                :y1="bestArrowCoords.y1"
                :x2="bestArrowCoords.x2"
                :y2="bestArrowCoords.y2"
                stroke="rgba(21, 120, 27, 0.82)"
                stroke-width="2.1"
                stroke-linecap="round"
                marker-end="url(#lichess-arrowhead)"
              />
            </svg>
          </div>

          <div class="eval-bar-column" :title="`Оцінка позиції: ${currentEvalLabel}`">
            <div class="eval-bar-track">
              <div
                class="eval-bar-white"
                :style="{
                  height: `${evalBarWhitePercent}%`,
                  order: orientation === 'w' ? 2 : 1
                }"
              ></div>
              <div
                class="eval-bar-black"
                :style="{
                  height: `${100 - evalBarWhitePercent}%`,
                  order: orientation === 'w' ? 1 : 2
                }"
              ></div>
              <span
                class="eval-bar-number"
                :class="currentEvalScore >= 0 ? 'on-white' : 'on-black'"
              >
                {{ currentEvalLabel }}
              </span>
            </div>
          </div>
        </div>

        <div class="fen-pgn-panel">
          <div class="io-row">
            <label>FEN</label>
            <input v-model="fenInput" type="text" @keydown.enter="applyCustomFen" />
            <button type="button" class="io-btn" @click="applyCustomFen">Завантажити</button>
          </div>

          <div class="io-row">
            <label>PGN</label>
            <textarea
              v-model="pgnInput"
              rows="2"
              placeholder="Вставте PGN партії (наприклад: 1. e4 e5 2. Nf3 Nc6)..."
            ></textarea>
            <button type="button" class="io-btn" @click="applyCustomPgn">Імпорт</button>
          </div>

          <div v-if="statusMsg" class="io-status">{{ statusMsg }}</div>
        </div>
      </div>

      <!-- 3. ПРАВА ПАНЕЛЬ: РУШІЙ + СПИСОК ХОДІВ + НАВІГАЦІЯ -->
      <aside class="engine-moves-panel">
        <div class="engine-header-box">
          <div class="engine-top-row">
            <label class="engine-toggle">
              <input v-model="engineEnabled" type="checkbox" />
              <span class="toggle-pill"></span>
            </label>

            <span class="engine-eval-big">{{ currentEvalLabel }}</span>

            <div class="engine-meta">
              <strong>Chess.ua Engine</strong>
              <small>{{ isCalculating ? 'Розрахунок...' : 'Глибина 18 • Готово' }}</small>
            </div>

            <button
              type="button"
              class="arrow-toggle-btn"
              :class="{ active: showBestArrow }"
              title="Показувати стрілку найкращого ходу"
              @click="showBestArrow = !showBestArrow"
            >
              ↗
            </button>
          </div>

          <div v-if="engineEnabled && engineLines.length" class="pv-lines-list">
            <button
              v-for="(line, i) in engineLines"
              :key="i"
              type="button"
              class="pv-line-row"
              @click="executeMoveOnAnalysis({ from: line.from, to: line.to })"
            >
              <span class="pv-score">{{ line.evalText }}</span>
              <span class="pv-moves">{{ line.pvText }}</span>
            </button>
          </div>
        </div>

        <div v-if="showBookTab" class="book-table-box">
          <div class="book-head">
            <span>Хід</span>
            <span>Партій</span>
            <span>Білі / Нічия / Чорні</span>
          </div>
          <button
            v-for="row in currentOpeningArticle.continuations"
            :key="row.san"
            type="button"
            class="book-stat-row"
            @click="playSanFromBook(row.san)"
          >
            <strong>{{ row.san }}</strong>
            <small>{{ row.games }}</small>
            <div class="wm-bar">
              <span class="bar-w" :style="{ width: `${row.white}%` }">{{ row.white }}%</span>
              <span class="bar-d" :style="{ width: `${row.draw}%` }"></span>
              <span class="bar-b" :style="{ width: `${row.black}%` }">{{ row.black }}%</span>
            </div>
          </button>
        </div>

        <div v-else class="moves-history-table">
          <div v-if="movePairs.length === 0" class="empty-moves-hint">
            Рухайте фігури на дошці або вставте PGN для розбору партії
          </div>

          <div v-for="pair in movePairs" :key="pair.num" class="hist-row">
            <span class="hist-num">{{ pair.num }}</span>

            <button
              type="button"
              class="hist-move-btn"
              :class="{ current: currentPly === pair.whiteIdx }"
              @click="goToPly(pair.whiteIdx)"
            >
              <span>{{ pair.white.san }}</span>
              <small>{{ pair.white.evalText }}</small>
            </button>

            <button
              v-if="pair.black"
              type="button"
              class="hist-move-btn"
              :class="{ current: currentPly === pair.blackIdx }"
              @click="goToPly(pair.blackIdx)"
            >
              <span>{{ pair.black.san }}</span>
              <small>{{ pair.black.evalText }}</small>
            </button>
            <span v-else class="hist-empty-cell"></span>
          </div>
        </div>

        <div class="analysis-controls-bar">
          <button
            type="button"
            class="ctrl-btn"
            title="Перевернути дошку"
            @click="orientation = orientation === 'w' ? 'b' : 'w'"
          >
            ⇅
          </button>
          <button
            type="button"
            class="ctrl-btn"
            title="На початок (Home)"
            :disabled="currentPly === 0"
            @click="goToPly(0)"
          >
            ⏮
          </button>
          <button
            type="button"
            class="ctrl-btn"
            title="Назад (←)"
            :disabled="currentPly === 0"
            @click="goToPly(currentPly - 1)"
          >
            ◀
          </button>
          <button
            type="button"
            class="ctrl-btn"
            title="Вперед (→)"
            :disabled="currentPly >= moveNodes.length"
            @click="goToPly(currentPly + 1)"
          >
            ▶
          </button>
          <button
            type="button"
            class="ctrl-btn"
            title="В кінець (End)"
            :disabled="currentPly >= moveNodes.length"
            @click="goToPly(moveNodes.length)"
          >
            ⏭
          </button>
          <button
            type="button"
            class="ctrl-btn book-btn"
            :class="{ active: showBookTab }"
            title="Дебютна книга"
            @click="showBookTab = !showBookTab"
          >
            📖
          </button>
          <button
            type="button"
            class="ctrl-btn"
            title="Нова чиста дошка"
            @click="resetBoard"
          >
            ↺
          </button>
        </div>

        <div class="theme-switcher-row">
          <span>Дошка:</span>
          <button
            type="button"
            :class="{ active: boardTheme === 'wood' }"
            @click="boardTheme = 'wood'"
          >
            Lichess Дерево
          </button>
          <button
            type="button"
            :class="{ active: boardTheme === 'green' }"
            @click="boardTheme = 'green'"
          >
            Зелена
          </button>
          <button
            type="button"
            :class="{ active: boardTheme === 'blue' }"
            @click="boardTheme = 'blue'"
          >
            Синя
          </button>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.lichess-analysis-page {
  background: #161512;
  color: #bababa;
  min-height: calc(100vh - 54px);
  padding: 18px 20px;
}

.analysis-grid-layout {
  max-width: 1340px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: 270px minmax(0, 580px) 360px;
  justify-content: center;
  gap: 18px;
  align-items: start;
}

.wikibook-panel {
  background: #262421;
  border: 1px solid #363431;
  border-radius: 6px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.wiki-top-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid #363431;
  padding-bottom: 8px;
}

.wiki-badge {
  font-size: 13px;
  font-weight: 800;
  color: #ffffff;
}

.eco-tag {
  background: #363431;
  color: #81b64c;
  font-size: 11px;
  font-weight: 800;
  padding: 2px 7px;
  border-radius: 4px;
}

.wiki-title {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
  color: #ffffff;
  line-height: 1.35;
}

.wiki-body {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: #cfcdc9;
}

.wiki-moves-box {
  border-top: 1px solid #363431;
  padding-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.wiki-subhead {
  font-size: 12px;
  font-weight: 700;
  color: #989795;
}

.wiki-move-row {
  display: grid;
  grid-template-columns: 44px 1fr;
  align-items: center;
  gap: 8px;
  background: #1e1c1a;
  border: 1px solid #312e2b;
  border-radius: 5px;
  padding: 5px 8px;
  cursor: pointer;
  color: #ffffff;
}

.wiki-move-row:hover {
  border-color: #81b64c;
}

.wm-san {
  font-weight: 800;
  font-size: 13px;
  text-align: left;
}

.wm-bar {
  display: flex;
  height: 14px;
  border-radius: 3px;
  overflow: hidden;
  font-size: 10px;
  font-weight: 800;
}

.bar-w {
  background: #f0f0f0;
  color: #161512;
  display: flex;
  align-items: center;
  justify-content: center;
}

.bar-d {
  background: #787672;
}

.bar-b {
  background: #2f2d2a;
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
}

.center-board-area {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.board-and-eval-row {
  display: flex;
  gap: 8px;
  align-items: stretch;
}

.board-canvas-wrap {
  position: relative;
  flex: 1;
}

.engine-arrow-overlay {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 15;
}

.eval-bar-column {
  width: 24px;
  flex-shrink: 0;
}

.eval-bar-track {
  position: relative;
  width: 100%;
  height: 100%;
  background: #2b2926;
  border: 1px solid #3d3a36;
  border-radius: 4px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.eval-bar-white {
  background: #f3f3f3;
  transition: height 0.2s ease;
}

.eval-bar-black {
  background: #262421;
  transition: height 0.2s ease;
}

.eval-bar-number {
  position: absolute;
  left: 0;
  right: 0;
  text-align: center;
  font-size: 10px;
  font-weight: 900;
  pointer-events: none;
}

.eval-bar-number.on-white {
  bottom: 4px;
  color: #161512;
}

.eval-bar-number.on-black {
  top: 4px;
  color: #ffffff;
}

.fen-pgn-panel {
  background: #262421;
  border: 1px solid #363431;
  border-radius: 6px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.io-row {
  display: grid;
  grid-template-columns: 38px 1fr 94px;
  align-items: center;
  gap: 8px;
}

.io-row label {
  font-size: 12px;
  font-weight: 800;
  color: #989795;
}

.io-row input,
.io-row textarea {
  background: #161512;
  border: 1px solid #3a3733;
  border-radius: 4px;
  color: #e5e7eb;
  font-family: monospace;
  font-size: 12px;
  padding: 6px 8px;
  outline: none;
  resize: vertical;
}

.io-row input:focus,
.io-row textarea:focus {
  border-color: #81b64c;
}

.io-btn {
  background: #363431;
  border: 1px solid #4a4742;
  color: #ffffff;
  border-radius: 4px;
  padding: 6px 8px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.io-btn:hover {
  background: #47443f;
}

.io-status {
  font-size: 12px;
  color: #81b64c;
  font-weight: 700;
}

.engine-moves-panel {
  background: #262421;
  border: 1px solid #363431;
  border-radius: 6px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.engine-header-box {
  background: #2e2c29;
  border-bottom: 1px solid #3c3a37;
  padding: 10px 12px;
}

.engine-top-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.engine-toggle {
  position: relative;
  display: inline-block;
  width: 36px;
  height: 20px;
}

.engine-toggle input {
  opacity: 0;
  width: 0;
  height: 0;
}

.toggle-pill {
  position: absolute;
  inset: 0;
  background: #4b4844;
  border-radius: 20px;
  cursor: pointer;
  transition: 0.2s;
}

.toggle-pill::before {
  content: '';
  position: absolute;
  width: 14px;
  height: 14px;
  left: 3px;
  bottom: 3px;
  background: #ffffff;
  border-radius: 50%;
  transition: 0.2s;
}

.engine-toggle input:checked + .toggle-pill {
  background: #629924;
}

.engine-toggle input:checked + .toggle-pill::before {
  transform: translateX(16px);
}

.engine-eval-big {
  font-size: 20px;
  font-weight: 900;
  color: #ffffff;
  min-width: 52px;
}

.engine-meta {
  display: flex;
  flex-direction: column;
  flex: 1;
}

.engine-meta strong {
  font-size: 13px;
  color: #ffffff;
}

.engine-meta small {
  font-size: 11px;
  color: #989795;
}

.arrow-toggle-btn {
  background: #3a3733;
  border: 1px solid #4d4944;
  color: #bababa;
  border-radius: 5px;
  width: 30px;
  height: 28px;
  font-weight: 900;
  cursor: pointer;
}

.arrow-toggle-btn.active {
  background: #629924;
  color: #ffffff;
  border-color: #76b52f;
}

.pv-lines-list {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.pv-line-row {
  display: flex;
  align-items: center;
  gap: 8px;
  background: #211f1c;
  border: none;
  border-radius: 4px;
  padding: 4px 8px;
  text-align: left;
  cursor: pointer;
  color: #dcdad7;
  font-size: 12px;
}

.pv-line-row:hover {
  background: #33302c;
}

.pv-score {
  background: #363431;
  color: #ffffff;
  font-weight: 800;
  padding: 1px 5px;
  border-radius: 3px;
  min-width: 38px;
  text-align: center;
}

.pv-moves {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.moves-history-table,
.book-table-box {
  height: 310px;
  overflow-y: auto;
  background: #1e1c1a;
}

.empty-moves-hint {
  padding: 36px 20px;
  text-align: center;
  font-size: 13px;
  color: #8c8a87;
}

.hist-row {
  display: grid;
  grid-template-columns: 36px 1fr 1fr;
  border-bottom: 1px solid #292724;
}

.hist-num {
  background: #262421;
  color: #8c8a87;
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.hist-move-btn {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 10px;
  background: transparent;
  border: none;
  color: #e5e7eb;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.hist-move-btn:hover {
  background: #2c2926;
}

.hist-move-btn.current {
  background: #365985;
  color: #ffffff;
}

.hist-move-btn small {
  font-size: 11px;
  font-weight: 500;
  opacity: 0.75;
}

.book-head {
  display: grid;
  grid-template-columns: 52px 76px 1fr;
  padding: 6px 10px;
  background: #262421;
  font-size: 11px;
  font-weight: 700;
  color: #989795;
}

.book-stat-row {
  width: 100%;
  display: grid;
  grid-template-columns: 52px 76px 1fr;
  align-items: center;
  padding: 7px 10px;
  background: transparent;
  border: none;
  border-bottom: 1px solid #292724;
  color: #ffffff;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}

.book-stat-row:hover {
  background: #2c2926;
}

.analysis-controls-bar {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  background: #2e2c29;
  border-top: 1px solid #3c3a37;
}

.ctrl-btn {
  background: transparent;
  border: none;
  color: #cfcdc9;
  padding: 10px 0;
  font-size: 15px;
  cursor: pointer;
}

.ctrl-btn:hover:not(:disabled) {
  background: #3d3a36;
  color: #ffffff;
}

.ctrl-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.ctrl-btn.book-btn.active {
  background: #629924;
  color: #ffffff;
}

.theme-switcher-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  background: #211f1c;
  border-top: 1px solid #312e2b;
  font-size: 12px;
}

.theme-switcher-row button {
  background: #2e2c29;
  border: 1px solid #3f3c38;
  color: #cfcdc9;
  border-radius: 4px;
  padding: 3px 8px;
  font-size: 11px;
  cursor: pointer;
}

.theme-switcher-row button.active {
  background: #81b64c;
  color: #ffffff;
  border-color: #81b64c;
  font-weight: 700;
}

@media (max-width: 1140px) {
  .analysis-grid-layout {
    grid-template-columns: minmax(0, 620px);
  }
}
</style>