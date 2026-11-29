<script setup>
import { ref, reactive, computed, watch } from 'vue'
import { Chess } from 'chess.js'
import { Icon } from '@iconify/vue'
import { currentUser, updateUserProfile } from '../utils/storage.js'
import { BOT_CATEGORIES, computeBotMove, detectOpening } from '../utils/botEngine.js'

const emit = defineEmits(['open-forum', 'open-profile'])

// Налаштування дошки та гри (як у модалці Chess.com на відео)
const defaultSettings = {
  pieceStyle: 'neo', // 'neo' | 'wood' | 'classic' | 'alpha'
  boardTheme: 'icy', // 'icy' | 'green' | 'wood' | 'blue' | 'purple'
  showCoordinates: 'inside', // 'inside' | 'outside' | 'none'
  pieceNotation: 'figurine', // 'figurine' | 'letter'
  animationSpeed: 'medium',
  moveMethod: 'both', // 'both' | 'click' | 'drag'
  highlightLastMove: true,
  soundEnabled: true,
  showLegalMoves: true,
  whiteBottom: true
}

const savedRaw = localStorage.getItem('chess_ua_board_settings')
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
  localStorage.setItem('chess_ua_board_settings', JSON.stringify(settings))
  isSettingsOpen.value = false
}

// Теми дошки (точно як у списку на відео: Крижаний, Зелений, Дерев'яний, Синій, Фіолетовий)
const BOARD_THEMES = {
  icy: { name: 'Крижаний', light: '#dae9f4', dark: '#7395b5', highlight: 'rgba(255, 235, 59, 0.55)' },
  green: { name: 'Зелений', light: '#ebecd0', dark: '#739552', highlight: 'rgba(245, 246, 130, 0.7)' },
  wood: { name: "Дерев'яний", light: '#e8cfa6', dark: '#a66d4f', highlight: 'rgba(255, 215, 0, 0.5)' },
  blue: { name: 'Синій', light: '#dee3e6', dark: '#4b7399', highlight: 'rgba(255, 235, 59, 0.5)' },
  purple: { name: 'Фіолетовий', light: '#e2d9f3', dark: '#7b61a8', highlight: 'rgba(255, 235, 59, 0.5)' }
}

const PIECE_STYLES = {
  neo: { name: 'Нео' },
  wood: { name: 'Дерево' },
  classic: { name: 'Класика' },
  alpha: { name: 'Альфа' }
}

const activeBoardTheme = computed(() => BOARD_THEMES[settings.boardTheme] || BOARD_THEMES.icy)
const previewBoardTheme = computed(() => BOARD_THEMES[draftSettings.boardTheme] || BOARD_THEMES.icy)

// Звуки ходів через Web Audio API
const playChessSound = (type = 'move') => {
  if (!settings.soundEnabled) return
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)

    if (type === 'capture') {
      osc.frequency.value = 210
      gain.gain.setValueAtTime(0.18, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14)
    } else if (type === 'check' || type === 'end') {
      osc.frequency.value = 520
      gain.gain.setValueAtTime(0.2, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25)
    } else {
      osc.frequency.value = 340
      gain.gain.setValueAtTime(0.12, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09)
    }
    osc.start()
    osc.stop(ctx.currentTime + 0.25)
  } catch {
    // Ігноруємо обмеження автозапуску звуку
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

const selectedBot = ref(BOT_CATEGORIES[0].bots[0]) // Marko 400 за замовчуванням
const playerSideChoice = ref('w') // 'w' | 'random' | 'b'
const playerActualColor = ref('w')
const showParamsPanel = ref(false)

// Стан партії
const gamePhase = ref('setup') // 'setup' | 'playing' | 'finished'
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

// Відображення клітинок дошки 8x8
const displayRanks = computed(() => {
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1']
  return playerActualColor.value === 'w' ? ranks : [...ranks].reverse()
})

const displayFiles = computed(() => {
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
  return playerActualColor.value === 'w' ? files : [...files].reverse()
})

const boardSquares = computed(() => {
  // Реактивна прив'язка до boardFen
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

// Підрахунок вибитих фігур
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
    lostByWhite, // Фігури, які з'їли чорні
    lostByBlack, // Фігури, які з'їли білі
    whiteDiff: whiteScore - blackScore,
    blackDiff: blackScore - whiteScore
  }
})

const openingTitle = computed(() => detectOpening(moveHistory.value))

// Пари ходів для таблиці праворуч (1. e4 e6)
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

// SVG-фігури у різних стилях (Нео, Дерево, Класика, Альфа)
const PIECE_GLYPHS = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
}

// Запуск партії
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
  playChessSound('move')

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

  // Оновлюємо статистику авторизованого гравця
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
    } else if (executed.captured) {
      playChessSound('capture')
      botSpeech.value = selectedBot.value.phrases.botCapture
    } else {
      playChessSound('move')
    }

    await finishGameCheck()
  }, 450)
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

// Drag & Drop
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

// Нижні кнопки керування під час партії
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
                  {{ PIECE_GLYPHS[playerActualColor][p] }}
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
          <div class="chess-board-grid" :class="[`pieces-${settings.pieceStyle}`]">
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
              <!-- Координати всередині клітинок (як на відео) -->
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

              <!-- Фігура -->
              <span
                v-if="cell.piece"
                class="chess-piece"
                :class="[`color-${cell.piece.color}`, `style-${settings.pieceStyle}`]"
                :draggable="cell.piece.color === playerActualColor && gamePhase === 'playing'"
                @dragstart="handleDragStart(cell.sq)"
              >
                {{ PIECE_GLYPHS[cell.piece.color][cell.piece.type] }}
              </span>
            </div>
          </div>

          <!-- Оверлей завершення партії (як на 1:14 відео: «Нова партія / Продовжити») -->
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
                  {{ PIECE_GLYPHS[playerActualColor === 'w' ? 'b' : 'w'][p] }}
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

        <!-- РЕЖИМ 1: ВИБІР БОТА (до початку партії) -->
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

          <!-- Акордеон рівнів ботів (як на відео: Для новачків, Початківець, Середній рівень, Розширений, Майстер) -->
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

          <!-- Параметри (вибір кольору) + Кнопка «Грайте» -->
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

        <!-- РЕЖИМ 2: ПАРТІЯ ТРИВАЄ АБО ЗАВЕРШЕНА (як на 0:16–0:36 відео) -->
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

          <!-- Таблиця ходів -->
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

          <!-- Нижня панель керування партією -->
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

    <!-- ==================== МОДАЛЬНЕ ВІКНО НАЛАШТУВАНЬ (1-в-1 ЯК НА ВІДЕО 0:38) ==================== -->
    <div v-if="isSettingsOpen" class="settings-overlay" @click.self="isSettingsOpen = false">
      <div class="settings-modal">
        <div class="settings-head">
          <h3>Налаштування</h3>
          <button type="button" class="close-x" @click="isSettingsOpen = false">✕</button>
        </div>

        <!-- Міні-прев'ю дошки зверху модалки (як на відео) -->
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
            <span
              v-if="idx <= 8"
              class="prev-piece"
              :class="[`style-${draftSettings.pieceStyle}`, 'color-b']"
            >
              {{ ['♜', '♞', '♝', '♛', '♚', '♝', '♞', '♜'][idx - 1] }}
            </span>
            <span
              v-else
              class="prev-piece"
              :class="[`style-${draftSettings.pieceStyle}`, 'color-b']"
            >
              ♟
            </span>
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

/* ЛІВА КОЛОНКА З ДОШКОЮ */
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
  font-size: 13px;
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

/* ШАХІВНИЦЯ */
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
  background: rgba(255, 235, 59, 0.42);
  pointer-events: none;
}

.board-square.is-hint::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(129, 182, 76, 0.55);
  pointer-events: none;
}

.coord-rank {
  position: absolute;
  top: 2px;
  left: 4px;
  font-size: 11px;
  font-weight: 800;
  pointer-events: none;
}

.coord-file {
  position: absolute;
  bottom: 2px;
  right: 4px;
  font-size: 11px;
  font-weight: 800;
  pointer-events: none;
}

.legal-dot {
  width: 28%;
  height: 28%;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.22);
  z-index: 2;
  pointer-events: none;
}

.legal-dot.legal-capture {
  width: 84%;
  height: 84%;
  background: transparent;
  border: 5px solid rgba(0, 0, 0, 0.22);
}

/* ФІГУРИ */
.chess-piece {
  font-size: clamp(32px, 5.4vw, 54px);
  line-height: 1;
  z-index: 3;
  transition: transform 0.12s ease;
}

.chess-piece.color-w {
  color: #ffffff;
  text-shadow: 0 2px 3px rgba(0, 0, 0, 0.65), 0 0 1px #000;
}

.chess-piece.color-b {
  color: #1c1b19;
  text-shadow: 0 1px 1px rgba(255, 255, 255, 0.25);
}

.chess-piece.style-wood.color-w {
  color: #f7e4c6;
  text-shadow: 0 2px 4px rgba(58, 32, 16, 0.85);
}

.chess-piece.style-wood.color-b {
  color: #4a2816;
  text-shadow: 0 1px 2px rgba(255, 230, 200, 0.3);
}

.chess-piece.style-alpha {
  font-family: 'Segoe UI Symbol', 'Arial Unicode MS', sans-serif;
  transform: scale(1.06);
}

/* ОВЕРЛЕЙ ЗАВЕРШЕННЯ ГРИ */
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

/* АКОРДЕОН КАТЕГОРІЙ БОТІВ */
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

/* ПАНЕЛЬ ПІД ЧАС ПАРТІЇ */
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

/* МОДАЛКА НАЛАШТУВАНЬ (1-в-1 ЯК НА ВІДЕО) */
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

.prev-piece {
  font-size: 28px;
  color: #1c1b19;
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

/* Тумблер як на Chess.com */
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