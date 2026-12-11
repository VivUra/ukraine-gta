<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { Chess } from 'chess.js'
import ChessBoardWidget from './ChessBoardWidget.vue'

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1']

// Базові описи дебютів для лівої картки Wikibook
const OPENING_DESCRIPTIONS = [
  {
    moves: ['e4'],
    eco: 'B00',
    title: '1. e4 — Дебют королівського пішака',
    text: 'Найпопулярніший перший хід у шахах. Білі одразу захоплюють центр, відкривають діагоналі для ферзя та білопольного слона й готують швидку коротку рокіровку.'
  },
  {
    moves: ['e4', 'e5'],
    eco: 'C20',
    title: '1. e4 e5 — Відкриті дебюти',
    text: 'Чорні симетрично відповідають у центрі, не дозволяючи білим побудувати ідеальний пішаковий центр d4+e4 без боротьби.'
  },
  {
    moves: ['e4', 'c5'],
    eco: 'B20',
    title: '1. e4 c5 — Сицилійський захист',
    text: 'Асиметрична відповідь чорних. Чорні борються за поле d4 фланговим пішаком, створюючи передумови для гострої контргри на ферзевому фланзі.'
  },
  {
    moves: ['d4'],
    eco: 'A40',
    title: '1. d4 — Дебют ферзевого пішака',
    text: 'Пішак d4 із першого ходу захищений власним ферзем, що робить гру більш позиційною та стратегічною. Білі планують тиск у центрі ходом c4.'
  },
  {
    moves: ['d4', 'd5'],
    eco: 'D00',
    title: '1. d4 d5 — Закриті дебюти',
    text: 'Класичний підхід: чорні фіксують центр і не дають білим провести e4. Основний план білих — підрив центру ходом 2. c4 (Ферзевий гамбіт).'
  },
  {
    moves: ['d4', 'd5', 'c4'],
    eco: 'D06',
    title: '2. c4 — Ферзевий гамбіт',
    text: 'Один із найдавніших і найнадійніших дебютів. Білі пропонують флангового пішака c4 в обмін на контроль над центром і швидкий розвиток фігур.'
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

// Стан рушія та дебютної бази Lichess
const cloudCache = new Map()
const explorerCache = new Map()
const engineLines = ref([])
const engineDepth = ref(0)
const engineSourceName = ref('Stockfish 17 Cloud')
const currentEvalScore = ref(0.2)
const currentEvalLabel = ref('+0.2')
const isCalculating = ref(false)

const bookMoves = ref([])
const detectedOpeningName = ref('')
const detectedEco = ref('A00')

let abortCtrl = null
let debounceTimer = null

const PIECE_VALS = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }

// Швидкий 2-кроковий мінімакс з обмінами (резерв, якщо позиції немає в хмарі Lichess)
const evaluateStaticCp = (ch) => {
  if (ch.isCheckmate()) return ch.turn() === 'w' ? -9900 : 9900
  if (ch.isDraw() || ch.isStalemate()) return 0

  let cp = 0
  const b = ch.board()
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = b[r][c]
      if (!cell) continue
      const sign = cell.color === 'w' ? 1 : -1
      let val = PIECE_VALS[cell.type] || 0
      if ((r === 3 || r === 4) && (c === 3 || c === 4)) val += 22
      cp += sign * val
    }
  }
  return cp
}

const runLocalFallbackAnalysis = (fen) => {
  const ch = new Chess(fen)
  if (ch.isGameOver()) {
    const sc = ch.isCheckmate() ? (ch.turn() === 'w' ? -99 : 99) : 0
    return {
      score: sc,
      label: sc >= 90 ? '#M' : sc <= -90 ? '-#M' : '0.0',
      depth: 4,
      source: 'Локальний аналіз',
      lines: []
    }
  }

  const isWhite = ch.turn() === 'w'
  const legal = ch.moves({ verbose: true })
  const evaluated = []

  for (const m of legal) {
    ch.move(m)
    let bestReplyScore = isWhite ? Infinity : -Infinity
    const replies = ch.moves({ verbose: true })

    if (replies.length === 0) {
      bestReplyScore = evaluateStaticCp(ch)
    } else {
      // Перевіряємо взяття, шахи та перші відповіді суперника, щоб не підставляти фігури
      replies.sort((a, b) => (b.captured ? 1 : 0) - (a.captured ? 1 : 0))
      const slice = replies.slice(0, 14)
      for (const rep of slice) {
        ch.move(rep)
        const s = evaluateStaticCp(ch)
        ch.undo()
        if (isWhite) {
          if (s < bestReplyScore) bestReplyScore = s
        } else {
          if (s > bestReplyScore) bestReplyScore = s
        }
      }
    }

    const afterFen = ch.fen()
    ch.undo()

    const pawns = Number((bestReplyScore / 100).toFixed(1))
    evaluated.push({
      from: m.from,
      to: m.to,
      san: m.san,
      afterFen,
      score: pawns,
      evalText: pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1)
    })
  }

  evaluated.sort((a, b) => (isWhite ? b.score - a.score : a.score - b.score))

  const top3 = evaluated.slice(0, 3).map((item) => {
    const sim = new Chess(item.afterFen)
    const pv = [item.san]
    const nextMoves = sim.moves({ verbose: true })
    if (nextMoves.length > 0) {
      nextMoves.sort((a, b) => (b.captured ? 1 : 0) - (a.captured ? 1 : 0))
      pv.push(nextMoves[0].san)
    }
    return {
      from: item.from,
      to: item.to,
      san: item.san,
      score: item.score,
      evalText: item.evalText,
      pvText: pv.join(' ')
    }
  })

  const best = top3[0]
  return {
    score: best ? best.score : 0,
    label: best ? best.evalText : '0.0',
    depth: 4,
    source: 'Локальний рушій',
    lines: top3
  }
}

// Перетворення UCI-лінії ("e2e4 e7e5 g1f3") у красивий SAN ("e4 e5 Nf3")
const convertUciLineToSan = (fen, uciLine) => {
  const tokens = (uciLine || '').trim().split(/\s+/).slice(0, 7)
  if (tokens.length === 0) return { pvText: '', firstMove: null }

  const sim = new Chess(fen)
  const sans = []
  let firstMove = null

  for (let i = 0; i < tokens.length; i++) {
    const uci = tokens[i]
    if (uci.length < 4) break
    const from = uci.slice(0, 2)
    const to = uci.slice(2, 4)
    const promotion = uci[4] || undefined
    try {
      const m = sim.move({ from, to, promotion })
      if (!m) break
      if (i === 0) firstMove = { from: m.from, to: m.to, san: m.san }
      sans.push(m.san)
    } catch (e) {
      break
    }
  }

  return { pvText: sans.join(' '), firstMove }
}

// Запит до Lichess Cloud Eval API + Lichess Opening Explorer API
const analyzeFenWithLichess = async (fen) => {
  if (debounceTimer) clearTimeout(debounceTimer)
  if (abortCtrl) abortCtrl.abort()

  if (!engineEnabled.value) {
    engineLines.value = []
    isCalculating.value = false
    return
  }

  if (cloudCache.has(fen)) {
    const cached = cloudCache.get(fen)
    engineLines.value = cached.lines
    currentEvalScore.value = cached.score
    currentEvalLabel.value = cached.label
    engineDepth.value = cached.depth
    engineSourceName.value = cached.source
  }

  if (explorerCache.has(fen)) {
    const exp = explorerCache.get(fen)
    bookMoves.value = exp.moves
    if (exp.openingName) detectedOpeningName.value = exp.openingName
    if (exp.eco) detectedEco.value = exp.eco
  }

  if (cloudCache.has(fen) && explorerCache.has(fen)) {
    isCalculating.value = false
    return
  }

  isCalculating.value = true
  debounceTimer = setTimeout(async () => {
    abortCtrl = new AbortController()
    const signal = abortCtrl.signal

    // 1. Паралельно тягнемо статистику ходів з Lichess Opening Explorer
    if (!explorerCache.has(fen)) {
      fetch(`https://explorer.lichess.ovh/masters?fen=${encodeURIComponent(fen)}`, { signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data || activeFen.value !== fen) return
          const mapped = (data.moves || []).slice(0, 6).map((m) => {
            const total = (m.white || 0) + (m.draws || 0) + (m.black || 0) || 1
            const wPct = Math.round(((m.white || 0) / total) * 100)
            const bPct = Math.round(((m.black || 0) / total) * 100)
            const dPct = Math.max(0, 100 - wPct - bPct)
            return {
              san: m.san,
              white: wPct,
              draw: dPct,
              black: bPct,
              games: total.toLocaleString('uk-UA')
            }
          })
          const expObj = {
            moves: mapped,
            openingName: data.opening?.name || '',
            eco: data.opening?.eco || ''
          }
          explorerCache.set(fen, expObj)
          bookMoves.value = mapped
          if (expObj.openingName) detectedOpeningName.value = expObj.openingName
          if (expObj.eco) detectedEco.value = expObj.eco
        })
        .catch(() => {})
    }

    // 2. Тягнемо хмарну оцінку Stockfish 17 з Lichess Cloud Eval
    try {
      const res = await fetch(
        `https://lichess.org/api/cloud-eval?fen=${encodeURIComponent(fen)}&multiPv=3`,
        { signal }
      )

      if (res.ok) {
        const data = await res.json()
        if (activeFen.value !== fen) return

        const parsedLines = (data.pvs || [])
          .map((pv) => {
            const { pvText, firstMove } = convertUciLineToSan(fen, pv.moves)
            if (!firstMove) return null

            let score = 0
            let evalText = '0.0'
            if (typeof pv.mate === 'number') {
              score = pv.mate > 0 ? 99 : -99
              evalText = pv.mate > 0 ? `#${pv.mate}` : `-#${Math.abs(pv.mate)}`
            } else if (typeof pv.cp === 'number') {
              score = Number((pv.cp / 100).toFixed(1))
              evalText = score > 0 ? `+${score.toFixed(1)}` : score.toFixed(1)
            }

            return {
              from: firstMove.from,
              to: firstMove.to,
              san: firstMove.san,
              score,
              evalText,
              pvText
            }
          })
          .filter(Boolean)

        const top = parsedLines[0]
        const resultObj = {
          lines: parsedLines,
          score: top ? top.score : 0,
          label: top ? top.evalText : '0.0',
          depth: data.depth || 24,
          source: 'Stockfish 17 (Lichess Cloud)'
        }

        cloudCache.set(fen, resultObj)
        engineLines.value = resultObj.lines
        currentEvalScore.value = resultObj.score
        currentEvalLabel.value = resultObj.label
        engineDepth.value = resultObj.depth
        engineSourceName.value = resultObj.source
        isCalculating.value = false
        return
      }
    } catch (e) {
      if (e.name === 'AbortError') return
    }

    // 3. Якщо позиція рідкісна і відсутня в Lichess Cloud — миттєвий резервний розрахунок
    if (activeFen.value === fen) {
      const fallback = runLocalFallbackAnalysis(fen)
      cloudCache.set(fen, fallback)
      engineLines.value = fallback.lines
      currentEvalScore.value = fallback.score
      currentEvalLabel.value = fallback.label
      engineDepth.value = fallback.depth
      engineSourceName.value = fallback.source
      isCalculating.value = false
    }
  }, 80)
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

watch(
  [activeFen, engineEnabled],
  ([fen]) => {
    fenInput.value = fen
    analyzeFenWithLichess(fen)
  },
  { immediate: true }
)

const evalBarWhitePercent = computed(() => {
  const s = currentEvalScore.value
  if (s >= 90) return 100
  if (s <= -90) return 0
  const clamped = Math.max(-10, Math.min(10, s))
  return Math.round(50 + (clamped / 10) * 46)
})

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
  const continuations =
    bookMoves.value.length > 0
      ? bookMoves.value
      : engineLines.value.map((l) => ({
          san: l.san,
          white: 40,
          draw: 34,
          black: 26,
          games: l.evalText
        }))

  if (playedSans.length === 0) {
    return {
      eco: 'A00',
      title: 'Початкова позиція',
      text: 'Зробіть хід на дошці або виберіть продовження зі статистики гросмейстерів нижче. Оцінка підтягується з хмарного Stockfish 17.',
      continuations
    }
  }

  let bestMatch = null
  for (const entry of OPENING_DESCRIPTIONS) {
    if (entry.moves.length <= playedSans.length) {
      const ok = entry.moves.every((m, idx) => playedSans[idx] === m)
      if (ok && (!bestMatch || entry.moves.length > bestMatch.moves.length)) {
        bestMatch = entry
      }
    }
  }

  if (bestMatch) {
    return { ...bestMatch, continuations }
  }

  return {
    eco: detectedEco.value || '—',
    title: detectedOpeningName.value || `Позиція після ${Math.ceil(currentPly.value / 2)}-го ходу`,
    text: detectedOpeningName.value
      ? `Теоретичний варіант за базою майстрів Lichess (${detectedEco.value}). Натисніть на популярний хід нижче або орієнтуйтеся на лінії Stockfish 17.`
      : 'Позиція вийшла за межі дебютної книги. Використовуйте варіанти Stockfish 17 та зелену стрілку найкращого ходу на дошці.',
    continuations
  }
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
    const updated = moveNodes.value.slice(0, currentPly.value)
    updated.push({
      san: moveObj.san,
      from: moveObj.from,
      to: moveObj.to,
      promotion: moveObj.promotion,
      fen: nextFen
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
      built.push({
        san: h.san,
        from: h.from,
        to: h.to,
        promotion: h.promotion,
        fen: replay.fen()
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
  if (debounceTimer) clearTimeout(debounceTimer)
  if (abortCtrl) abortCtrl.abort()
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
                  <polygon points="0 0, 4.2 2.1, 0 4.2" fill="rgba(21, 120, 27, 0.85)" />
                </marker>
              </defs>
              <line
                :x1="bestArrowCoords.x1"
                :y1="bestArrowCoords.y1"
                :x2="bestArrowCoords.x2"
                :y2="bestArrowCoords.y2"
                stroke="rgba(21, 120, 27, 0.85)"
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

      <!-- 3. ПРАВА ПАНЕЛЬ: STOCKFISH + СПИСОК ХОДІВ + НАВІГАЦІЯ -->
      <aside class="engine-moves-panel">
        <div class="engine-header-box">
          <div class="engine-top-row">
            <label class="engine-toggle">
              <input v-model="engineEnabled" type="checkbox" />
              <span class="toggle-pill"></span>
            </label>

            <span class="engine-eval-big">{{ currentEvalLabel }}</span>

            <div class="engine-meta">
              <strong>{{ engineSourceName }}</strong>
              <small>{{ isCalculating ? 'Аналіз позиції...' : `Глибина ${engineDepth}` }}</small>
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
            </button>

            <button
              v-if="pair.black"
              type="button"
              class="hist-move-btn"
              :class="{ current: currentPly === pair.blackIdx }"
              @click="goToPly(pair.blackIdx)"
            >
              <span>{{ pair.black.san }}</span>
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
  grid-template-columns: 48px 1fr;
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