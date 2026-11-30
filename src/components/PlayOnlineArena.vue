<script setup>
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue'
import { Chess } from 'chess.js'
import { Icon } from '@iconify/vue'
import {
  collection,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  serverTimestamp
} from 'firebase/firestore'
import { db } from '../firebase.js'
import { currentUser, updateUserProfile } from '../utils/storage.js'
import { usersByNick, allUsersList, initForumListeners } from '../forumStore.js'
import { detectOpening } from '../utils/botEngine.js'

const props = defineProps({
  initialGameId: { type: String, default: '' }
})

const emit = defineEmits(['open-bots', 'open-profile', 'open-forum', 'game-joined', 'game-left'])
// Налаштування дошки та звуків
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

// Звуки ходів Chess.com (Web Audio API)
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

const playWoodTap = (ctx, timeOffset = 0, pitch = 165, gainLevel = 0.5, duration = 0.055) => {
  const t = ctx.currentTime + timeOffset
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
    if (type === 'move') playWoodTap(ctx, 0, 165, 0.5, 0.055)
    else if (type === 'capture') {
      playWoodTap(ctx, 0, 230, 0.6, 0.045)
      playWoodTap(ctx, 0.032, 135, 0.55, 0.065)
    } else if (type === 'castle') {
      playWoodTap(ctx, 0, 165, 0.45, 0.05)
      playWoodTap(ctx, 0.085, 180, 0.45, 0.05)
    } else if (type === 'check') {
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
    // Ігноруємо обмеження браузера
  }
}

// ==================== СТАН ЛОБІ ТА СТВОРЕННЯ ЗАПИТУ (ЛИШЕ РЕАЛЬНІ ГРАВЦІ) ====================
const viewMode = ref('lobby') // 'lobby' | 'game'
const lobbyTab = ref('lobby') // 'quick' | 'lobby' | 'playing'
const isCreateModalOpen = ref(false)
const isFriendChallengeOpen = ref(false)
const friendSearchInput = ref('')
const lobbyToastMsg = ref('')

const showLobbyNotice = (msg) => {
  lobbyToastMsg.value = msg
  setTimeout(() => {
    lobbyToastMsg.value = ''
  }, 3200)
}

const quickPools = [
  { minutes: 1, increment: 0, label: 'Куля' },
  { minutes: 2, increment: 1, label: 'Куля' },
  { minutes: 3, increment: 0, label: 'Бліц' },
  { minutes: 3, increment: 2, label: 'Бліц' },
  { minutes: 5, increment: 0, label: 'Бліц' },
  { minutes: 5, increment: 3, label: 'Бліц' },
  { minutes: 10, increment: 0, label: 'Рапід' },
  { minutes: 10, increment: 5, label: 'Рапід' },
  { minutes: 15, increment: 10, label: 'Рапід' },
  { minutes: 30, increment: 0, label: 'Класика' },
  { minutes: 30, increment: 20, label: 'Класика' }
]

const seekForm = reactive({
  variant: 'Стандартні шахи',
  timeControl: 'realtime',
  minutes: 3,
  increment: 2,
  rated: true,
  ratingMinOffset: -500,
  ratingMaxOffset: 500,
  color: 'random'
})

const myPlayerNick = computed(() => currentUser.value?.nickname || 'Гість_UA')
const myPlayerElo = computed(() => currentUser.value?.elo ?? 1200)
const myPlayerAvatar = computed(() => currentUser.value?.avatarUrl || '')

// Виключно реальні запити на гру з Firestore (без ботів)
const liveSeeks = ref([])
const activeOnlineGames = ref([])
const myActiveSeekId = ref(null)

const getTimeCategoryIcon = (mins) => {
  if (mins <= 2) return '🔥'
  if (mins <= 5) return '⚡'
  if (mins <= 15) return '⏱️'
  return '🐢'
}

const getTimeCategoryName = (mins) => {
  if (mins <= 2) return 'Куля'
  if (mins <= 5) return 'Бліц'
  if (mins <= 15) return 'Рапід'
  return 'Класика'
}

let unsubSeeks = null
let unsubGamesList = null
let unsubActiveGame = null

onMounted(() => {
  initForumListeners()

  if (props.initialGameId) {
    joinOnlineGame(props.initialGameId)
  }

  try {
    const qSeeks = query(collection(db, 'chess_seeks'), orderBy('createdAt', 'desc'), limit(40))
    unsubSeeks = onSnapshot(qSeeks, (snap) => {
      const items = []
      const meLower = myPlayerNick.value.trim().toLowerCase()
      snap.forEach((docSnap) => {
        const d = docSnap.data()
        if (d.status === 'open') {
          items.push({ id: docSnap.id, ...d })
        } else if (
          d.status === 'matched' &&
          d.gameId &&
          d.creatorNick?.trim().toLowerCase() === meLower &&
          activeGameId.value !== d.gameId
        ) {
          myActiveSeekId.value = null
          joinOnlineGame(d.gameId)
        }
      })
      liveSeeks.value = items
    })

    const qGames = query(collection(db, 'chess_online_games'), orderBy('createdAt', 'desc'), limit(20))
    unsubGamesList = onSnapshot(qGames, (snap) => {
      const games = []
      snap.forEach((docSnap) => {
        const d = docSnap.data()
        if (d.status === 'active') {
          games.push({ id: docSnap.id, ...d })
        }
      })
      activeOnlineGames.value = games
    })
  } catch {
    // Fallback
  }
})

onUnmounted(() => {
  if (unsubSeeks) unsubSeeks()
  if (unsubGamesList) unsubGamesList()
  if (unsubActiveGame) unsubActiveGame()
  if (clockInterval) clearInterval(clockInterval)
})

const openCreateSeekModal = () => {
  if (!currentUser.value) {
    window.dispatchEvent(new CustomEvent('open-chess-auth', { detail: { tab: 'login' } }))
    return
  }
  isCreateModalOpen.value = true
}

const createSeekWithColor = async (chosenColor) => {
  if (!currentUser.value) {
    window.dispatchEvent(new CustomEvent('open-chess-auth', { detail: { tab: 'login' } }))
    return
  }

  seekForm.color = chosenColor
  isCreateModalOpen.value = false

  // Якщо у користувача вже є відкритий запит — видаляємо старий
  if (myActiveSeekId.value) {
    await cancelMySeek(myActiveSeekId.value)
  }

  const docRef = await addDoc(collection(db, 'chess_seeks'), {
    creatorId: currentUser.value.id || '',
    creatorNick: myPlayerNick.value,
    creatorElo: myPlayerElo.value,
    creatorAvatar: myPlayerAvatar.value,
    creatorFlag: '🇺🇦',
    minutes: Number(seekForm.minutes),
    increment: Number(seekForm.increment),
    variant: seekForm.variant,
    rated: Boolean(seekForm.rated),
    color: chosenColor,
    status: 'open',
    createdAt: serverTimestamp()
  })
  myActiveSeekId.value = docRef.id
  lobbyTab.value = 'lobby'
  showLobbyNotice(`Запит (${seekForm.minutes}+${seekForm.increment}) створено! Очікуємо реального суперника...`)
}

const cancelMySeek = async (seekId) => {
  try {
    await deleteDoc(doc(db, 'chess_seeks', seekId))
  } catch {
    // ignore
  }
  if (myActiveSeekId.value === seekId) myActiveSeekId.value = null
}

// Швидкий старт: шукає реального суперника з таким же контролем часу або створює запит у лобі
const handleQuickStartPool = async (pool) => {
  if (!currentUser.value) {
    window.dispatchEvent(new CustomEvent('open-chess-auth', { detail: { tab: 'login' } }))
    return
  }

  const matchingSeek = liveSeeks.value.find(
    (s) =>
      s.creatorNick.toLowerCase() !== myPlayerNick.value.toLowerCase() &&
      Number(s.minutes) === pool.minutes &&
      Number(s.increment) === pool.increment
  )

// Швидкий старт: шукає реального суперника з таким же контролем часу або створює запит у лобі
const handleQuickStartPool = async (pool) => {
  if (!currentUser.value) {
    window.dispatchEvent(new CustomEvent('open-chess-auth', { detail: { tab: 'login' } }))
    return
  }

  const matchingSeek = liveSeeks.value.find(
    (s) =>
      s.creatorNick.toLowerCase() !== myPlayerNick.value.toLowerCase() &&
      Number(s.minutes) === pool.minutes &&
      Number(s.increment) === pool.increment
  )

  if (matchingSeek) {
    await handleAcceptSeek(matchingSeek)
    return
  }

  seekForm.minutes = pool.minutes
  seekForm.increment = pool.increment
  seekForm.rated = true
  await createSeekWithColor('random')
}

const isAcceptingSeek = ref(false)

const handleAcceptSeek = async (seek) => {
  if (!currentUser.value) {
    window.dispatchEvent(new CustomEvent('open-chess-auth', { detail: { tab: 'login' } }))
    return
  }

  if (seek.creatorNick.toLowerCase() === myPlayerNick.value.toLowerCase()) {
    await cancelMySeek(seek.id)
    showLobbyNotice('Ваш запит на гру скасовано.')
    return
  }

  if (isAcceptingSeek.value) return
  isAcceptingSeek.value = true

  try {
    const creatorPlaysWhite =
      seek.color === 'w' ? true : seek.color === 'b' ? false : Math.random() < 0.5

    const whitePlayer = creatorPlaysWhite
      ? {
          nick: seek.creatorNick,
          elo: seek.creatorElo,
          avatar: seek.creatorAvatar || '',
          flag: seek.creatorFlag || '🇺🇦'
        }
      : {
          nick: myPlayerNick.value,
          elo: myPlayerElo.value,
          avatar: myPlayerAvatar.value,
          flag: '🇺🇦'
        }

    const blackPlayer = creatorPlaysWhite
      ? {
          nick: myPlayerNick.value,
          elo: myPlayerElo.value,
          avatar: myPlayerAvatar.value,
          flag: '🇺🇦'
        }
      : {
          nick: seek.creatorNick,
          elo: seek.creatorElo,
          avatar: seek.creatorAvatar || '',
          flag: seek.creatorFlag || '🇺🇦'
        }

    const initialMs = Number(seek.minutes) * 60 * 1000
    const gameDoc = await addDoc(collection(db, 'chess_online_games'), {
      white: whitePlayer,
      black: blackPlayer,
      fen: new Chess().fen(),
      history: [],
      lastMove: null,
      minutes: Number(seek.minutes),
      increment: Number(seek.increment),
      rated: Boolean(seek.rated),
      whiteTimeMs: initialMs,
      blackTimeMs: initialMs,
      status: 'active',
      winner: '',
      winReason: '',
      drawOfferBy: '',
      chat: [
        {
          id: 'sys-1',
          system: true,
          text: `НОВА ПАРТІЯ: ${whitePlayer.nick} (${whitePlayer.elo}) vs ${blackPlayer.nick} (${blackPlayer.elo}) (${seek.minutes} + ${seek.increment})`
        }
      ],
      createdAt: serverTimestamp()
    })

    await updateDoc(doc(db, 'chess_seeks', seek.id), {
      status: 'matched',
      gameId: gameDoc.id
    })

    joinOnlineGame(gameDoc.id)
  } finally {
    isAcceptingSeek.value = false
  }
}
  const whitePlayer = creatorPlaysWhite
    ? {
        nick: seek.creatorNick,
        elo: seek.creatorElo,
        avatar: seek.creatorAvatar || '',
        flag: seek.creatorFlag || '🇺🇦'
      }
    : {
        nick: myPlayerNick.value,
        elo: myPlayerElo.value,
        avatar: myPlayerAvatar.value,
        flag: '🇺🇦'
      }

  const blackPlayer = creatorPlaysWhite
    ? {
        nick: myPlayerNick.value,
        elo: myPlayerElo.value,
        avatar: myPlayerAvatar.value,
        flag: '🇺🇦'
      }
    : {
        nick: seek.creatorNick,
        elo: seek.creatorElo,
        avatar: seek.creatorAvatar || '',
        flag: seek.creatorFlag || '🇺🇦'
      }

  const initialMs = Number(seek.minutes) * 60 * 1000
  const gameDoc = await addDoc(collection(db, 'chess_online_games'), {
    white: whitePlayer,
    black: blackPlayer,
    fen: new Chess().fen(),
    history: [],
    lastMove: null,
    minutes: Number(seek.minutes),
    increment: Number(seek.increment),
    rated: Boolean(seek.rated),
    whiteTimeMs: initialMs,
    blackTimeMs: initialMs,
    status: 'active',
    winner: '',
    winReason: '',
    drawOfferBy: '',
    chat: [
      {
        id: 'sys-1',
        system: true,
        text: `НОВА ПАРТІЯ: ${whitePlayer.nick} (${whitePlayer.elo}) vs ${blackPlayer.nick} (${blackPlayer.elo}) (${seek.minutes} + ${seek.increment})`
      }
    ],
    createdAt: serverTimestamp()
  })

  await updateDoc(doc(db, 'chess_seeks', seek.id), {
    status: 'matched',
    gameId: gameDoc.id
  })

  joinOnlineGame(gameDoc.id)
}

const sendDirectChallengeToFriend = async (friend) => {
  if (!currentUser.value) {
    window.dispatchEvent(new CustomEvent('open-chess-auth', { detail: { tab: 'login' } }))
    return
  }
  isFriendChallengeOpen.value = false

  await addDoc(collection(db, 'forum_conversations'), {
    participants: [myPlayerNick.value.toLowerCase(), friend.nickname.toLowerCase()],
    senderNick: myPlayerNick.value,
    recipientNick: friend.nickname,
    title: `⚔️ Виклик на шахову партію (${seekForm.minutes}+${seekForm.increment})`,
    content: `Привіт! Я створив запит на гру (${seekForm.minutes} хв + ${seekForm.increment} сек) у розділі «Грати Онлайн». Заходь у Лобі та приймай виклик!`,
    createdAt: serverTimestamp()
  })

  await createSeekWithColor('random')
  showLobbyNotice(`Виклик надіслано гравцю ${friend.nickname}, а запит відкрито у Лобі!`)
}

// ==================== СТАН ПАРТІЇ (ВІДЕО 2 - CHESS.COM) ====================
const activeGameId = ref(null)
const manualFlipOffset = ref(false)
const rightTab = ref('game') // 'game' | 'chat' | 'info'
const showVsBanner = ref(false)

const chess = new Chess()
const boardFen = ref(chess.fen())
const moveHistory = ref([])
const selectedSquare = ref(null)
const legalTargets = ref([])
const lastMove = ref(null)

const gameMeta = reactive({
  white: { nick: '', elo: 1200, avatar: '', flag: '🇺🇦' },
  black: { nick: '', elo: 1200, avatar: '', flag: '🇺🇦' },
  minutes: 3,
  increment: 2,
  rated: true,
  status: 'active',
  winner: '',
  winReason: '',
  drawOfferBy: '',
  chat: []
})

const whiteTimeMs = ref(180000)
const blackTimeMs = ref(180000)
let clockInterval = null

// Взаємодія з профілем суперника
const showOpponentCard = ref(false)
const opponentFriendAdded = ref(false)
const opponentBlocked = ref(false)
const opponentActionToast = ref('')

const triggerOpponentToast = (msg) => {
  opponentActionToast.value = msg
  setTimeout(() => {
    opponentActionToast.value = ''
  }, 2600)
}

// Точне визначення кольору поточного користувача в матчі
const playerColor = computed(() => {
  const me = myPlayerNick.value.trim().toLowerCase()
  if (gameMeta.black.nick.trim().toLowerCase() === me) return 'b'
  return 'w'
})

// Чи має дошка бути перевернутою (чорні знизу)
const isBoardFlipped = computed(() => {
  const baseFlipped = playerColor.value === 'b'
  return manualFlipOffset.value ? !baseFlipped : baseFlipped
})

// Верхній гравець (завжди суперник)
const topPlayer = computed(() => {
  return isBoardFlipped.value
    ? { ...gameMeta.white, color: 'w', timeMs: whiteTimeMs.value }
    : { ...gameMeta.black, color: 'b', timeMs: blackTimeMs.value }
})

// Нижній гравець (завжди ВИ — і ваші фігури завжди знизу!)
const bottomPlayer = computed(() => {
  return isBoardFlipped.value
    ? { ...gameMeta.black, color: 'b', timeMs: blackTimeMs.value }
    : { ...gameMeta.white, color: 'w', timeMs: whiteTimeMs.value }
})

const formatClock = (ms) => {
  const safe = Math.max(0, ms)
  const totalSec = Math.floor(safe / 1000)
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  if (safe < 10000) {
    const tenths = Math.floor((safe % 1000) / 100)
    return `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

const startClockTimer = () => {
  if (clockInterval) clearInterval(clockInterval)
  clockInterval = setInterval(() => {
    if (gameMeta.status !== 'active') return
    if (chess.turn() === 'w') {
      whiteTimeMs.value = Math.max(0, whiteTimeMs.value - 200)
      if (whiteTimeMs.value === 0) {
        concludeMatch('b', 'Час вичерпано')
      }
    } else {
      blackTimeMs.value = Math.max(0, blackTimeMs.value - 200)
      if (blackTimeMs.value === 0) {
        concludeMatch('w', 'Час вичерпано')
      }
    }
  }, 200)
}

const joinOnlineGame = (gameId) => {
  activeGameId.value = gameId
  manualFlipOffset.value = false
  viewMode.value = 'game'
  rightTab.value = 'game'
  showVsBanner.value = true
  setTimeout(() => {
    showVsBanner.value = false
  }, 2200)
  playChessSound('start')

  if (unsubActiveGame) unsubActiveGame()
  unsubActiveGame = onSnapshot(doc(db, 'chess_online_games', gameId), (snap) => {
    if (!snap.exists()) return
    const d = snap.data()
    gameMeta.white = d.white
    gameMeta.black = d.black
    gameMeta.minutes = d.minutes
    gameMeta.increment = d.increment
    gameMeta.rated = d.rated
    gameMeta.status = d.status
    gameMeta.winner = d.winner || ''
    gameMeta.winReason = d.winReason || ''
    gameMeta.drawOfferBy = d.drawOfferBy || ''
    gameMeta.chat = d.chat || []
    whiteTimeMs.value = d.whiteTimeMs
    blackTimeMs.value = d.blackTimeMs
    if (d.lastMove) lastMove.value = d.lastMove

    if (d.fen !== boardFen.value) {
      chess.load(d.fen)
      boardFen.value = d.fen
      moveHistory.value = d.history || []
      playChessSound('move')
    }
    startClockTimer()
  })
}

watch(
  () => currentUser.value?.nickname,
  () => {
    manualFlipOffset.value = false
  }
)

// Дошка та фігури
const displayRanks = computed(() => {
  const ranks = ['8', '7', '6', '5', '4', '3', '2', '1']
  return !isBoardFlipped.value ? ranks : [...ranks].reverse()
})

const displayFiles = computed(() => {
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
  return !isBoardFlipped.value ? files : [...files].reverse()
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
      list.push({ sq, rank, file, rIdx, fIdx, isLight, piece })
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
      if (cell && cell.type !== 'k') current[cell.color][cell.type]++
    }
  }
  const vals = { p: 1, n: 3, b: 3, r: 5, q: 9 }
  let wScore = 0
  let bScore = 0
  const lostByW = []
  const lostByB = []
  for (const t of ['q', 'r', 'b', 'n', 'p']) {
    for (let i = 0; i < Math.max(0, initial[t] - current.w[t]); i++) lostByW.push(t)
    for (let i = 0; i < Math.max(0, initial[t] - current.b[t]); i++) lostByB.push(t)
    wScore += current.w[t] * vals[t]
    bScore += current.b[t] * vals[t]
  }
  return { lostByW, lostByB, wDiff: wScore - bScore, bDiff: bScore - wScore }
})

const MINI_GLYPHS = {
  w: { q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
}

const getPieceColors = (color) => {
  return color === 'w'
    ? { fill: '#f8f8f6', shade: '#d8d8d4', stroke: '#232220', accent: '#232220' }
    : { fill: '#4e4d4b', shade: '#333230', stroke: '#141413', accent: '#d4d3d0' }
}

const openingTitle = computed(() => detectOpening(moveHistory.value))

const formatSan = (san) => {
  if (!san || settings.pieceNotation === 'letter') return san
  return san
    .replace(/^K/, '♔')
    .replace(/^Q/, '♕')
    .replace(/^R/, '♖')
    .replace(/^B/, '♗')
    .replace(/^N/, '♘')
}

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

const concludeMatch = async (winnerColor, reason) => {
  if (gameMeta.status === 'finished') return
  gameMeta.status = 'finished'
  gameMeta.winner = winnerColor
  gameMeta.winReason = reason
  playChessSound('end')

  const isPlayerWinner = winnerColor === playerColor.value
  const isDraw = winnerColor === 'draw'

  if (currentUser.value && gameMeta.rated) {
    const delta = isDraw ? 0 : isPlayerWinner ? 9 : -8
    await updateUserProfile({
      elo: Math.max(400, (currentUser.value.elo ?? 1200) + delta),
      wins: (currentUser.value.wins ?? 0) + (isPlayerWinner ? 1 : 0),
      losses: (currentUser.value.losses ?? 0) + (!isPlayerWinner && !isDraw ? 1 : 0),
      draws: (currentUser.value.draws ?? 0) + (isDraw ? 1 : 0)
    })
  }

  if (activeGameId.value) {
    await updateDoc(doc(db, 'chess_online_games', activeGameId.value), {
      status: 'finished',
      winner: winnerColor,
      winReason: reason
    })
  }
}

const executeMove = async (from, to) => {
  if (gameMeta.status !== 'active') return false
  if (chess.turn() !== playerColor.value) return false

  const move = chess.move({ from, to, promotion: 'q' })
  if (!move) return false

  boardFen.value = chess.fen()
  moveHistory.value = chess.history()
  lastMove.value = { from: move.from, to: move.to }
  selectedSquare.value = null
  legalTargets.value = []

  if (move.color === 'w') whiteTimeMs.value += gameMeta.increment * 1000
  else blackTimeMs.value += gameMeta.increment * 1000

  if (chess.inCheck()) playChessSound('check')
  else if (move.flags.includes('k') || move.flags.includes('q')) playChessSound('castle')
  else if (move.captured) playChessSound('capture')
  else playChessSound('move')

  if (activeGameId.value) {
    await updateDoc(doc(db, 'chess_online_games', activeGameId.value), {
      fen: boardFen.value,
      history: moveHistory.value,
      lastMove: lastMove.value,
      whiteTimeMs: whiteTimeMs.value,
      blackTimeMs: blackTimeMs.value,
      drawOfferBy: ''
    })
  }

  if (chess.isCheckmate()) {
    await concludeMatch(move.color, 'Мат')
    return true
  }
  if (chess.isDraw()) {
    await concludeMatch('draw', 'Нічия')
    return true
  }
  return true
}

const handleSquareClick = async (sq) => {
  if (gameMeta.status !== 'active' || chess.turn() !== playerColor.value) return

  if (selectedSquare.value && legalTargets.value.includes(sq)) {
    await executeMove(selectedSquare.value, sq)
    return
  }

  const piece = chess.get(sq)
  if (piece && piece.color === playerColor.value) {
    selectedSquare.value = sq
    legalTargets.value = chess.moves({ square: sq, verbose: true }).map((m) => m.to)
  } else {
    selectedSquare.value = null
    legalTargets.value = []
  }
}

const draggedFrom = ref(null)
const handleDragStart = (sq) => {
  const piece = chess.get(sq)
  if (piece && piece.color === playerColor.value && gameMeta.status === 'active') {
    draggedFrom.value = sq
    selectedSquare.value = sq
    legalTargets.value = chess.moves({ square: sq, verbose: true }).map((m) => m.to)
  }
}

const handleDrop = async (targetSq) => {
  if (!draggedFrom.value) return
  const from = draggedFrom.value
  draggedFrom.value = null
  await executeMove(from, targetSq)
}

const offerDraw = async () => {
  if (gameMeta.status !== 'active' || !activeGameId.value) return
  if (gameMeta.drawOfferBy && gameMeta.drawOfferBy !== myPlayerNick.value) {
    await concludeMatch('draw', 'За згодою сторін')
    return
  }
  const updatedChat = [
    ...gameMeta.chat,
    { id: Date.now(), system: true, text: `${myPlayerNick.value} пропонує нічию` }
  ]
  await updateDoc(doc(db, 'chess_online_games', activeGameId.value), {
    drawOfferBy: myPlayerNick.value,
    chat: updatedChat
  })
}

const resignOnlineGame = async () => {
  if (gameMeta.status !== 'active') return
  const oppColor = playerColor.value === 'w' ? 'b' : 'w'
  await concludeMatch(oppColor, 'Через здавання')
}

// Чат під час партії
const chatInput = ref('')
const sendGameChat = async () => {
  const txt = chatInput.value.trim()
  if (!txt) return
  const msg = {
    id: Date.now(),
    sender: myPlayerNick.value,
    text: txt
  }
  const updatedChat = [...gameMeta.chat, msg]
  gameMeta.chat = updatedChat
  chatInput.value = ''

  if (activeGameId.value) {
    await updateDoc(doc(db, 'chess_online_games', activeGameId.value), {
      chat: updatedChat
    })
  }
}

const filteredFriendsList = computed(() => {
  const q = friendSearchInput.value.trim().toLowerCase()
  return allUsersList.value
    .filter((u) => u.nickname?.toLowerCase() !== myPlayerNick.value.toLowerCase())
    .filter((u) => !q || u.nickname?.toLowerCase().includes(q))
})
</script>

<template>
  <section class="online-chess-page">
    <!-- ==================== РЕЖИМ 1: ЛОБІ ТА СТВОРЕННЯ ВИКЛИКУ (ЛИШЕ РЕАЛЬНІ ЛЮДИ) ==================== -->
    <div v-if="viewMode === 'lobby'" class="lobby-container">
      <div class="lobby-main-card">
        <div class="lobby-tabs-header">
          <button
            type="button"
            class="l-tab"
            :class="{ active: lobbyTab === 'quick' }"
            @click="lobbyTab = 'quick'"
          >
            Швидкий старт
          </button>
          <button
            type="button"
            class="l-tab"
            :class="{ active: lobbyTab === 'lobby' }"
            @click="lobbyTab = 'lobby'"
          >
            Лобі ({{ liveSeeks.length }})
          </button>
          <button
            type="button"
            class="l-tab"
            :class="{ active: lobbyTab === 'playing' }"
            @click="lobbyTab = 'playing'"
          >
            Грати ({{ activeOnlineGames.length }})
          </button>
        </div>

        <div v-if="lobbyToastMsg" class="lobby-banner-notice">
          {{ lobbyToastMsg }}
        </div>

        <!-- Вкладка 1: Сітка швидкого старту 3x4 -->
        <div v-if="lobbyTab === 'quick'" class="quick-pools-grid">
          <button
            v-for="pool in quickPools"
            :key="`${pool.minutes}+${pool.increment}`"
            type="button"
            class="pool-tile"
            @click="handleQuickStartPool(pool)"
          >
            <span class="pool-time">{{ pool.minutes }}+{{ pool.increment }}</span>
            <span class="pool-type">{{ pool.label }}</span>
          </button>

          <button
            type="button"
            class="pool-tile custom-tile"
            @click="openCreateSeekModal"
          >
            <span class="pool-time">Створити</span>
            <span class="pool-type">гру</span>
          </button>
        </div>

        <!-- Вкладка 2: Жива таблиця викликів «Лобі» (лише реальні гравці) -->
        <div v-else-if="lobbyTab === 'lobby'" class="lobby-table-wrap">
          <div v-if="liveSeeks.length === 0" class="lobby-empty-tab">
            <p>Наразі немає відкритих викликів від гравців. Створіть власний запит на гру!</p>
            <button type="button" class="btn-green-action" @click="openCreateSeekModal">
              + Створити запит на гру
            </button>
          </div>

          <table v-else class="seeks-table">
            <thead>
              <tr>
                <th></th>
                <th>Гравець</th>
                <th>Рейтинг</th>
                <th>Час</th>
                <th>Режим</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="seek in liveSeeks"
                :key="seek.id"
                class="seek-row"
                :class="{ 'my-seek-row': seek.creatorNick.toLowerCase() === myPlayerNick.toLowerCase() }"
                @click="handleAcceptSeek(seek)"
              >
                <td class="col-color">
                  <span class="color-dot" :class="`c-${seek.color || 'random'}`"></span>
                </td>
                <td class="col-player">
                  <strong>{{ seek.creatorNick }}</strong>
                  <span
                    v-if="seek.creatorNick.toLowerCase() === myPlayerNick.toLowerCase()"
                    class="my-tag"
                  >
                    (Ваш запит — натисніть, щоб скасувати)
                  </span>
                </td>
                <td class="col-elo">{{ seek.creatorElo }}</td>
                <td class="col-time">{{ seek.minutes }}+{{ seek.increment }}</td>
                <td class="col-mode">
                  <span>{{ getTimeCategoryIcon(seek.minutes) }}</span>
                  <span>{{ seek.rated ? 'Рейтингова' : 'Дружня' }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Вкладка 3: Активні партії реальних гравців -->
        <div v-else class="lobby-table-wrap">
          <div v-if="activeOnlineGames.length === 0" class="lobby-empty-tab">
            <p>Зараз немає активних онлайн-партій.</p>
            <button type="button" class="btn-green-action" @click="openCreateSeekModal">
              + Створити запит на гру
            </button>
          </div>

          <table v-else class="seeks-table">
            <thead>
              <tr>
                <th>Білі</th>
                <th>Чорні</th>
                <th>Контроль</th>
                <th>Дія</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="g in activeOnlineGames"
                :key="g.id"
                class="seek-row"
                @click="joinOnlineGame(g.id)"
              >
                <td><strong>{{ g.white?.nick }}</strong> ({{ g.white?.elo }})</td>
                <td><strong>{{ g.black?.nick }}</strong> ({{ g.black?.elo }})</td>
                <td>{{ g.minutes }}+{{ g.increment }}</td>
                <td>
                  <span class="watch-badge">
                    {{
                      g.white?.nick?.toLowerCase() === myPlayerNick.toLowerCase() ||
                      g.black?.nick?.toLowerCase() === myPlayerNick.toLowerCase()
                        ? 'Повернутись у гру'
                        : 'Дивитись'
                    }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Права колонка кнопок -->
      <aside class="lobby-right-actions">
        <button type="button" class="side-action-card primary" @click="openCreateSeekModal">
          <span class="sa-icon">⚔️</span>
          <span>Створити запит на гру</span>
        </button>

        <button type="button" class="side-action-card" @click="isFriendChallengeOpen = true">
          <span class="sa-icon">🤝</span>
          <span>Кинути виклик другові</span>
        </button>

        <button type="button" class="side-action-card" @click="$emit('open-bots')">
          <span class="sa-icon">🤖</span>
          <span>Зіграти проти комп'ютера</span>
        </button>

        <div class="lobby-live-stats">
          <div><strong>{{ liveSeeks.length }}</strong> відкритих запитів</div>
          <div><strong>{{ activeOnlineGames.length }}</strong> активних партій</div>
        </div>
      </aside>
    </div>

    <!-- ==================== РЕЖИМ 2: ОНЛАЙН-ПАРТІЯ (CHESS.COM) ==================== -->
    <div v-else class="online-game-layout">
      <!-- Ліва частина: Шахівниця + профілі + таймери -->
      <div class="board-area">
        <!-- Верхній гравець (Суперник) -->
        <div class="player-bar">
          <div
            class="player-identity-trigger"
            @mouseenter="showOpponentCard = true"
            @click="showOpponentCard = !showOpponentCard"
          >
            <div class="p-avatar">
              <img v-if="topPlayer.avatar" :src="topPlayer.avatar" alt="Avatar" />
              <span v-else>{{ (topPlayer.nick || '?').charAt(0).toUpperCase() }}</span>
            </div>
            <div>
              <div class="p-name-line">
                <span class="p-nick">{{ topPlayer.nick }}</span>
                <span class="p-elo">({{ topPlayer.elo }})</span>
                <span class="p-flag">{{ topPlayer.flag }}</span>
                <span
                  v-if="gameMeta.status === 'finished' && gameMeta.winner === topPlayer.color"
                  class="winner-pill"
                >
                  Переможець
                </span>
              </div>
              <div class="captured-pieces-line">
                <span
                  v-for="(p, idx) in (topPlayer.color === 'w' ? capturedStats.lostByB : capturedStats.lostByW)"
                  :key="idx"
                >
                  {{ MINI_GLYPHS[topPlayer.color === 'w' ? 'b' : 'w'][p] }}
                </span>
                <span
                  v-if="(topPlayer.color === 'w' ? capturedStats.wDiff : capturedStats.bDiff) > 0"
                  class="mat-diff"
                >
                  +{{ topPlayer.color === 'w' ? capturedStats.wDiff : capturedStats.bDiff }}
                </span>
              </div>
            </div>

            <!-- ПОПОВЕР ПРОФІЛЮ СУПЕРНИКА -->
            <div
              v-if="showOpponentCard"
              class="opponent-profile-popover"
              @mouseleave="showOpponentCard = false"
              @click.stop
            >
              <div class="opp-pop-top">
                <div class="opp-pop-ava">
                  <img v-if="topPlayer.avatar" :src="topPlayer.avatar" alt="Avatar" />
                  <span v-else>{{ (topPlayer.nick || '?').charAt(0).toUpperCase() }}</span>
                </div>
                <div class="opp-pop-info">
                  <div class="opp-pop-nick" @click="$emit('open-profile', topPlayer.nick)">
                    {{ topPlayer.nick }} <span>{{ topPlayer.flag }}</span>
                  </div>
                  <div class="opp-pop-status">Онлайн • Elo {{ topPlayer.elo }}</div>
                </div>
              </div>

              <div class="opp-pop-buttons">
                <button
                  type="button"
                  class="opp-btn-dark"
                  @click="
                    opponentFriendAdded = !opponentFriendAdded;
                    triggerOpponentToast(opponentFriendAdded ? 'Запит у друзі надіслано!' : 'Видалено з друзів')
                  "
                >
                  <Icon :icon="opponentFriendAdded ? 'mdi:account-check' : 'mdi:account-plus'" />
                  {{ opponentFriendAdded ? 'У друзях' : 'Додати у друзі' }}
                </button>
                <button
                  type="button"
                  class="opp-btn-green"
                  @click="
                    showOpponentCard = false;
                    viewMode = 'lobby';
                    openCreateSeekModal()
                  "
                >
                  ⚔️ Виклик
                </button>
              </div>

              <div class="opp-pop-menu">
                <button
                  type="button"
                  @click="
                    showOpponentCard = false;
                    rightTab = 'chat'
                  "
                >
                  <Icon icon="mdi:message-text-outline" /> Повідомлення
                </button>
                <button
                  type="button"
                  @click="
                    opponentBlocked = !opponentBlocked;
                    showOpponentCard = false;
                    triggerOpponentToast(opponentBlocked ? 'Користувача заблоковано' : 'Розблоковано')
                  "
                >
                  <Icon icon="mdi:cancel" /> {{ opponentBlocked ? 'Розблокувати' : 'Заблокувати' }}
                </button>
                <button
                  type="button"
                  @click="
                    showOpponentCard = false;
                    triggerOpponentToast('Скаргу надіслано модераторам Chess.ua')
                  "
                >
                  <Icon icon="mdi:alert-circle-outline" /> Поскаржитись
                </button>
              </div>
            </div>
          </div>

          <div
            class="chess-clock-box"
            :class="{
              active: gameMeta.status === 'active' && chess.turn() === topPlayer.color,
              low: topPlayer.timeMs < 15000
            }"
          >
            {{ formatClock(topPlayer.timeMs) }}
          </div>
        </div>

        <div v-if="opponentActionToast" class="opp-toast">
          {{ opponentActionToast }}
        </div>

        <div
          v-if="gameMeta.drawOfferBy && gameMeta.drawOfferBy !== myPlayerNick && gameMeta.status === 'active'"
          class="draw-offer-banner"
        >
          <span>Суперник <strong>{{ gameMeta.drawOfferBy }}</strong> пропонує нічию</span>
          <button type="button" class="btn-accept-draw" @click="offerDraw">Прийняти ½</button>
        </div>

        <!-- ШАХІВНИЦЯ 8x8 З ФІГУРАМИ NEO -->
        <div class="board-shell">
          <div class="board-grid-8x8">
            <div
              v-for="cell in boardSquares"
              :key="cell.sq"
              class="sq-cell"
              :style="{
                backgroundColor: cell.isLight ? activeBoardTheme.light : activeBoardTheme.dark
              }"
              :class="{
                'is-selected': selectedSquare === cell.sq,
                'is-last-move':
                  settings.highlightLastMove &&
                  lastMove &&
                  (lastMove.from === cell.sq || lastMove.to === cell.sq)
              }"
              @click="handleSquareClick(cell.sq)"
              @dragover.prevent
              @drop.prevent="handleDrop(cell.sq)"
            >
              <span
                v-if="settings.showCoordinates === 'inside' && cell.fIdx === 0"
                class="coord-r"
                :style="{ color: cell.isLight ? activeBoardTheme.dark : activeBoardTheme.light }"
              >
                {{ cell.rank }}
              </span>
              <span
                v-if="settings.showCoordinates === 'inside' && cell.rIdx === 7"
                class="coord-f"
                :style="{ color: cell.isLight ? activeBoardTheme.dark : activeBoardTheme.light }"
              >
                {{ cell.file }}
              </span>

              <span
                v-if="settings.showLegalMoves && legalTargets.includes(cell.sq)"
                class="legal-marker"
                :class="{ 'is-cap': Boolean(cell.piece) }"
              ></span>

              <!-- Векторні фігури Neo -->
              <div
                v-if="cell.piece"
                class="svg-piece-box"
                :draggable="cell.piece.color === playerColor && gameMeta.status === 'active'"
                @dragstart="handleDragStart(cell.sq)"
              >
                <svg viewBox="0 0 45 45" class="neo-svg">
                  <g
                    v-if="cell.piece.type === 'p'"
                    :fill="getPieceColors(cell.piece.color).fill"
                    :stroke="getPieceColors(cell.piece.color).stroke"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M 22.5,9 C 19.5,9 17,11.5 17,14.5 C 17,16.5 18.1,18.3 19.8,19.2 C 17.6,20.5 16.2,22.9 16.2,25.6 C 16.2,27.5 17,29.2 18.3,30.4 C 14.5,31.9 12,35.4 12,39.5 L 33,39.5 C 33,35.4 30.5,31.9 26.7,30.4 C 28,29.2 28.8,27.5 28.8,25.6 C 28.8,22.9 27.4,20.5 25.2,19.2 C 26.9,18.3 28,16.5 28,14.5 C 28,11.5 25.5,9 22.5,9 z" />
                    <path :fill="getPieceColors(cell.piece.color).shade" stroke="none" d="M 23.5,9.2 C 25.8,9.8 27.4,12 27.4,14.5 C 27.4,16.4 26.3,18.1 24.7,19 C 26.8,20.4 28.1,22.8 28.1,25.5 C 28.1,27.4 27.3,29 26.1,30.2 C 29.7,31.7 32.1,35 32.3,38.8 L 26,38.8 C 25.8,34.5 24.5,24 23.5,9.2 z" />
                    <path fill="none" d="M 22.5,9 C 19.5,9 17,11.5 17,14.5 C 17,16.5 18.1,18.3 19.8,19.2 C 17.6,20.5 16.2,22.9 16.2,25.6 C 16.2,27.5 17,29.2 18.3,30.4 C 14.5,31.9 12,35.4 12,39.5 L 33,39.5 C 33,35.4 30.5,31.9 26.7,30.4 C 28,29.2 28.8,27.5 28.8,25.6 C 28.8,22.9 27.4,20.5 25.2,19.2 C 26.9,18.3 28,16.5 28,14.5 C 28,11.5 25.5,9 22.5,9 z" />
                  </g>

                  <g
                    v-else-if="cell.piece.type === 'r'"
                    :fill="getPieceColors(cell.piece.color).fill"
                    :stroke="getPieceColors(cell.piece.color).stroke"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M 9,39 L 36,39 L 36,36 L 9,36 L 9,39 z M 12,36 L 12,32 L 33,32 L 33,36 L 12,36 z M 11,14 L 11,9 L 15,9 L 15,11 L 20,11 L 20,9 L 25,9 L 25,11 L 30,11 L 30,9 L 34,9 L 34,14 L 31,17 L 31,29.5 L 32.5,32 L 12.5,32 L 14,29.5 L 14,17 z" />
                    <path :fill="getPieceColors(cell.piece.color).shade" stroke="none" d="M 26,17.5 L 30.2,17.5 L 30.2,29 L 26,29 z" />
                    <path fill="none" d="M 11,14 L 34,14 M 14,17 L 31,17 M 14,29.5 L 31,29.5" />
                  </g>

                  <g
                    v-else-if="cell.piece.type === 'n'"
                    :fill="getPieceColors(cell.piece.color).fill"
                    :stroke="getPieceColors(cell.piece.color).stroke"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M 22,10 C 32.5,11 38.5,18 38,39 L 15,39 C 15,30 25,32.5 23,18" />
                    <path d="M 24,18 C 24.38,20.91 18.45,25.37 16,27 C 13,29 13.18,31.34 11,31 C 9.958,30.06 12.41,27.96 11,28 C 10,28 11.19,29.23 10,30 C 9,30 5.997,31 6,26 C 6,24 12,14 12,14 C 12,14 13.89,12.1 14,10.5 C 13.27,9.506 13.5,8.5 13.5,7.5 C 14.5,6.5 16.5,10 16.5,10 L 18.5,10 C 18.5,10 19.28,8.008 21,7 C 22,7 22,10 22,10" />
                    <path :fill="getPieceColors(cell.piece.color).shade" stroke="none" d="M 27,12 C 33.5,15.5 37,22.5 37.2,38.2 L 31.5,38.2 C 31.5,24 28.5,16.5 24,12.5 z" />
                    <circle cx="15" cy="14.5" r="1.1" :fill="getPieceColors(cell.piece.color).accent" stroke="none" />
                  </g>

                  <g
                    v-else-if="cell.piece.type === 'b'"
                    :fill="getPieceColors(cell.piece.color).fill"
                    :stroke="getPieceColors(cell.piece.color).stroke"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M 9,36 C 12.39,35.03 19.11,36.43 22.5,34 C 25.89,36.43 32.61,35.03 36,36 C 36,36 37.65,36.54 39,38 C 38.32,38.97 37.35,38.99 36,38.5 C 32.61,37.53 25.89,38.96 22.5,37.5 C 19.11,38.96 12.39,37.53 9,38.5 C 7.646,38.99 6.677,38.97 6,38 C 7.354,36.06 9,36 9,36 z" />
                    <path d="M 15,32 C 17.5,34.5 27.5,34.5 30,32 C 30.5,30.5 30,30 30,30 C 30,27.5 27.5,26 27.5,26 C 33,24.5 33.5,14.5 22.5,10.5 C 11.5,14.5 12,24.5 17.5,26 C 17.5,26 15,27.5 15,30 C 15,30 14.5,30.5 15,32 z" />
                    <circle cx="22.5" cy="8" r="2.5" />
                    <path :fill="getPieceColors(cell.piece.color).shade" stroke="none" d="M 23.5,11.5 C 31,15 31.5,23.5 26.8,25.5 C 26.8,25.5 29.2,27 29.2,29.5 L 24.5,29.5 C 24.5,22 24.2,16 23.5,11.5 z" />
                    <path fill="none" :stroke="getPieceColors(cell.piece.color).accent" d="M 17.5,26 L 27.5,26 M 15,30 L 30,30 M 22.5,15.5 L 22.5,20.5 M 20,18 L 25,18" />
                  </g>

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
                    <path d="M 9,26 C 17.5,24.5 30,24.5 36,26 L 38.5,13.5 L 31,25 L 30.7,10.9 L 25.5,24.5 L 22.5,10 L 19.5,24.5 L 14.3,10.9 L 14,25 L 6.5,13.5 L 9,26 z" />
                    <path d="M 9,26 C 9,28 10.5,28 11.5,30 C 12.5,31.5 12.5,31 12,33.5 C 10.5,34.5 10.5,36 10.5,36 C 9,37.5 11,38.5 11,38.5 C 17.5,39.5 27.5,39.5 34,38.5 C 34,38.5 35.5,37.5 34,36 C 34,36 34.5,34.5 33,33.5 C 32.5,31 32.5,31.5 33.5,30 C 34.5,28 36,28 36,26 C 27.5,24.5 17.5,24.5 9,26 z" />
                    <path fill="none" :stroke="getPieceColors(cell.piece.color).accent" d="M 11.5,30 C 15,29 30,29 33.5,30 M 12,33.5 C 18,32.5 27,32.5 33,33.5" />
                  </g>

                  <g
                    v-else-if="cell.piece.type === 'k'"
                    :fill="getPieceColors(cell.piece.color).fill"
                    :stroke="getPieceColors(cell.piece.color).stroke"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M 22.5,11.63 L 22.5,6 M 20,8 L 25,8" fill="none" />
                    <path d="M 22.5,25 C 22.5,25 27,17.5 25.5,14.5 C 25.5,14.5 24.5,12 22.5,12 C 20.5,12 19.5,14.5 19.5,14.5 C 18,17.5 22.5,25 22.5,25" />
                    <path d="M 11.5,37 C 17,40.5 27,40.5 32.5,37 L 32.5,30 C 32.5,30 41.5,25.5 38.5,19.5 C 34.5,13 25,16 22.5,23.5 L 22.5,27 L 22.5,23.5 C 19,16 9.5,13 6.5,19.5 C 3.5,25.5 11.5,29.5 11.5,29.5 L 11.5,37 z" />
                    <path fill="none" :stroke="getPieceColors(cell.piece.color).accent" d="M 11.5,30 C 17,27 27,27 32.5,30 M 11.5,33.5 C 17,30.5 27,30.5 32.5,33.5 M 11.5,37 C 17,34 27,34 32.5,37" />
                  </g>
                </svg>
              </div>
            </div>
          </div>

          <!-- Стартовий VS-банер -->
          <div v-if="showVsBanner" class="vs-splash-overlay">
            <div class="vs-card top-c">
              <div class="vs-ava">{{ (topPlayer.nick || '?').charAt(0).toUpperCase() }}</div>
              <div>
                <strong>{{ topPlayer.nick }}</strong>
                <div class="vs-sub">{{ topPlayer.flag }} Elo {{ topPlayer.elo }}</div>
              </div>
            </div>
            <div class="vs-badge">VS</div>
            <div class="vs-card bot-c">
              <div class="vs-ava green">{{ (bottomPlayer.nick || '?').charAt(0).toUpperCase() }}</div>
              <div>
                <strong>{{ bottomPlayer.nick }}</strong>
                <div class="vs-sub">{{ bottomPlayer.flag }} Elo {{ bottomPlayer.elo }}</div>
              </div>
            </div>
          </div>

          <!-- Оверлей кінця партії -->
          <div v-if="gameMeta.status === 'finished'" class="result-modal-overlay">
            <div class="result-card-chesscom">
              <div class="rc-header">
                <h3>
                  {{
                    gameMeta.winner === 'draw'
                      ? 'Нічия!'
                      : gameMeta.winner === 'w'
                        ? 'Білі перемогли'
                        : 'Чорні перемогли'
                  }}
                </h3>
                <p>{{ gameMeta.winReason }}</p>
              </div>

              <div class="rc-body">
                <div class="rc-rating-row">
                  <span>Рейтинг</span>
                  <strong>
                    {{ myPlayerElo }}
                    <small :class="gameMeta.winner === playerColor ? 'plus' : 'minus'">
                      {{ gameMeta.winner === 'draw' ? '0' : gameMeta.winner === playerColor ? '+9' : '-8' }}
                    </small>
                  </strong>
                </div>

                <div class="rc-buttons">
                  <button
                    type="button"
                    class="btn-new-pool"
                    @click="
                      viewMode = 'lobby';
                      lobbyTab = 'lobby'
                    "
                  >
                    У Лобі
                  </button>

                  <button
                    type="button"
                    class="btn-rematch"
                    @click="
                      viewMode = 'lobby';
                      openCreateSeekModal()
                    "
                  >
                    Новий запит
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Нижній гравець (Завжди ВИ) -->
        <div class="player-bar">
          <div class="player-identity-trigger">
            <div class="p-avatar user">
              <img v-if="bottomPlayer.avatar" :src="bottomPlayer.avatar" alt="Avatar" />
              <span v-else>{{ (bottomPlayer.nick || '?').charAt(0).toUpperCase() }}</span>
            </div>
            <div>
              <div class="p-name-line">
                <span class="p-nick">{{ bottomPlayer.nick }}</span>
                <span class="p-elo">({{ bottomPlayer.elo }})</span>
                <span class="p-flag">{{ bottomPlayer.flag }}</span>
                <span
                  v-if="gameMeta.status === 'finished' && gameMeta.winner !== 'draw' && gameMeta.winner !== bottomPlayer.color"
                  class="resigned-pill"
                >
                  Здався
                </span>
              </div>
              <div class="captured-pieces-line">
                <span
                  v-for="(p, idx) in (bottomPlayer.color === 'w' ? capturedStats.lostByB : capturedStats.lostByW)"
                  :key="idx"
                >
                  {{ MINI_GLYPHS[bottomPlayer.color === 'w' ? 'b' : 'w'][p] }}
                </span>
                <span
                  v-if="(bottomPlayer.color === 'w' ? capturedStats.wDiff : capturedStats.bDiff) > 0"
                  class="mat-diff"
                >
                  +{{ bottomPlayer.color === 'w' ? capturedStats.wDiff : capturedStats.bDiff }}
                </span>
              </div>
            </div>
          </div>

          <div
            class="chess-clock-box"
            :class="{
              active: gameMeta.status === 'active' && chess.turn() === bottomPlayer.color,
              low: bottomPlayer.timeMs < 15000
            }"
          >
            {{ formatClock(bottomPlayer.timeMs) }}
          </div>
        </div>
      </div>

      <!-- Права панель (Граємо / Чат / Інформація) -->
      <aside class="right-match-sidebar">
        <div class="match-tabs-top">
          <button
            type="button"
            class="m-tab"
            :class="{ active: rightTab === 'game' }"
            @click="rightTab = 'game'"
          >
            <Icon icon="mdi:chess-pawn" />
            <span>Граємо</span>
          </button>
          <button
            type="button"
            class="m-tab"
            :class="{ active: rightTab === 'chat' }"
            @click="rightTab = 'chat'"
          >
            <Icon icon="mdi:chat-outline" />
            <span>Чат</span>
          </button>
          <button
            type="button"
            class="m-tab"
            :class="{ active: rightTab === 'info' }"
            @click="rightTab = 'info'"
          >
            <Icon icon="mdi:information-outline" />
            <span>Інформація</span>
          </button>
        </div>

        <div v-if="rightTab === 'game'" class="match-tab-content">
          <div class="opening-header-bar">
            <span>{{ openingTitle }}</span>
          </div>

          <div class="moves-scroll-list">
            <div v-if="movePairs.length === 0" class="empty-moves-hint">
              Початкова позиція. Зробіть хід!
            </div>
            <div v-for="pair in movePairs" :key="pair.num" class="move-line">
              <span class="m-num">{{ pair.num }}.</span>
              <span class="m-san">{{ pair.white }}</span>
              <span class="m-san">{{ pair.black }}</span>
            </div>
          </div>
        </div>

        <div v-else-if="rightTab === 'chat'" class="match-tab-content chat-mode">
          <div class="chat-messages-box">
            <div v-for="msg in gameMeta.chat" :key="msg.id" class="chat-item">
              <span v-if="msg.system" class="sys-msg">{{ msg.text }}</span>
              <template v-else>
                <strong>{{ msg.sender }}:</strong> <span>{{ msg.text }}</span>
              </template>
            </div>
          </div>

          <form @submit.prevent="sendGameChat" class="chat-input-form">
            <input v-model="chatInput" type="text" placeholder="Надіслати повідомлення..." />
            <button type="submit">➤</button>
          </form>
        </div>

        <div v-else class="match-tab-content info-mode">
          <div class="info-block">
            <div class="info-title">
              {{ getTimeCategoryIcon(gameMeta.minutes) }} {{ getTimeCategoryName(gameMeta.minutes) }} ({{ gameMeta.minutes }} + {{ gameMeta.increment }})
            </div>
            <div class="info-sub">Тип гри: {{ gameMeta.rated ? 'Рейтингова' : 'Дружня' }}</div>
            <div class="info-sub">Ваш колір: {{ playerColor === 'w' ? 'Білі' : 'Чорні' }}</div>
          </div>
        </div>

        <div class="match-sidebar-footer">
          <div class="match-mini-summary">
            <strong>{{ gameMeta.white.nick }}</strong> ({{ gameMeta.white.elo }}) проти
            <strong>{{ gameMeta.black.nick }}</strong> ({{ gameMeta.black.elo }}) ({{ gameMeta.minutes }} + {{ gameMeta.increment }})
          </div>

          <div class="match-controls-grid">
            <button
              type="button"
              class="ctrl-btn"
              title="Перевернути дошку"
              @click="manualFlipOffset = !manualFlipOffset"
            >
              <Icon icon="mdi:swap-vertical" />
            </button>

            <button
              type="button"
              class="ctrl-btn"
              :disabled="gameMeta.status !== 'active'"
              @click="offerDraw"
            >
              ½ Нічия
            </button>

            <button
              type="button"
              class="ctrl-btn danger"
              :disabled="gameMeta.status !== 'active'"
              @click="resignOnlineGame"
            >
              🏳️ Здатися
            </button>

            <button
              type="button"
              class="ctrl-btn"
              title="Повернутися до лобі"
              @click="viewMode = 'lobby'"
            >
              Лобі
            </button>
          </div>
        </div>
      </aside>
    </div>

    <!-- ==================== МОДАЛКА «СТВОРИТИ ЗАПИТ НА ГРУ» ==================== -->
    <div v-if="isCreateModalOpen" class="modal-backdrop" @click.self="isCreateModalOpen = false">
      <div class="lichess-seek-modal">
        <div class="lsm-head">
          <h3>Створити запит на гру</h3>
          <button type="button" class="lsm-close" @click="isCreateModalOpen = false">✕</button>
        </div>

        <div class="lsm-body">
          <div class="lsm-row">
            <label>Варіант</label>
            <select v-model="seekForm.variant">
              <option>Стандартні шахи</option>
              <option>Chess960</option>
              <option>Цар гори</option>
              <option>Три шахи</option>
            </select>
          </div>

          <div class="lsm-row">
            <label>Контроль часу</label>
            <select v-model="seekForm.timeControl">
              <option value="realtime">У реальному часі</option>
              <option value="correspondence">Поденний</option>
              <option value="unlimited">Необмежено</option>
            </select>
          </div>

          <div v-if="seekForm.timeControl === 'realtime'" class="lsm-sliders">
            <div class="slider-group">
              <div class="slider-label">
                Хвилин на команду: <strong>{{ seekForm.minutes }}</strong>
              </div>
              <input v-model.number="seekForm.minutes" type="range" min="1" max="60" />
            </div>

            <div class="slider-group">
              <div class="slider-label">
                Приріст на хід у секундах: <strong>{{ seekForm.increment }}</strong>
              </div>
              <input v-model.number="seekForm.increment" type="range" min="0" max="30" />
            </div>
          </div>

          <div class="lsm-center-label">Режим гри</div>
          <div class="mode-toggle-group">
            <button
              type="button"
              :class="{ active: !seekForm.rated }"
              @click="seekForm.rated = false"
            >
              Дружня
            </button>
            <button
              type="button"
              :class="{ active: seekForm.rated }"
              @click="seekForm.rated = true"
            >
              Рейтингова
            </button>
          </div>

          <div class="lsm-rating-info">
            Ваш рейтинг: <strong>{{ myPlayerElo }}</strong> ({{ getTimeCategoryName(seekForm.minutes) }})
          </div>

          <div class="lsm-center-label">Фільтр рейтингу</div>
          <div class="rating-range-row">
            <span>{{ seekForm.ratingMinOffset }}</span>
            <input v-model.number="seekForm.ratingMinOffset" type="range" min="-500" max="0" step="50" />
            <input v-model.number="seekForm.ratingMaxOffset" type="range" min="0" max="500" step="50" />
            <span>+{{ seekForm.ratingMaxOffset }}</span>
          </div>

          <div class="color-kings-row">
            <button
              type="button"
              class="king-pick-btn"
              title="Грати чорними"
              @click="createSeekWithColor('b')"
            >
              ♚
            </button>

            <button
              type="button"
              class="king-pick-btn random"
              title="Випадковий колір"
              @click="createSeekWithColor('random')"
            >
              🌓
            </button>

            <button
              type="button"
              class="king-pick-btn"
              title="Грати білими"
              @click="createSeekWithColor('w')"
            >
              ♔
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== МОДАЛКА «КИНУТИ ВИКЛИК ДРУГОВІ» ==================== -->
    <div v-if="isFriendChallengeOpen" class="modal-backdrop" @click.self="isFriendChallengeOpen = false">
      <div class="lichess-seek-modal">
        <div class="lsm-head">
          <h3>Кинути виклик другові</h3>
          <button type="button" class="lsm-close" @click="isFriendChallengeOpen = false">✕</button>
        </div>

        <div class="lsm-body">
          <input
            v-model="friendSearchInput"
            type="text"
            class="friend-search-input"
            placeholder="Введіть нікнейм гравця..."
          />

          <div class="friends-challenge-list">
            <div
              v-for="fr in filteredFriendsList.slice(0, 8)"
              :key="fr.id"
              class="friend-ch-row"
            >
              <div>
                <strong>{{ fr.nickname }}</strong>
                <span class="fr-elo"> ({{ fr.elo || 1200 }})</span>
              </div>
              <button
                type="button"
                class="btn-green-sm"
                @click="sendDirectChallengeToFriend(fr)"
              >
                ⚔️ Виклик
              </button>
            </div>
            <div v-if="filteredFriendsList.length === 0" class="empty-fr">
              Гравців за запитом не знайдено
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.online-chess-page {
  min-height: 100vh;
  background: #262421;
  color: #ffffff;
  padding: 24px 20px 48px;
}

.lobby-container {
  max-width: 1120px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: 1fr 270px;
  gap: 22px;
  align-items: start;
}

.lobby-main-card {
  background: #211f1c;
  border: 1px solid #312e2b;
  border-radius: 10px;
  overflow: hidden;
  min-height: 520px;
}

.lobby-tabs-header {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  background: #1a1917;
  border-bottom: 1px solid #312e2b;
}

.l-tab {
  background: transparent;
  border: none;
  border-bottom: 3px solid transparent;
  color: #989795;
  padding: 14px;
  font-size: 14.5px;
  font-weight: 700;
  cursor: pointer;
}

.l-tab:hover {
  color: #ffffff;
}

.l-tab.active {
  color: #ffffff;
  border-bottom-color: #81b64c;
  background: #211f1c;
}

.lobby-banner-notice {
  background: rgba(129, 182, 76, 0.2);
  border-bottom: 1px solid #81b64c;
  color: #d9f99d;
  padding: 10px 16px;
  font-size: 13px;
  font-weight: 700;
}

.quick-pools-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  padding: 16px;
}

.pool-tile {
  background: #2b2926;
  border: 1px solid #3c3a37;
  border-radius: 8px;
  height: 106px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  color: #ffffff;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}

.pool-tile:hover {
  background: #35322e;
  border-color: #81b64c;
}

.pool-time {
  font-size: 24px;
  font-weight: 900;
}

.pool-type {
  font-size: 14px;
  color: #bababa;
}

.lobby-table-wrap {
  overflow-x: auto;
}

.seeks-table {
  width: 100%;
  border-collapse: collapse;
}

.seeks-table th {
  text-align: left;
  padding: 11px 14px;
  font-size: 12px;
  color: #989795;
  border-bottom: 1px solid #312e2b;
}

.seek-row {
  border-bottom: 1px solid #2b2926;
  cursor: pointer;
  transition: background 0.14s;
}

.seek-row:hover {
  background: rgba(129, 182, 76, 0.16);
}

.seek-row.my-seek-row {
  background: rgba(245, 158, 11, 0.12);
}

.seek-row td {
  padding: 12px 14px;
  font-size: 14px;
}

.color-dot {
  display: inline-block;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1px solid #6b7280;
}

.color-dot.c-w {
  background: #ffffff;
}

.color-dot.c-b {
  background: #141413;
}

.color-dot.c-random {
  background: linear-gradient(90deg, #ffffff 50%, #141413 50%);
}

.my-tag {
  font-size: 11.5px;
  color: #fbbf24;
  margin-left: 8px;
}

.watch-badge {
  background: #81b64c;
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  padding: 4px 10px;
  border-radius: 5px;
}

.col-mode {
  display: flex;
  align-items: center;
  gap: 6px;
}

.lobby-empty-tab {
  padding: 64px 20px;
  text-align: center;
  color: #989795;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

.btn-green-action {
  background: #81b64c;
  color: #ffffff;
  border: none;
  padding: 11px 20px;
  border-radius: 8px;
  font-weight: 800;
  cursor: pointer;
}

.lobby-right-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.side-action-card {
  background: #2b2926;
  border: 1px solid #3c3a37;
  color: #ffffff;
  padding: 14px 16px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 700;
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  text-align: left;
}

.side-action-card:hover {
  background: #35322e;
  border-color: #81b64c;
}

.side-action-card.primary {
  background: #312e2b;
  border-color: #81b64c;
}

.lobby-live-stats {
  margin-top: 8px;
  padding: 12px 14px;
  background: #211f1c;
  border: 1px solid #312e2b;
  border-radius: 8px;
  font-size: 12.5px;
  color: #989795;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.lobby-live-stats strong {
  color: #ffffff;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.78);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 3300;
  padding: 16px;
}

.lichess-seek-modal {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 10px;
  width: 100%;
  max-width: 440px;
  overflow: hidden;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.75);
}

.lsm-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 18px;
  border-bottom: 1px solid #312e2b;
}

.lsm-head h3 {
  margin: 0;
  font-size: 17px;
  font-weight: 800;
}

.lsm-close {
  background: transparent;
  border: none;
  color: #989795;
  font-size: 18px;
  cursor: pointer;
}

.lsm-body {
  padding: 16px 20px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.lsm-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13.5px;
}

.lsm-row select {
  background: #1a1917;
  border: 1px solid #3c3a37;
  color: #ffffff;
  padding: 7px 12px;
  border-radius: 6px;
  min-width: 195px;
}

.lsm-sliders {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.slider-label {
  text-align: center;
  font-size: 13px;
  margin-bottom: 4px;
}

.slider-group input[type='range'] {
  width: 100%;
  accent-color: #81b64c;
}

.lsm-center-label {
  text-align: center;
  font-size: 13px;
  color: #bababa;
}

.mode-toggle-group {
  display: grid;
  grid-template-columns: 1fr 1fr;
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid #3c3a37;
}

.mode-toggle-group button {
  background: #1a1917;
  border: none;
  color: #bababa;
  padding: 9px;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
}

.mode-toggle-group button.active {
  background: #81b64c;
  color: #ffffff;
}

.lsm-rating-info {
  text-align: center;
  font-size: 12.5px;
  color: #989795;
}

.rating-range-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #bababa;
}

.rating-range-row input {
  flex: 1;
  accent-color: #81b64c;
}

.color-kings-row {
  display: grid;
  grid-template-columns: 1fr 1.2fr 1fr;
  gap: 10px;
  margin-top: 6px;
}

.king-pick-btn {
  background: #312e2b;
  border: 1px solid #45423e;
  border-radius: 8px;
  height: 64px;
  font-size: 34px;
  color: #ffffff;
  cursor: pointer;
  transition: transform 0.12s, background 0.15s;
}

.king-pick-btn:hover {
  background: #3d3935;
  border-color: #81b64c;
  transform: translateY(-2px);
}

.king-pick-btn.random {
  height: 72px;
  margin-top: -4px;
  background: #383531;
}

.friend-search-input {
  background: #1a1917;
  border: 1px solid #3c3a37;
  border-radius: 6px;
  padding: 9px 12px;
  color: #ffffff;
}

.friends-challenge-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 260px;
  overflow-y: auto;
}

.friend-ch-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: #1e1d1a;
  padding: 8px 12px;
  border-radius: 6px;
}

.btn-green-sm {
  background: #81b64c;
  color: #ffffff;
  border: none;
  padding: 6px 12px;
  border-radius: 6px;
  font-weight: 700;
  cursor: pointer;
}

.online-game-layout {
  max-width: 1140px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 620px) 370px;
  justify-content: center;
  gap: 22px;
  align-items: start;
}

.board-area {
  display: flex;
  flex-direction: column;
  gap: 8px;
  position: relative;
}

.player-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.player-identity-trigger {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
}

.p-avatar {
  width: 38px;
  height: 38px;
  border-radius: 6px;
  background: #3b82f6;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 900;
  font-size: 16px;
  overflow: hidden;
  flex-shrink: 0;
}

.p-avatar.user {
  background: #81b64c;
}

.p-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.p-name-line {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
}

.p-nick {
  font-weight: 800;
}

.p-elo {
  color: #989795;
  font-size: 13px;
}

.winner-pill {
  background: #81b64c;
  color: #ffffff;
  font-size: 11px;
  font-weight: 800;
  padding: 2px 7px;
  border-radius: 4px;
}

.resigned-pill {
  background: #3c3a37;
  color: #bababa;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 4px;
}

.captured-pieces-line {
  display: flex;
  align-items: center;
  gap: 2px;
  min-height: 16px;
  font-size: 13.5px;
  color: #bababa;
}

.mat-diff {
  font-size: 11px;
  font-weight: 800;
  color: #989795;
  margin-left: 4px;
}

.opponent-profile-popover {
  position: absolute;
  top: 44px;
  left: 0;
  width: 265px;
  background: #211f1c;
  border: 1px solid #3c3a37;
  border-radius: 8px;
  padding: 12px;
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.75);
  z-index: 60;
}

.opp-pop-top {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.opp-pop-ava {
  width: 44px;
  height: 44px;
  border-radius: 6px;
  background: #3b82f6;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 900;
  font-size: 18px;
  overflow: hidden;
}

.opp-pop-ava img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.opp-pop-nick {
  font-weight: 800;
  font-size: 14px;
  color: #ffffff;
}

.opp-pop-nick:hover {
  color: #81b64c;
  text-decoration: underline;
}

.opp-pop-status {
  font-size: 12px;
  color: #989795;
}

.opp-pop-buttons {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 8px;
}

.opp-btn-dark {
  background: #312e2b;
  border: 1px solid #45423e;
  color: #ffffff;
  padding: 7px 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  cursor: pointer;
}

.opp-btn-green {
  background: #81b64c;
  border: none;
  color: #ffffff;
  padding: 7px 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
}

.opp-pop-menu {
  display: flex;
  flex-direction: column;
  border-top: 1px solid #312e2b;
  padding-top: 6px;
}

.opp-pop-menu button {
  background: transparent;
  border: none;
  color: #bababa;
  padding: 7px 6px;
  font-size: 12.5px;
  text-align: left;
  display: flex;
  align-items: center;
  gap: 8px;
  border-radius: 5px;
  cursor: pointer;
}

.opp-pop-menu button:hover {
  background: #2b2926;
  color: #ffffff;
}

.opp-toast,
.draw-offer-banner {
  background: rgba(129, 182, 76, 0.22);
  border: 1px solid #81b64c;
  color: #d9f99d;
  padding: 6px 12px;
  border-radius: 6px;
  font-size: 12.5px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.btn-accept-draw {
  background: #81b64c;
  color: #ffffff;
  border: none;
  padding: 4px 10px;
  border-radius: 4px;
  font-weight: 800;
  cursor: pointer;
}

.chess-clock-box {
  background: #1a1917;
  color: #989795;
  padding: 7px 14px;
  border-radius: 6px;
  font-family: monospace;
  font-size: 20px;
  font-weight: 900;
  min-width: 96px;
  text-align: right;
}

.chess-clock-box.active {
  background: #ffffff;
  color: #1a1917;
}

.chess-clock-box.active.low {
  background: #dc2626;
  color: #ffffff;
}

.board-shell {
  position: relative;
  width: 100%;
  aspect-ratio: 1;
  border-radius: 6px;
  overflow: hidden;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
}

.board-grid-8x8 {
  width: 100%;
  height: 100%;
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  grid-template-rows: repeat(8, 1fr);
  user-select: none;
}

.sq-cell {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.sq-cell.is-selected::after,
.sq-cell.is-last-move::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(245, 246, 130, 0.65);
  pointer-events: none;
}

.coord-r {
  position: absolute;
  top: 3px;
  left: 4px;
  font-size: 11px;
  font-weight: 800;
  pointer-events: none;
  z-index: 2;
}

.coord-f {
  position: absolute;
  bottom: 2px;
  right: 4px;
  font-size: 11px;
  font-weight: 800;
  pointer-events: none;
  z-index: 2;
}

.legal-marker {
  width: 28%;
  height: 28%;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.22);
  z-index: 3;
  pointer-events: none;
}

.legal-marker.is-cap {
  width: 86%;
  height: 86%;
  background: transparent;
  border: 5px solid rgba(0, 0, 0, 0.22);
}

.svg-piece-box {
  width: 88%;
  height: 88%;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 4;
  cursor: grab;
  transition: transform 0.14s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.svg-piece-box:active {
  cursor: grabbing;
  transform: scale(1.08);
}

.neo-svg {
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.35));
}

.vs-splash-overlay {
  position: absolute;
  inset: 0;
  background: rgba(20, 19, 17, 0.55);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  z-index: 18;
  pointer-events: none;
}

.vs-card {
  background: #211f1c;
  border: 1px solid #3c3a37;
  border-radius: 10px;
  padding: 12px 18px;
  min-width: 240px;
  display: flex;
  align-items: center;
  gap: 12px;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.5);
}

.vs-ava {
  width: 44px;
  height: 44px;
  border-radius: 8px;
  background: #3b82f6;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 900;
  font-size: 18px;
}

.vs-ava.green {
  background: #81b64c;
}

.vs-sub {
  font-size: 12px;
  color: #989795;
}

.vs-badge {
  font-weight: 900;
  font-size: 18px;
  color: #ffffff;
  text-shadow: 0 2px 8px #000;
}

.result-modal-overlay {
  position: absolute;
  inset: 0;
  background: rgba(20, 19, 17, 0.65);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 22;
  padding: 16px;
}

.result-card-chesscom {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 12px;
  width: 100%;
  max-width: 310px;
  overflow: hidden;
  text-align: center;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.7);
}

.rc-header {
  background: #1e1d1a;
  padding: 16px;
  border-bottom: 1px solid #312e2b;
}

.rc-header h3 {
  margin: 0 0 4px;
  font-size: 20px;
  font-weight: 900;
}

.rc-header p {
  margin: 0;
  font-size: 12.5px;
  color: #989795;
}

.rc-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.rc-rating-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 13px;
  color: #989795;
}

.rc-rating-row strong {
  font-size: 22px;
  color: #ffffff;
}

.rc-rating-row small.plus {
  color: #81b64c;
  font-size: 14px;
}

.rc-rating-row small.minus {
  color: #ef4444;
  font-size: 14px;
}

.rc-buttons {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.btn-new-pool {
  background: #81b64c;
  color: #ffffff;
  border: none;
  padding: 10px 8px;
  border-radius: 7px;
  font-weight: 800;
  font-size: 13px;
  cursor: pointer;
}

.btn-rematch {
  background: #312e2b;
  color: #ffffff;
  border: 1px solid #45423e;
  padding: 10px 8px;
  border-radius: 7px;
  font-weight: 700;
  font-size: 13px;
  cursor: pointer;
}

.right-match-sidebar {
  background: #211f1c;
  border: 1px solid #312e2b;
  border-radius: 10px;
  min-height: 620px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  overflow: hidden;
}

.match-tabs-top {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  background: #1a1917;
  border-bottom: 1px solid #2e2c29;
}

.m-tab {
  background: transparent;
  border: none;
  border-bottom: 3px solid transparent;
  color: #989795;
  padding: 10px 6px;
  font-size: 12px;
  font-weight: 700;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  cursor: pointer;
}

.m-tab.active {
  color: #ffffff;
  background: #211f1c;
  border-bottom-color: #81b64c;
}

.match-tab-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.opening-header-bar {
  padding: 9px 14px;
  background: #262421;
  border-bottom: 1px solid #2e2c29;
  font-size: 12px;
  font-weight: 700;
  color: #bababa;
}

.moves-scroll-list {
  flex: 1;
  overflow-y: auto;
  padding: 10px 14px;
  font-size: 13px;
}

.empty-moves-hint {
  color: #989795;
  text-align: center;
  padding: 24px 0;
}

.move-line {
  display: grid;
  grid-template-columns: 36px 1fr 1fr;
  padding: 4px 6px;
  border-radius: 4px;
}

.move-line:nth-child(odd) {
  background: rgba(255, 255, 255, 0.03);
}

.m-num {
  color: #989795;
}

.m-san {
  font-weight: 700;
}

.chat-messages-box {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 12.5px;
}

.sys-msg {
  color: #989795;
  font-size: 11.5px;
}

.chat-input-form {
  display: flex;
  border-top: 1px solid #2e2c29;
  padding: 8px;
  gap: 6px;
}

.chat-input-form input {
  flex: 1;
  background: #1a1917;
  border: 1px solid #3c3a37;
  border-radius: 6px;
  padding: 7px 10px;
  color: #ffffff;
  font-size: 12.5px;
}

.chat-input-form button {
  background: #312e2b;
  border: none;
  color: #ffffff;
  padding: 0 12px;
  border-radius: 6px;
  cursor: pointer;
}

.info-mode {
  padding: 16px;
}

.info-title {
  font-weight: 800;
  font-size: 15px;
  margin-bottom: 6px;
}

.info-sub {
  font-size: 13px;
  color: #989795;
  margin-bottom: 4px;
}

.match-sidebar-footer {
  padding: 12px;
  background: #1a1917;
  border-top: 1px solid #2e2c29;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.match-mini-summary {
  font-size: 11.5px;
  color: #989795;
}

.match-controls-grid {
  display: grid;
  grid-template-columns: 40px 1fr 1fr 60px;
  gap: 6px;
}

.ctrl-btn {
  background: #2b2926;
  border: 1px solid #3c3a37;
  color: #e5e7eb;
  padding: 8px 6px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.ctrl-btn:hover:not(:disabled) {
  background: #35322e;
  color: #ffffff;
}

.ctrl-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.ctrl-btn.danger:hover:not(:disabled) {
  background: rgba(239, 68, 68, 0.22);
  border-color: #ef4444;
}

@media (max-width: 1024px) {
  .lobby-container,
  .online-game-layout {
    grid-template-columns: 1fr;
    max-width: 580px;
  }

  .right-match-sidebar {
    min-height: auto;
  }
}
</style>