<script setup>
import { ref, reactive, computed, watch } from 'vue'
import { Chess } from 'chess.js'
import { Icon } from '@iconify/vue'
import { currentUser, updateUserProfile } from '../utils/storage.js'
import { BOT_CATEGORIES, computeBotMove, detectOpening } from '../utils/botEngine.js'

const emit = defineEmits(['open-forum', 'open-profile'])

// Налаштування дошки та гри (1-в-1 як на Chess.com)
const defaultSettings = {
  pieceStyle: 'neo', // 'neo' | 'wood' | 'classic' | 'alpha'
  boardTheme: 'green', // 'green' | 'icy' | 'wood' | 'blue' | 'purple'
  showCoordinates: 'inside', // 'inside' | 'none'
  pieceNotation: 'figurine', // 'figurine' | 'letter'
  moveMethod: 'both', // 'both' | 'click' | 'drag'
  highlightLastMove: true,
  soundEnabled: true,
  showLegalMoves: true
}

const savedRaw = localStorage.getItem('chess_ua_board_settings_v2')
const settings = reactive({
  ...defaultSettings,
  ...(savedRaw ? JSON.parse(savedRaw) : {})
})

const draftSettings = reactive({ ...settings })
const isSettingsOpen = ref(false)

const openSettingsModal = () => {
  Object.assign(draftSettings, settings)
  isSettingsOpen.value = true
}

const saveSettingsModal = () => {
  Object.assign(settings, draftSettings)
  localStorage.setItem('chess_ua_board_settings_v2', JSON.stringify(settings))
  isSettingsOpen.value = false
}

const BOARD_THEMES = {
  green: { name: 'Зелений (Chess.com)', light: '#ebecd0', dark: '#739552' },
  icy: { name: 'Крижаний', light: '#dae9f4', dark: '#7395b5' },
  wood: { name: "Дерев'яний", light: '#e8cfa6', dark: '#a66d4f' },
  blue: { name: 'Синій', light: '#dee3e6', dark: '#4b7399' },
  purple: { name: 'Фіолетовий', light: '#e2d9f3', dark: '#7b61a8' }
}

const PIECE_STYLES = {
  neo: { name: 'Нео' },
  wood: { name: 'Дерево' },
  classic: { name: 'Класика' },
  alpha: { name: 'Альфа' }
}

const activeBoardTheme = computed(() => BOARD_THEMES[settings.boardTheme] || BOARD_THEMES.green)
const previewBoardTheme = computed(() => BOARD_THEMES[draftSettings.boardTheme] || BOARD_THEMES.green)

// Реалістичний звук стуку шахових фігур як на Chess.com (Web Audio API синтез дерева)
let sharedAudioCtx = null
const getAudioCtx = () => {
  if (!sharedAudioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (Ctx) sharedAudioCtx = new Ctx()
  }
  if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume()
  }
  return sharedAudioCtx
}

const playWoodTap = (ctx, timeOffset = 0, pitch = 155, gainLevel = 0.45, duration = 0.055) => {
  const t = ctx.currentTime + timeOffset

  // 1. Низькочастотний корпус удару дерева об дошку
  const osc = ctx.createOscillator()
  const oscGain = ctx.createGain()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(pitch, t)
  osc.frequency.exponentialRampToValueAtTime(52, t + duration)

  oscGain.gain.setValueAtTime(gainLevel, t)
  oscGain.gain.exponentialRampToValueAtTime(0.001, t + duration)

  osc.connect(oscGain)
  oscGain.connect(ctx.destination)
  osc.start(t)
  osc.stop(t + duration)

  // 2. Короткий клацаючий імпульс контакту фігури
  const bufferSize = Math.floor(ctx.sampleRate * 0.022)
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
  const output = noiseBuffer.getChannelData(0)
  for (let i = 0; i < bufferSize; i++) {
    output[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25))
  }

  const whiteNoise = ctx.createBufferSource()
  whiteNoise.buffer = noiseBuffer

  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(pitch * 5.2, t)
  filter.Q.setValueAtTime(2.4, t)

  const noiseGain = ctx.createGain()
  noiseGain.gain.setValueAtTime(gainLevel * 0.65, t)
  noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.022)

  whiteNoise.connect(filter)
  filter.connect(noiseGain)
  noiseGain.connect(ctx.destination)
  whiteNoise.start(t)
}

const playChessSound = (type = 'move') => {
  if (!settings.soundEnabled) return
  try {
    const ctx = getAudioCtx()
    if (!ctx) return

    if (type === 'move') {
      // Характерний глухий дерев'яний стук Chess.com
      playWoodTap(ctx, 0, 165, 0.5, 0.055)
    } else if (type === 'capture') {
      // Різкіший удар взяття фігури
      playWoodTap(ctx, 0, 230, 0.6, 0.045)
      playWoodTap(ctx, 0.032, 135, 0.55, 0.065)
    } else if (type === 'castle') {
      // Подвійний хід короля і тури при рокіруванні
      playWoodTap(ctx, 0, 165, 0.45, 0.05)
      playWoodTap(ctx, 0.085, 180, 0.45, 0.05)
    } else if (type === 'check') {
      // Стук + короткий тривожний тон шаху
      playWoodTap(ctx, 0, 190, 0.5, 0.05)
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(660, ctx.currentTime + 0.02)
      osc.frequency.exponentialRampToValueAtTime(520, ctx.currentTime + 0.18)
      gain.gain.setValueAtTime(0.16, ctx.currentTime + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(ctx.currentTime + 0.02)
      osc.stop(ctx.currentTime + 0.19)
    } else if (type === 'start' || type === 'end') {
      // Фірмовий двотонний сигнал початку / кінця гри Chess.com
      const notes = type === 'start' ? [440, 587.33] : [587.33, 440]
      notes.forEach((freq, i) => {
        const t = ctx.currentTime + i * 0.09
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'triangle'
        osc.frequency.setValueAtTime(freq, t)
        gain.gain.setValueAtTime(0.18, t)
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(t)
        osc.stop(t + 0.17)
      })
    }
  } catch {
    // Ігноруємо обмеження автозапуску аудіо
  }
}

// Стан вибору бота
const expandedCategories = reactive({
  novice: true,
  beginner: false,
  intermediate: false,
  advanced: false,
  master: false
})

const selectedBot = ref(BOT_CATEGORIES[0].bots[0])
const playerSideChoice = ref('w')
const playerActualColor = ref('w')
const showParamsPanel = ref(false)

// Стан партії
const gamePhase = ref('setup')
const chess = new Chess()
const boardFen = ref(chess.fen())
const moveHistory = ref([])
const selectedSquare = ref(null)
const legalTargets = ref([])
const lastMove = ref(null)
const botSpeech = ref(selectedBot.value.phrases.start)
const isBotThinking = ref(false)
const gameResultTitle = ref('')
const gameResultSubtitle = ref('')
const hintMove = ref(null)

watch(selectedBot, (bot) => {
  if (gamePhase.value === 'setup') {
    botSpeech.value = bot.phrases.start
  }
})

const displayRanks = computed(() => {
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1']
  return playerActualColor.value === 'w' ? ranks : [...ranks].reverse()
})

const displayFiles = computed(() => {
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
  return playerActualColor.value === 'w' ? files : [...files].reverse()
})

const boardSquares = computed(() => {
  void boardFen.value
  const list = []
  displayRanks.value.forEach((rank, rIdx) => {
    displayFiles.value.forEach((file, fIdx) => {
      const sq = `${file}${rank}`
      const piece = chess.get(sq)
      const fileIndex = 'abcdefgh'.indexOf(file)
      const rankIndex = Number(rank) - 1
      const isLight = (fileIndex + rankIndex) % 2 === 1
      list.push({
        sq,
        rank,
        file,
        rIdx,
        fIdx,
        isLight,
        piece
      })
    })
  })
  return list
})

const capturedStats = computed(() => {
  void boardFen.value
  const initial = { p: 8, n: 2, b: 2, r: 2, q: 1 }
  const current = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } }

  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.type !== 'k') {
        current[cell.color][cell.type]++
      }
    }
  }

  const vals = { p: 1, n: 3, b: 3, r: 5, q: 9 }
  let whiteScore = 0
  let blackScore = 0
  const lostByWhite = []
  const lostByBlack = []

  for (const t of ['q', 'r', 'b', 'n', 'p']) {
    const wLost = Math.max(0, initial[t] - current.w[t])
    const bLost = Math.max(0, initial[t] - current.b[t])
    for (let i = 0; i < wLost; i++) lostByWhite.push(t)
    for (let i = 0; i < bLost; i++) lostByBlack.push(t)
    whiteScore += current.w[t] * vals[t]
    blackScore += current.b[t] * vals[t]
  }

  return {
    lostByWhite,
    lostByBlack,
    whiteDiff: whiteScore - blackScore,
    blackDiff: blackScore - whiteScore
  }
})

const openingTitle = computed(() => detectOpening(moveHistory.value))

const movePairs = computed(() => {
  const pairs = []
  for (let i = 0; i < moveHistory.value.length; i += 2) {
    pairs.push({
      num: Math.floor(i / 2) + 1,
      white: formatSan(moveHistory.value[i]),
      black: moveHistory.value[i + 1] ? formatSan(moveHistory.value[i + 1]) : ''
    })
  }
  return pairs
})

const formatSan = (san) => {
  if (!san || settings.pieceNotation === 'letter') return san
  return san
    .replace(/^K/, '♔')
    .replace(/^Q/, '♕')
    .replace(/^R/, '♖')
    .replace(/^B/, '♗')
    .replace(/^N/, '♘')
}

const MINI_GLYPHS = {
  w: { q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
}

// Кольори заливки фігур залежно від обраного стилю (Neo / Дерево / Класика / Альфа)
const getPieceColors = (color, style = settings.pieceStyle) => {
  if (style === 'wood') {
    return color === 'w'
      ? { fill: '#f3d9b1', shade: '#d4ab74', stroke: '#3d2210', accent: '#3d2210' }
      : { fill: '#6b3e21', shade: '#4a2914', stroke: '#1f1007', accent: '#d4ab74' }
  }
  if (style === 'alpha') {
    return color === 'w'
      ? { fill: '#ffffff', shade: '#e5e7eb', stroke: '#111827', accent: '#111827' }
      : { fill: '#262626', shade: '#171717', stroke: '#000000', accent: '#f3f4f6' }
  }
  // За замовчуванням: Neo (як на фото з Chess.com)
  return color === 'w'
    ? { fill: '#f8f8f6', shade: '#d8d8d4', stroke: '#232220', accent: '#232220' }
    : { fill: '#4e4d4b', shade: '#333230', stroke: '#141413', accent: '#d4d3d0' }
}

const startGame = () => {
  chess.reset()
  boardFen.value = chess.fen()
  moveHistory.value = []
  selectedSquare.value = null
  legalTargets.value = []
  lastMove.value = null
  hintMove.value = null
  gameResultTitle.value = ''
  gameResultSubtitle.value = ''

  if (playerSideChoice.value === 'random') {
    playerActualColor.value = Math.random() < 0.5 ? 'w' : 'b'
  } else {
    playerActualColor.value = playerSideChoice.value
  }

  gamePhase.value = 'playing'
  botSpeech.value = selectedBot.value.phrases.start
  playChessSound('start')

  if (playerActualColor.value === 'b') {
    triggerBotTurn()
  }
}

const finishGameCheck = async () => {
  if (!chess.isGameOver()) return false

  gamePhase.value = 'finished'
  playChessSound('end')

  let playerWon = false
  let isDraw = false

  if (chess.isCheckmate()) {
    const winnerColor = chess.turn() === 'w' ? 'b' : 'w'
    playerWon = winnerColor === playerActualColor.value
    gameResultTitle.value = playerWon ? 'Ви перемогли! 🎉' : `${selectedBot.value.name} переміг`
    gameResultSubtitle.value = 'Мат на дошці'
    botSpeech.value = playerWon ? selectedBot.value.phrases.lose : selectedBot.value.phrases.win
  } else {
    isDraw = true
    gameResultTitle.value = 'Нічия 🤝'
    gameResultSubtitle.value = 'Пат або недостатньо матеріалу'
    botSpeech.value = 'Гідна нічия!'
  }

  if (currentUser.value) {
    const curElo = currentUser.value.elo ?? 1200
    const delta = isDraw ? 0 : playerWon ? 12 : -8
    await updateUserProfile({
      elo: Math.max(400, curElo + delta),
      wins: (currentUser.value.wins ?? 0) + (playerWon ? 1 : 0),
      losses: (currentUser.value.losses ?? 0) + (!playerWon && !isDraw ? 1 : 0),
      draws: (currentUser.value.draws ?? 0) + (isDraw ? 1 : 0)
    })
  }

  return true
}

const triggerBotTurn = () => {
  if (gamePhase.value !== 'playing') return
  isBotThinking.value = true

  setTimeout(async () => {
    const moveObj = computeBotMove(chess.fen(), selectedBot.value.level)
    isBotThinking.value = false
    if (!moveObj) return

    const executed = chess.move(moveObj)
    boardFen.value = chess.fen()
    moveHistory.value = chess.history()
    lastMove.value = { from: executed.from, to: executed.to }
    hintMove.value = null

    if (chess.inCheck()) {
      playChessSound('check')
      botSpeech.value = selectedBot.value.phrases.check
    } else if (executed.flags.includes('k') || executed.flags.includes('q')) {
      playChessSound('castle')
    } else if (executed.captured) {
      playChessSound('capture')
      botSpeech.value = selectedBot.value.phrases.botCapture
    } else {
      playChessSound('move')
    }

    await finishGameCheck()
  }, 420)
}

const tryExecutePlayerMove = async (from, to) => {
  if (gamePhase.value !== 'playing' || isBotThinking.value) return false
  if (chess.turn() !== playerActualColor.value) return false

  const move = chess.move({ from, to, promotion: 'q' })
  if (!move) return false

  boardFen.value = chess.fen()
  moveHistory.value = chess.history()
  lastMove.value = { from: move.from, to: move.to }
  selectedSquare.value = null
  legalTargets.value = []
  hintMove.value = null

  if (chess.inCheck()) {
    playChessSound('check')
  } else if (move.flags.includes('k') || move.flags.includes('q')) {
    playChessSound('castle')
  } else if (move.captured) {
    playChessSound('capture')
    botSpeech.value = selectedBot.value.phrases.capture
  } else {
    playChessSound('move')
  }

  const ended = await finishGameCheck()
  if (!ended) {
    triggerBotTurn()
  }
  return true
}

const handleSquareClick = async (sq) => {
  if (settings.moveMethod === 'drag') return
  if (gamePhase.value !== 'playing' || isBotThinking.value) return
  if (chess.turn() !== playerActualColor.value) return

  if (selectedSquare.value && legalTargets.value.includes(sq)) {
    await tryExecutePlayerMove(selectedSquare.value, sq)
    return
  }

  const piece = chess.get(sq)
  if (piece && piece.color === playerActualColor.value) {
    selectedSquare.value = sq
    const moves = chess.moves({ square: sq, verbose: true })
    legalTargets.value = moves.map((m) => m.to)
  } else {
    selectedSquare.value = null
    legalTargets.value = []
  }
}

const draggedFrom = ref(null)
const handleDragStart = (sq) => {
  if (settings.moveMethod === 'click') return
  const piece = chess.get(sq)
  if (piece && piece.color === playerActualColor.value && gamePhase.value === 'playing') {
    draggedFrom.value = sq
    selectedSquare.value = sq
    legalTargets.value = chess.moves({ square: sq, verbose: true }).map((m) => m.to)
  }
}

const handleDrop = async (targetSq) => {
  if (!draggedFrom.value) return
  const from = draggedFrom.value
  draggedFrom.value = null
  await tryExecutePlayerMove(from, targetSq)
}

const undoLastMove = () => {
  if (gamePhase.value !== 'playing' || isBotThinking.value || moveHistory.value.length < 2) return
  chess.undo()
  chess.undo()
  boardFen.value = chess.fen()
  moveHistory.value = chess.history()
  lastMove.value = null
  selectedSquare.value = null
  legalTargets.value = []
  hintMove.value = null
  playChessSound('move')
}

const showHint = () => {
  if (gamePhase.value !== 'playing' || isBotThinking.value) return
  const best = computeBotMove(chess.fen(), 6)
  if (best) {
    hintMove.value = { from: best.from, to: best.to }
    botSpeech.value = `Підказка: спробуй хід ${best.from} → ${best.to}`
  }
}

const resignGame = async () => {
  if (gamePhase.value !== 'playing') return
  gamePhase.value = 'finished'
  gameResultTitle.value = 'Ви здалися'
  gameResultSubtitle.value = `${selectedBot.value.name} здобув перемогу`
  botSpeech.value = selectedBot.value.phrases.win
  playChessSound('end')

  if (currentUser.value) {
    await updateUserProfile({
      elo: Math.max(400, (currentUser.value.elo ?? 1200) - 8),
      losses: (currentUser.value.losses ?? 0) + 1
    })
  }
}

const resetToBotSelect = () => {
  chess.reset()
  boardFen.value = chess.fen()
  moveHistory.value = []
  lastMove.value = null
  selectedSquare.value = null
  legalTargets.value = []
  hintMove.value = null
  gamePhase.value = 'setup'
  botSpeech.value = selectedBot.value.phrases.start
}
</script>

<template>
  <section class="chess-bots-arena">
    <div class="arena-layout">
      <!-- ==================== ЛІВА ЧАСТИНА: ДОШКА + ПРОФІЛІ ==================== -->
      <div class="board-column">
        <!-- Верхня плашка: Бот -->
        <div class="player-strip">
          <div class="player-strip-left">
            <div class="strip-avatar" :style="{ background: selectedBot.bg }">
              {{ selectedBot.avatar }}
            </div>
            <div>
              <div class="strip-name-row">
                <span class="strip-name">{{ selectedBot.name }}</span>
                <span class="strip-elo">({{ selectedBot.elo }})</span>
                <span class="strip-flag">{{ selectedBot.flag }}</span>
                <span v-if="isBotThinking" class="thinking-badge">думає...</span>
              </div>
              <div class="captured-row">
                <span
                  v-for="(p, idx) in (playerActualColor === 'w' ? capturedStats.lostByWhite : capturedStats.lostByBlack)"
                  :key="idx"
                  class="cap-piece"
                >
                  {{ MINI_GLYPHS[playerActualColor][p] }}
                </span>
                <span
                  v-if="(playerActualColor === 'w' ? capturedStats.blackDiff : capturedStats.whiteDiff) > 0"
                  class="mat-plus"
                >
                  +{{ playerActualColor === 'w' ? capturedStats.blackDiff : capturedStats.whiteDiff }}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            class="board-gear-btn"
            title="Налаштування дошки та фігур"
            @click="openSettingsModal"
          >
            <Icon icon="mdi:cog" />
          </button>
        </div>

        <!-- САМА ШАХІВНИЦЯ 8x8 -->
        <div class="board-wrapper">
          <div class="chess-board-grid">
            <div
              v-for="cell in boardSquares"
              :key="cell.sq"
              class="board-square"
              :style="{
                backgroundColor: cell.isLight ? activeBoardTheme.light : activeBoardTheme.dark
              }"
              :class="{
                'is-selected': selectedSquare === cell.sq,
                'is-last-move':
                  settings.highlightLastMove &&
                  lastMove &&
                  (lastMove.from === cell.sq || lastMove.to === cell.sq),
                'is-hint': hintMove && (hintMove.from === cell.sq || hintMove.to === cell.sq)
              }"
              @click="handleSquareClick(cell.sq)"
              @dragover.prevent
              @drop.prevent="handleDrop(cell.sq)"
            >
              <!-- Координати всередині клітинок -->
              <span
                v-if="settings.showCoordinates === 'inside' && cell.fIdx === 0"
                class="coord-rank"
                :style="{ color: cell.isLight ? activeBoardTheme.dark : activeBoardTheme.light }"
              >
                {{ cell.rank }}
              </span>
              <span
                v-if="settings.showCoordinates === 'inside' && cell.rIdx === 7"
                class="coord-file"
                :style="{ color: cell.isLight ? activeBoardTheme.dark : activeBoardTheme.light }"
              >
                {{ cell.file }}
              </span>

              <!-- Крапка можливого ходу -->
              <span
                v-if="settings.showLegalMoves && legalTargets.includes(cell.sq)"
                class="legal-dot"
                :class="{ 'legal-capture': Boolean(cell.piece) }"
              ></span>

              <!-- ВЕКТОРНІ SVG-ФІГУРИ СТИЛЮ NEO (1-в-1 ЯК НА ФОТО CHESS.COM) -->
              <div
                v-if="cell.piece"
                class="piece-svg-wrap"
                :draggable="cell.piece.color === playerActualColor && gamePhase === 'playing'"
                @dragstart="handleDragStart(cell.sq)"
              >
                <svg viewBox="0 0 45 45" class="neo-piece-svg">
                  <!-- ПІШАК (p) -->
                  <g
                    v-if="cell.piece.type === 'p'"
                    :fill="getPieceColors(cell.piece.color).fill"
                    :stroke="getPieceColors(cell.piece.color).stroke"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path
                      d="M 22.5,9 C 19.5,9 17,11.5 17,14.5 C 17,16.5 18.1,18.3 19.8,19.2 C 17.6,20.5 16.2,22.9 16.2,25.6 C 16.2,27.5 17,29.2 18.3,30.4 C 14.5,31.9 12,35.4 12,39.5 L 33,39.5 C 33,35.4 30.5,31.9 26.7,30.4 C 28,29.2 28.8,27.5 28.8,25.6 C 28.8,22.9 27.4,20.5 25.2,19.2 C 26.9,18.3 28,16.5 28,14.5 C 28,11.5 25.5,9 22.5,9 z"
                    />
                    <path
                      :fill="getPieceColors(cell.piece.color).shade"
                      stroke="none"
                      d="M 23.5,9.2 C 25.8,9.8 27.4,12 27.4,14.5 C 27.4,16.4 26.3,18.1 24.7,19 C 26.8,20.4 28.1,22.8 28.1,25.5 C 28.1,27.4 27.3,29 26.1,30.2 C 29.7,31.7 32.1,35 32.3,38.8 L 26,38.8 C 25.8,34.5 24.5,24 23.5,9.2 z"
                    />
                    <path
                      fill="none"
                      d="M 22.5,9 C 19.5,9 17,11.5 17,14.5 C 17,16.5 18.1,18.3 19.8,19.2 C 17.6,20.5 16.2,22.9 16.2,25.6 C 16.2,27.5 17,29.2 18.3,30.4 C 14.5,31.9 12,35.4 12,39.5 L 33,39.5 C 33,35.4 30.5,31.9 26.7,30.4 C 28,29.2 28.8,27.5 28.8,25.6 C 28.8,22.9 27.4,20.5 25.2,19.2 C 26.9,18.3 28,16.5 28,14.5 C 28,11.5 25.5,9 22.5,9 z"
                    />
                  </g>

                  <!-- ТУРА (r) -->
                  <g
                    v-else-if="cell.piece.type === 'r'"
                    :fill="getPieceColors(cell.piece.color).fill"
                    :stroke="getPieceColors(cell.piece.color).stroke"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M 9,39 L 36,39 L 36,36 L 9,36 L 9,39 z" />
                    <path d="M 12,36 L 12,32 L 33,32 L 33,36 L 12,36 z" />
                    <path d="M 11,14 L 11,9 L 15,9 L 15,11 L 20,11 L 20,9 L 25,9 L 25,11 L 30,11 L 30,9 L 34,9 L 34,14" />
                    <path d="M 34,14 L 31,17 L 14,17 L 11,14" />
                    <path d="M 31,17 L 31,29.5 L 14,29.5 L 14,17" />
                    <path d="M 31,29.5 L 32.5,32 L 12.5,32 L 14,29.5" />
                    <path
                      :fill="getPieceColors(cell.piece.color).shade"
                      stroke="none"
                      d="M 26,17.5 L 30.2,17.5 L 30.2,29 L 26,29 z"
                    />
                    <path fill="none" d="M 11,14 L 34,14" />
                  </g>

                  <!-- КІНЬ (n) -->
                  <g
                    v-else-if="cell.piece.type === 'n'"
                    :fill="getPieceColors(cell.piece.color).fill"
                    :stroke="getPieceColors(cell.piece.color).stroke"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path
                      d="M 22,10 C 32.5,11 38.5,18 38,39 L 15,39 C 15,30 25,32.5 23,18"
                    />
                    <path
                      d="M 24,18 C 24.38,20.91 18.45,25.37 16,27 C 13,29 13.18,31.34 11,31 C 9.958,30.06 12.41,27.96 11,28 C 10,28 11.19,29.23 10,30 C 9,30 5.997,31 6,26 C 6,24 12,14 12,14 C 12,14 13.89,12.1 14,10.5 C 13.27,9.506 13.5,8.5 13.5,7.5 C 14.5,6.5 16.5,10 16.5,10 L 18.5,10 C 18.5,10 19.28,8.008 21,7 C 22,7 22,10 22,10"
                    />
                    <path
                      :fill="getPieceColors(cell.piece.color).shade"
                      stroke="none"
                      d="M 27,12 C 33.5,15.5 37,22.5 37.2,38.2 L 31.5,38.2 C 31.5,24 28.5,16.5 24,12.5 z"
                    />
                    <circle
                      cx="15"
                      cy="14.5"
                      r="1.1"
                      :fill="getPieceColors(cell.piece.color).accent"
                      stroke="none"
                    />
                    <path
                      d="M 9.5,25.5 A 0.5,1.5 30 1 1 8.5,25.5 A 0.5,1.5 30 1 1 9.5,25.5 z"
                      :fill="getPieceColors(cell.piece.color).accent"
                      stroke="none"
                    />
                  </g>

                  <!-- СЛОН (b) -->
                  <g
                    v-else-if="cell.piece.type === 'b'"
                    :fill="getPieceColors(cell.piece.color).fill"
                    :stroke="getPieceColors(cell.piece.color).stroke"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <g :fill="getPieceColors(cell.piece.color).fill">
                      <path
                        d="M 9,36 C 12.39,35.03 19.11,36.43 22.5,34 C 25.89,36.43 32.61,35.03 36,36 C 36,36 37.65,36.54 39,38 C 38.32,38.97 37.35,38.99 36,38.5 C 32.61,37.53 25.89,38.96 22.5,37.5 C 19.11,38.96 12.39,37.53 9,38.5 C 7.646,38.99 6.677,38.97 6,38 C 7.354,36.06 9,36 9,36 z"
                      />
                      <path
                        d="M 15,32 C 17.5,34.5 27.5,34.5 30,32 C 30.5,30.5 30,30 30,30 C 30,27.5 27.5,26 27.5,26 C 33,24.5 33.5,14.5 22.5,10.5 C 11.5,14.5 12,24.5 17.5,26 C 17.5,26 15,27.5 15,30 C 15,30 14.5,30.5 15,32 z"
                      />
                      <circle cx="22.5" cy="8" r="2.5" />
                    </g>
                    <path
                      :fill="getPieceColors(cell.piece.color).shade"
                      stroke="none"
                      d="M 23.5,11.5 C 31,15 31.5,23.5 26.8,25.5 C 26.8,25.5 29.2,27 29.2,29.5 L 24.5,29.5 C 24.5,22 24.2,16 23.5,11.5 z"
                    />
                    <path
                      fill="none"
                      :stroke="getPieceColors(cell.piece.color).accent"
                      stroke-width="1.6"
                      d="M 17.5,26 L 27.5,26 M 15,30 L 30,30 M 22.5,15.5 L 22.5,20.5 M 20,18 L 25,18"
                    />
                  </g>

                  <!-- ФЕРЗЬ (q) -->
                  <g
                    v-else-if="cell.piece.type === 'q'"
                    :fill="getPieceColors(cell.piece.color).fill"
                    :stroke="getPieceColors(cell.piece.color).stroke"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <circle cx="6" cy="12" r="2.2" />
                    <circle cx="14" cy="9" r="2.2" />
                    <circle cx="22.5" cy="8" r="2.2" />
                    <circle cx="31" cy="9" r="2.2" />
                    <circle cx="39" cy="12" r="2.2" />
                    <path
                      d="M 9,26 C 17.5,24.5 30,24.5 36,26 L 38.5,13.5 L 31,25 L 30.7,10.9 L 25.5,24.5 L 22.5,10 L 19.5,24.5 L 14.3,10.9 L 14,25 L 6.5,13.5 L 9,26 z"
                    />
                    <path
                      d="M 9,26 C 9,28 10.5,28 11.5,30 C 12.5,31.5 12.5,31 12,33.5 C 10.5,34.5 10.5,36 10.5,36 C 9,37.5 11,38.5 11,38.5 C 17.5,39.5 27.5,39.5 34,38.5 C 34,38.5 35.5,37.5 34,36 C 34,36 34.5,34.5 33,33.5 C 32.5,31 32.5,31.5 33.5,30 C 34.5,28 36,28 36,26 C 27.5,24.5 17.5,24.5 9,26 z"
                    />
                    <path
                      fill="none"
                      :stroke="getPieceColors(cell.piece.color).accent"
                      d="M 11.5,30 C 15,29 30,29 33.5,30 M 12,33.5 C 18,32.5 27,32.5 33,33.5"
                    />
                  </g>

                  <!-- КОРОЛЬ (k) -->
                  <g
                    v-else-if="cell.piece.type === 'k'"
                    :fill="getPieceColors(cell.piece.color).fill"
                    :stroke="getPieceColors(cell.piece.color).stroke"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M 22.5,11.63 L 22.5,6" fill="none" />
                    <path d="M 20,8 L 25,8" fill="none" />
                    <path
                      d="M 22.5,25 C 22.5,25 27,17.5 25.5,14.5 C 25.5,14.5 24.5,12 22.5,12 C 20.5,12 19.5,14.5 19.5,14.5 C 18,17.5 22.5,25 22.5,25"
                    />
                    <path
                      d="M 11.5,37 C 17,40.5 27,40.5 32.5,37 L 32.5,30 C 32.5,30 41.5,25.5 38.5,19.5 C 34.5,13 25,16 22.5,23.5 L 22.5,27 L 22.5,23.5 C 19,16 9.5,13 6.5,19.5 C 3.5,25.5 11.5,29.5 11.5,29.5 L 11.5,37 z"
                    />
                    <path
                      fill="none"
                      :stroke="getPieceColors(cell.piece.color).accent"
                      d="M 11.5,30 C 17,27 27,27 32.5,30 M 11.5,33.5 C 17,30.5 27,30.5 32.5,33.5 M 11.5,37 C 17,34 27,34 32.5,37"
                    />
                  </g>
                </svg>
              </div>
            </div>
          </div>

          <!-- Оверлей завершення партії -->
          <div v-if="gamePhase === 'finished'" class="game-over-overlay">
            <div class="game-over-card">
              <div class="go-trophy">🏆</div>
              <h3>{{ gameResultTitle }}</h3>
              <p>{{ gameResultSubtitle }}</p>
              <div class="go-actions">
                <button type="button" class="btn-green-main" @click="startGame">
                  Реванш
                </button>
                <button type="button" class="btn-secondary-dark" @click="resetToBotSelect">
                  Інший бот
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Нижня плашка: Гравець -->
        <div class="player-strip">
          <div class="player-strip-left">
            <div class="strip-avatar user-ava">
              <img v-if="currentUser?.avatarUrl" :src="currentUser.avatarUrl" alt="Avatar" />
              <span v-else>{{ currentUser?.nickname?.charAt(0).toUpperCase() || 'Г' }}</span>
            </div>
            <div>
              <div class="strip-name-row">
                <span class="strip-name">{{ currentUser?.nickname || 'Гість Chess.ua' }}</span>
                <span class="strip-elo">({{ currentUser?.elo ?? 1200 }})</span>
                <span class="strip-flag">🇺🇦</span>
              </div>
              <div class="captured-row">
                <span
                  v-for="(p, idx) in (playerActualColor === 'w' ? capturedStats.lostByBlack : capturedStats.lostByWhite)"
                  :key="idx"
                  class="cap-piece"
                >
                  {{ MINI_GLYPHS[playerActualColor === 'w' ? 'b' : 'w'][p] }}
                </span>
                <span
                  v-if="(playerActualColor === 'w' ? capturedStats.whiteDiff : capturedStats.blackDiff) > 0"
                  class="mat-plus"
                >
                  +{{ playerActualColor === 'w' ? capturedStats.whiteDiff : capturedStats.blackDiff }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ==================== ПРАВА ПАНЕЛЬ (ВИБІР БОТІВ / ПРОЦЕС ПАРТІЇ) ==================== -->
      <aside class="sidebar-panel">
        <div class="panel-header">
          <span class="panel-header-ico">🤖</span>
          <h2>Грати в ботами</h2>
        </div>

        <!-- РЕЖИМ 1: ВИБІР БОТА -->
        <template v-if="gamePhase === 'setup'">
          <div class="selected-bot-showcase">
            <div class="speech-bubble">{{ botSpeech }}</div>

            <div class="showcase-avatar" :style="{ background: selectedBot.bg }">
              {{ selectedBot.avatar }}
            </div>

            <div class="showcase-title">
              <strong>{{ selectedBot.name }}</strong>
              <span class="elo-pill">{{ selectedBot.elo }}</span>
              <span>{{ selectedBot.flag }}</span>
            </div>
            <p class="showcase-desc">{{ selectedBot.tagline }}</p>
          </div>

          <div class="bots-accordion">
            <div
              v-for="cat in BOT_CATEGORIES"
              :key="cat.id"
              class="bot-cat-block"
            >
              <button
                type="button"
                class="bot-cat-header"
                @click="expandedCategories[cat.id] = !expandedCategories[cat.id]"
              >
                <span class="cat-title">
                  <span class="cat-medal">🏅</span> {{ cat.title }}
                </span>
                <span class="cat-right">
                  <small>{{ cat.badge }}</small>
                  <Icon :icon="expandedCategories[cat.id] ? 'mdi:chevron-up' : 'mdi:chevron-down'" />
                </span>
              </button>

              <div v-if="expandedCategories[cat.id]" class="bot-avatars-row">
                <button
                  v-for="bot in cat.bots"
                  :key="bot.id"
                  type="button"
                  class="bot-pick-card"
                  :class="{ active: selectedBot.id === bot.id }"
                  @click="selectedBot = bot"
                >
                  <div class="pick-ava" :style="{ background: bot.bg }">{{ bot.avatar }}</div>
                  <span class="pick-name">{{ bot.name }}</span>
                  <span class="pick-elo">{{ bot.elo }}</span>
                </button>
              </div>
            </div>
          </div>

          <div class="setup-footer">
            <button
              type="button"
              class="btn-params-toggle"
              @click="showParamsPanel = !showParamsPanel"
            >
              <span><Icon icon="mdi:tune" /> Параметри</span>
              <Icon :icon="showParamsPanel ? 'mdi:chevron-up' : 'mdi:chevron-down'" />
            </button>

            <div v-if="showParamsPanel" class="params-box">
              <span class="params-label">Грати за:</span>
              <div class="side-selector">
                <button
                  type="button"
                  :class="{ active: playerSideChoice === 'w' }"
                  @click="playerSideChoice = 'w'"
                >
                  ♔ Білі
                </button>
                <button
                  type="button"
                  :class="{ active: playerSideChoice === 'random' }"
                  @click="playerSideChoice = 'random'"
                >
                  🎲 Випадково
                </button>
                <button
                  type="button"
                  :class="{ active: playerSideChoice === 'b' }"
                  @click="playerSideChoice = 'b'"
                >
                  ♚ Чорні
                </button>
              </div>
            </div>

            <button type="button" class="btn-green-main full-w" @click="startGame">
              Грайте
            </button>
          </div>
        </template>

        <!-- РЕЖИМ 2: ПАРТІЯ ТРИВАЄ -->
        <template v-else>
          <div class="active-bot-chat">
            <div class="chat-bot-ava" :style="{ background: selectedBot.bg }">
              {{ selectedBot.avatar }}
            </div>
            <div class="chat-speech-box">
              {{ botSpeech }}
            </div>
          </div>

          <div class="opening-bar">
            <Icon icon="mdi:book-open-variant" />
            <span>{{ openingTitle }}</span>
          </div>

          <div class="moves-log-box">
            <div v-if="movePairs.length === 0" class="moves-empty">
              Зробіть перший хід на дошці!
            </div>
            <div v-for="pair in movePairs" :key="pair.num" class="move-row">
              <span class="move-num">{{ pair.num }}.</span>
              <span class="move-cell">{{ pair.white }}</span>
              <span class="move-cell">{{ pair.black }}</span>
            </div>
          </div>

          <div class="playing-footer">
            <div v-if="gamePhase === 'finished'" class="finished-banner-actions">
              <button type="button" class="btn-green-main full-w" @click="startGame">
                Нова партія
              </button>
              <button type="button" class="btn-secondary-dark full-w" @click="resetToBotSelect">
                Обрати іншого бота
              </button>
            </div>

            <div class="action-icons-row">
              <button
                type="button"
                class="act-btn"
                title="Здатися"
                :disabled="gamePhase !== 'playing'"
                @click="resignGame"
              >
                <Icon icon="mdi:flag-outline" />
                <span>Здатися</span>
              </button>

              <button
                type="button"
                class="act-btn"
                title="Скасувати хід"
                :disabled="gamePhase !== 'playing' || moveHistory.length < 2"
                @click="undoLastMove"
              >
                <Icon icon="mdi:undo" />
                <span>Назад</span>
              </button>

              <button
                type="button"
                class="act-btn"
                title="Підказка рушія"
                :disabled="gamePhase !== 'playing'"
                @click="showHint"
              >
                <Icon icon="mdi:lightbulb-outline" />
                <span>Підказка</span>
              </button>

              <button
                type="button"
                class="act-btn"
                title="Налаштування дошки"
                @click="openSettingsModal"
              >
                <Icon icon="mdi:cog-outline" />
                <span>Налаштування</span>
              </button>
            </div>
          </div>
        </template>
      </aside>
    </div>

    <!-- ==================== МОДАЛЬНЕ ВІКНО НАЛАШТУВАНЬ ==================== -->
    <div v-if="isSettingsOpen" class="settings-overlay" @click.self="isSettingsOpen = false">
      <div class="settings-modal">
        <div class="settings-head">
          <h3>Налаштування</h3>
          <button type="button" class="close-x" @click="isSettingsOpen = false">✕</button>
        </div>

        <!-- Прев'ю дошки з SVG-фігурами -->
        <div class="settings-preview-board">
          <div
            v-for="idx in 16"
            :key="idx"
            class="prev-sq"
            :style="{
              backgroundColor:
                (Math.floor((idx - 1) / 8) + ((idx - 1) % 8)) % 2 === 0
                  ? previewBoardTheme.light
                  : previewBoardTheme.dark
            }"
          >
            <svg viewBox="0 0 45 45" class="prev-piece-svg">
              <g
                v-if="idx > 8"
                :fill="getPieceColors('b', draftSettings.pieceStyle).fill"
                :stroke="getPieceColors('b', draftSettings.pieceStyle).stroke"
                stroke-width="1.6"
              >
                <path
                  d="M 22.5,9 C 19.5,9 17,11.5 17,14.5 C 17,16.5 18.1,18.3 19.8,19.2 C 17.6,20.5 16.2,22.9 16.2,25.6 C 16.2,27.5 17,29.2 18.3,30.4 C 14.5,31.9 12,35.4 12,39.5 L 33,39.5 C 33,35.4 30.5,31.9 26.7,30.4 C 28,29.2 28.8,27.5 28.8,25.6 C 28.8,22.9 27.4,20.5 25.2,19.2 C 26.9,18.3 28,16.5 28,14.5 C 28,11.5 25.5,9 22.5,9 z"
                />
              </g>
              <g
                v-else
                :fill="getPieceColors('w', draftSettings.pieceStyle).fill"
                :stroke="getPieceColors('w', draftSettings.pieceStyle).stroke"
                stroke-width="1.6"
              >
                <path d="M 9,39 L 36,39 L 36,36 L 9,36 L 9,39 z M 12,36 L 12,32 L 33,32 L 33,36 L 12,36 z M 11,14 L 11,9 L 15,9 L 15,11 L 20,11 L 20,9 L 25,9 L 25,11 L 30,11 L 30,9 L 34,9 L 34,14 L 31,17 L 31,29.5 L 32.5,32 L 12.5,32 L 14,29.5 L 14,17 z" />
              </g>
            </svg>
          </div>
        </div>

        <div class="settings-body">
          <div class="setting-row">
            <span>Фігури</span>
            <select v-model="draftSettings.pieceStyle">
              <option v-for="(val, key) in PIECE_STYLES" :key="key" :value="key">
                {{ val.name }}
              </option>
            </select>
          </div>

          <div class="setting-row">
            <span>Дошка</span>
            <select v-model="draftSettings.boardTheme">
              <option v-for="(val, key) in BOARD_THEMES" :key="key" :value="key">
                {{ val.name }}
              </option>
            </select>
          </div>

          <div class="setting-row">
            <span>Показувати координати на клітинках</span>
            <select v-model="draftSettings.showCoordinates">
              <option value="inside">Усередині</option>
              <option value="none">Вимкнено</option>
            </select>
          </div>

          <div class="setting-row">
            <span>Нотація із фігурами</span>
            <select v-model="draftSettings.pieceNotation">
              <option value="figurine">Фігурка (♘f3)</option>
              <option value="letter">Літера (Nf3)</option>
            </select>
          </div>

          <div class="setting-row">
            <span>Як ходити</span>
            <select v-model="draftSettings.moveMethod">
              <option value="both">Перетягніть або клацніть</option>
              <option value="click">Тільки клік</option>
              <option value="drag">Тільки перетягування</option>
            </select>
          </div>

          <div class="setting-row">
            <span>Підсвітити останній хід</span>
            <label class="switch">
              <input v-model="draftSettings.highlightLastMove" type="checkbox" />
              <span class="slider"></span>
            </label>
          </div>

          <div class="setting-row">
            <span>Грати зі звуком</span>
            <label class="switch">
              <input v-model="draftSettings.soundEnabled" type="checkbox" />
              <span class="slider"></span>
            </label>
          </div>

          <div class="setting-row">
            <span>Показувати доступні ходи</span>
            <label class="switch">
              <input v-model="draftSettings.showLegalMoves" type="checkbox" />
              <span class="slider"></span>
            </label>
          </div>
        </div>

        <div class="settings-footer">
          <button type="button" class="btn-secondary-dark" @click="isSettingsOpen = false">
            Скасувати
          </button>
          <button type="button" class="btn-green-main" @click="saveSettingsModal">
            Зберегти
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.chess-bots-arena {
  background: #262421;
  padding: 20px;
  border-bottom: 1px solid #312e2b;
}

.arena-layout {
  max-width: 1140px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 620px) 380px;
  justify-content: center;
  gap: 24px;
  align-items: start;
}

.board-column {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.player-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 2px;
}

.player-strip-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.strip-avatar {
  width: 38px;
  height: 38px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 21px;
  font-weight: 900;
  color: #ffffff;
  overflow: hidden;
  flex-shrink: 0;
}

.user-ava {
  background: #81b64c;
  font-size: 16px;
}

.strip-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.strip-name-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
}

.strip-name {
  font-weight: 800;
  color: #ffffff;
}

.strip-elo {
  color: #989795;
  font-size: 13px;
}

.thinking-badge {
  background: #312e2b;
  color: #81b64c;
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 999px;
  font-weight: 700;
}

.captured-row {
  display: flex;
  align-items: center;
  gap: 2px;
  min-height: 16px;
  font-size: 14px;
  color: #bababa;
}

.mat-plus {
  font-size: 11px;
  font-weight: 800;
  color: #989795;
  margin-left: 4px;
}

.board-gear-btn {
  background: transparent;
  border: none;
  color: #989795;
  font-size: 20px;
  cursor: pointer;
  padding: 4px;
}

.board-gear-btn:hover {
  color: #ffffff;
}

.board-wrapper {
  position: relative;
  width: 100%;
  aspect-ratio: 1;
  border-radius: 6px;
  overflow: hidden;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
}

.chess-board-grid {
  width: 100%;
  height: 100%;
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  grid-template-rows: repeat(8, 1fr);
  user-select: none;
}

.board-square {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.board-square.is-selected::after,
.board-square.is-last-move::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(245, 246, 130, 0.65);
  pointer-events: none;
}

.board-square.is-hint::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(129, 182, 76, 0.65);
  pointer-events: none;
}

.coord-rank {
  position: absolute;
  top: 3px;
  left: 4px;
  font-size: 11px;
  font-weight: 800;
  pointer-events: none;
  z-index: 2;
}

.coord-file {
  position: absolute;
  bottom: 2px;
  right: 4px;
  font-size: 11px;
  font-weight: 800;
  pointer-events: none;
  z-index: 2;
}

.legal-dot {
  width: 28%;
  height: 28%;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.22);
  z-index: 3;
  pointer-events: none;
}

.legal-dot.legal-capture {
  width: 86%;
  height: 86%;
  background: transparent;
  border: 5px solid rgba(0, 0, 0, 0.22);
}

/* ВЕКТОРНІ SVG ФІГУРИ СТИЛЮ NEO */
.piece-svg-wrap {
  width: 88%;
  height: 88%;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 4;
  cursor: grab;
  transition: transform 0.1s ease;
}

.piece-svg-wrap:active {
  cursor: grabbing;
  transform: scale(1.07);
}

.neo-piece-svg {
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.35));
}

.game-over-overlay {
  position: absolute;
  inset: 0;
  background: rgba(20, 19, 17, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 20;
  padding: 16px;
}

.game-over-card {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 12px;
  padding: 24px;
  text-align: center;
  width: 100%;
  max-width: 300px;
}

.go-trophy {
  font-size: 40px;
  margin-bottom: 8px;
}

.game-over-card h3 {
  margin: 0 0 6px;
  font-size: 20px;
}

.game-over-card p {
  margin: 0 0 18px;
  font-size: 13px;
  color: #989795;
}

.go-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* ПРАВА ПАНЕЛЬ БОТІВ */
.sidebar-panel {
  background: #211f1c;
  border: 1px solid #312e2b;
  border-radius: 10px;
  min-height: 620px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  overflow: hidden;
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 14px;
  border-bottom: 1px solid #2e2c29;
}

.panel-header h2 {
  margin: 0;
  font-size: 17px;
  font-weight: 800;
}

.selected-bot-showcase {
  padding: 16px 18px 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.speech-bubble {
  background: #ffffff;
  color: #1a1917;
  font-size: 13px;
  font-weight: 700;
  padding: 9px 14px;
  border-radius: 10px;
  position: relative;
  margin-bottom: 12px;
  max-width: 280px;
}

.speech-bubble::after {
  content: '';
  position: absolute;
  bottom: -6px;
  left: 50%;
  transform: translateX(-50%);
  border-width: 6px 6px 0;
  border-style: solid;
  border-color: #ffffff transparent transparent;
}

.showcase-avatar {
  width: 72px;
  height: 72px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 38px;
  margin-bottom: 8px;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35);
}

.showcase-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 16px;
}

.elo-pill {
  background: #312e2b;
  color: #bababa;
  font-size: 12px;
  padding: 2px 7px;
  border-radius: 5px;
  font-weight: 700;
}

.showcase-desc {
  margin: 6px 0 0;
  font-size: 12.5px;
  color: #989795;
}

.bots-accordion {
  flex: 1;
  overflow-y: auto;
  padding: 8px 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.bot-cat-block {
  background: #262421;
  border: 1px solid #312e2b;
  border-radius: 8px;
  overflow: hidden;
}

.bot-cat-header {
  width: 100%;
  background: transparent;
  border: none;
  color: #ffffff;
  padding: 10px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
}

.bot-cat-header:hover {
  background: #2c2926;
}

.cat-right {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #989795;
}

.bot-avatars-row {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
  padding: 8px 10px 10px;
  border-top: 1px solid #312e2b;
}

.bot-pick-card {
  background: #1e1d1a;
  border: 2px solid transparent;
  border-radius: 8px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  color: #ffffff;
  cursor: pointer;
}

.bot-pick-card.active {
  border-color: #81b64c;
  background: rgba(129, 182, 76, 0.12);
}

.pick-ava {
  width: 40px;
  height: 40px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
}

.pick-name {
  font-size: 12.5px;
  font-weight: 800;
}

.pick-elo {
  font-size: 11px;
  color: #989795;
}

.setup-footer {
  padding: 12px 14px 14px;
  background: #1a1917;
  border-top: 1px solid #2e2c29;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.btn-params-toggle {
  width: 100%;
  background: #262421;
  border: 1px solid #3c3a37;
  color: #e5e7eb;
  padding: 8px 12px;
  border-radius: 7px;
  font-size: 13px;
  font-weight: 700;
  display: flex;
  justify-content: space-between;
  align-items: center;
  cursor: pointer;
}

.params-box {
  background: #262421;
  border: 1px solid #312e2b;
  border-radius: 7px;
  padding: 8px 10px;
}

.params-label {
  display: block;
  font-size: 11.5px;
  color: #989795;
  margin-bottom: 6px;
}

.side-selector {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}

.side-selector button {
  background: #1a1917;
  border: 1px solid #3c3a37;
  color: #bababa;
  padding: 6px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.side-selector button.active {
  border-color: #81b64c;
  color: #ffffff;
  background: rgba(129, 182, 76, 0.16);
}

.btn-green-main {
  background: #81b64c;
  color: #ffffff;
  border: none;
  padding: 13px 20px;
  border-radius: 8px;
  font-size: 16px;
  font-weight: 900;
  cursor: pointer;
  box-shadow: 0 4px 0 #5d8734;
}

.btn-green-main:hover {
  background: #95bb4a;
}

.btn-secondary-dark {
  background: #312e2b;
  color: #e5e7eb;
  border: 1px solid #45423e;
  padding: 10px 16px;
  border-radius: 8px;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
}

.full-w {
  width: 100%;
}

.active-bot-chat {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  background: #1a1917;
  border-bottom: 1px solid #2e2c29;
}

.chat-bot-ava {
  width: 44px;
  height: 44px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  flex-shrink: 0;
}

.chat-speech-box {
  background: #ffffff;
  color: #1a1917;
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 12.5px;
  font-weight: 700;
  line-height: 1.4;
}

.opening-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  background: #262421;
  border-bottom: 1px solid #2e2c29;
  font-size: 12px;
  font-weight: 700;
  color: #bababa;
}

.moves-log-box {
  flex: 1;
  overflow-y: auto;
  padding: 10px 14px;
  font-size: 13px;
}

.moves-empty {
  color: #989795;
  text-align: center;
  padding: 24px 0;
}

.move-row {
  display: grid;
  grid-template-columns: 36px 1fr 1fr;
  padding: 4px 6px;
  border-radius: 4px;
}

.move-row:nth-child(odd) {
  background: rgba(255, 255, 255, 0.03);
}

.move-num {
  color: #989795;
}

.move-cell {
  font-weight: 700;
  color: #e5e7eb;
}

.playing-footer {
  padding: 12px;
  background: #1a1917;
  border-top: 1px solid #2e2c29;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.finished-banner-actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.action-icons-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}

.act-btn {
  background: #262421;
  border: 1px solid #312e2b;
  border-radius: 6px;
  padding: 7px 4px;
  color: #bababa;
  font-size: 11px;
  font-weight: 700;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  cursor: pointer;
}

.act-btn:hover:not(:disabled) {
  background: #312e2b;
  color: #ffffff;
}

.act-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* МОДАЛКА НАЛАШТУВАНЬ */
.settings-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.78);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 3200;
  padding: 16px;
}

.settings-modal {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 12px;
  width: 100%;
  max-width: 440px;
  overflow: hidden;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.7);
}

.settings-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 18px;
  border-bottom: 1px solid #312e2b;
}

.settings-head h3 {
  margin: 0;
  font-size: 17px;
  font-weight: 800;
}

.close-x {
  background: transparent;
  border: none;
  color: #989795;
  font-size: 18px;
  cursor: pointer;
}

.settings-preview-board {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  height: 92px;
  margin: 12px 18px 4px;
  border-radius: 6px;
  overflow: hidden;
}

.prev-sq {
  display: flex;
  align-items: center;
  justify-content: center;
}

.prev-piece-svg {
  width: 82%;
  height: 82%;
}

.settings-body {
  padding: 10px 18px;
  max-height: 330px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  color: #e5e7eb;
}

.setting-row select {
  background: #1a1917;
  border: 1px solid #3c3a37;
  color: #ffffff;
  padding: 6px 10px;
  border-radius: 6px;
  font-size: 12.5px;
  min-width: 175px;
}

.switch {
  position: relative;
  display: inline-block;
  width: 42px;
  height: 22px;
}

.switch input {
  opacity: 0;
  width: 0;
  height: 0;
}

.slider {
  position: absolute;
  inset: 0;
  background-color: #3c3a37;
  border-radius: 999px;
  cursor: pointer;
  transition: 0.2s;
}

.slider::before {
  content: '';
  position: absolute;
  height: 16px;
  width: 16px;
  left: 3px;
  bottom: 3px;
  background-color: #ffffff;
  border-radius: 50%;
  transition: 0.2s;
}

.switch input:checked + .slider {
  background-color: #81b64c;
}

.switch input:checked + .slider::before {
  transform: translateX(20px);
}

.settings-footer {
  padding: 12px 18px;
  background: #1e1d1a;
  border-top: 1px solid #312e2b;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

@media (max-width: 1024px) {
  .arena-layout {
    grid-template-columns: 1fr;
    max-width: 560px;
  }

  .sidebar-panel {
    min-height: auto;
  }
}
</style>