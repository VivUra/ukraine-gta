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
import { allUsersList, initForumListeners } from '../forumStore.js'
import { detectOpening } from '../utils/botEngine.js'
import { saveCompletedGame } from '../utils/gameHistoryStorage.js'
import ChessBoardWidget from './ChessBoardWidget.vue'

const props = defineProps({
  initialGameId: { type: String, default: '' }
})

const emit = defineEmits(['open-bots', 'open-profile', 'open-forum', 'game-joined', 'game-left'])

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

const viewMode = ref('lobby')
const lobbyTab = ref('lobby')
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

const liveSeeks = ref([])
const activeOnlineGames = ref([])
const myActiveSeekId = ref(null)
const isAcceptingSeek = ref(false)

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
          docSnap.id === myActiveSeekId.value &&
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

    const qGames = query(collection(db, 'chess_online_games'), orderBy('createdAt', 'desc'), limit(30))
    unsubGamesList = onSnapshot(qGames, (snap) => {
      const games = []
      const meLower = myPlayerNick.value.trim().toLowerCase()
      snap.forEach((docSnap) => {
        const d = docSnap.data()
        if (d.status === 'active') {
          games.push({ id: docSnap.id, ...d })
          const wNick = d.white?.nick?.trim().toLowerCase()
          const bNick = d.black?.nick?.trim().toLowerCase()
          if (
            d.tournamentId &&
            (wNick === meLower || bNick === meLower) &&
            !activeGameId.value
          ) {
            joinOnlineGame(docSnap.id)
          }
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

const createSeekWithColor = async (chosenColor, extraFields = {}) => {
  if (!currentUser.value) {
    window.dispatchEvent(new CustomEvent('open-chess-auth', { detail: { tab: 'login' } }))
    return
  }

  seekForm.color = chosenColor
  isCreateModalOpen.value = false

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
    challengeType: extraFields.challengeType || 'open',
    targetFriendNick: extraFields.targetFriendNick || '',
    status: 'open',
    createdAt: serverTimestamp()
  })
  myActiveSeekId.value = docRef.id
  lobbyTab.value = 'lobby'
  if (!extraFields.silentNotice) {
    showLobbyNotice(`Запит (${seekForm.minutes}+${seekForm.increment}) створено! Очікуємо реального суперника...`)
  }
}

const cancelMySeek = async (seekId) => {
  try {
    await deleteDoc(doc(db, 'chess_seeks', seekId))
  } catch {}
  if (myActiveSeekId.value === seekId) myActiveSeekId.value = null
}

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

    const isFriendGame = seek.challengeType === 'friend'
    const initialMs = Number(seek.minutes) * 60 * 1000
    const gameDoc = await addDoc(collection(db, 'chess_online_games'), {
      white: whitePlayer,
      black: blackPlayer,
      fen: new Chess().fen(),
      history: [],
      lastMove: [],
      minutes: Number(seek.minutes),
      increment: Number(seek.increment),
      rated: Boolean(seek.rated),
      isFriendChallenge: isFriendGame,
      challengeType: isFriendGame ? 'friend' : 'online',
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
          text: `${isFriendGame ? 'ВИКЛИК ДРУГУ' : 'НОВА ПАРТІЯ'}: ${whitePlayer.nick} (${whitePlayer.elo}) vs ${blackPlayer.nick} (${blackPlayer.elo}) (${seek.minutes} + ${seek.increment})`
        }
      ],
      createdAt: serverTimestamp(),
      createdAtMs: Date.now()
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

  await createSeekWithColor('random', {
    challengeType: 'friend',
    targetFriendNick: friend.nickname,
    silentNotice: true
  })
  showLobbyNotice(`Виклик надіслано гравцю ${friend.nickname}, а запит відкрито у Лобі!`)
}

const boardWidgetRef = ref(null)
const activeGameId = ref(null)
const manualFlipOffset = ref(false)
const rightTab = ref('game')
const showVsBanner = ref(false)

const chess = new Chess()
const boardFen = ref(chess.fen())
const moveHistory = ref([])
const lastMove = ref([])

const gameMeta = reactive({
  white: { nick: '', elo: 1200, avatar: '', flag: '🇺🇦' },
  black: { nick: '', elo: 1200, avatar: '', flag: '🇺🇦' },
  minutes: 3,
  increment: 2,
  rated: true,
  tournamentId: '',
  tournamentTitle: '',
  isFriendChallenge: false,
  status: 'active',
  winner: '',
  winReason: '',
  drawOfferBy: '',
  chat: []
})

const whiteTimeMs = ref(180000)
const blackTimeMs = ref(180000)
let clockInterval = null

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

const playerColor = computed(() => {
  const me = myPlayerNick.value.trim().toLowerCase()
  if (gameMeta.black.nick.trim().toLowerCase() === me) return 'b'
  return 'w'
})

const isBoardFlipped = computed(() => {
  const baseFlipped = playerColor.value === 'b'
  return manualFlipOffset.value ? !baseFlipped : baseFlipped
})

const topPlayer = computed(() => {
  return isBoardFlipped.value
    ? { ...gameMeta.white, color: 'w', timeMs: whiteTimeMs.value }
    : { ...gameMeta.black, color: 'b', timeMs: blackTimeMs.value }
})

const bottomPlayer = computed(() => {
  return isBoardFlipped.value
    ? { ...gameMeta.black, color: 'b', timeMs: blackTimeMs.value }
    : { ...gameMeta.white, color: 'w', timeMs: whiteTimeMs.value }
})

const formatClock = (ms) => {
  const safe = Math.max(0, Number(ms) || 0)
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
      if (whiteTimeMs.value === 0) concludeMatch('b', 'Час вичерпано')
    } else {
      blackTimeMs.value = Math.max(0, blackTimeMs.value - 200)
      if (blackTimeMs.value === 0) concludeMatch('w', 'Час вичерпано')
    }
  }, 200)
}

const normalizeLastMoveArray = (rawLastMove) => {
  if (Array.isArray(rawLastMove)) return rawLastMove
  if (rawLastMove && typeof rawLastMove === 'object' && rawLastMove.from && rawLastMove.to) {
    return [rawLastMove.from, rawLastMove.to]
  }
  return []
}

const joinOnlineGame = (gameId) => {
  if (!gameId) return
  activeGameId.value = gameId
  manualFlipOffset.value = false
  viewMode.value = 'game'
  rightTab.value = 'game'
  showVsBanner.value = true
  emit('game-joined', gameId)

  setTimeout(() => {
    showVsBanner.value = false
  }, 2200)
  boardWidgetRef.value?.playSoundFile('move.mp3')

  let isFirstSnapshot = true
  if (unsubActiveGame) unsubActiveGame()
  unsubActiveGame = onSnapshot(doc(db, 'chess_online_games', gameId), (snap) => {
    if (!snap.exists()) {
      leaveOnlineGame(false)
      return
    }
    const d = snap.data()

    // Якщо сторінку оновили (F5) за старим URL уже завершеної партії — одразу повертаємо в лобі
    if (isFirstSnapshot && d.status === 'finished') {
      isFirstSnapshot = false
      leaveOnlineGame(false)
      return
    }
    isFirstSnapshot = false

    gameMeta.white = {
      nick: d.white?.nick || 'Білі',
      elo: d.white?.elo ?? 1200,
      avatar: d.white?.avatar || '',
      flag: d.white?.flag || '🇺🇦'
    }
    gameMeta.black = {
      nick: d.black?.nick || 'Чорні',
      elo: d.black?.elo ?? 1200,
      avatar: d.black?.avatar || '',
      flag: d.black?.flag || '🇺🇦'
    }
    gameMeta.minutes = Number(d.minutes ?? (d.baseTimeSec ? Math.round(d.baseTimeSec / 60) : 5))
    gameMeta.increment = Number(d.increment ?? d.incrementSec ?? 0)
    gameMeta.rated = d.rated !== false
    gameMeta.tournamentId = d.tournamentId || ''
    gameMeta.tournamentTitle = d.tournamentTitle || ''
    gameMeta.isFriendChallenge = Boolean(d.isFriendChallenge || d.challengeType === 'friend')
    gameMeta.status = d.status || 'active'
    gameMeta.winner = d.winner || ''
    gameMeta.winReason = d.winReason || ''
    gameMeta.drawOfferBy = d.drawOfferBy || ''
    gameMeta.chat = Array.isArray(d.chat) ? d.chat : []

    const fallbackMs = gameMeta.minutes * 60 * 1000
    whiteTimeMs.value = Number.isFinite(d.whiteTimeMs) ? d.whiteTimeMs : fallbackMs
    blackTimeMs.value = Number.isFinite(d.blackTimeMs) ? d.blackTimeMs : fallbackMs
    lastMove.value = normalizeLastMoveArray(d.lastMove)

    const targetFen = d.fen || new Chess().fen()
    if (targetFen !== boardFen.value) {
      const prevHistLen = moveHistory.value.length
      chess.load(targetFen)
      boardFen.value = targetFen
      moveHistory.value = Array.isArray(d.history) ? d.history : Array.isArray(d.moves) ? d.moves : []

      if (moveHistory.value.length > prevHistLen) {
        const verboseHist = chess.history({ verbose: true })
        const latestMove = verboseHist[verboseHist.length - 1]
        if (latestMove) {
          boardWidgetRef.value?.playMoveFeedbackSound(latestMove, targetFen)
        } else {
          boardWidgetRef.value?.playSoundFile('move.mp3')
        }
      }
    }
    startClockTimer()
  })
}

const leaveOnlineGame = (openModalAfter = false) => {
  if (unsubActiveGame) {
    unsubActiveGame()
    unsubActiveGame = null
  }
  if (clockInterval) {
    clearInterval(clockInterval)
    clockInterval = null
  }
  activeGameId.value = null
  viewMode.value = 'lobby'
  lobbyTab.value = 'lobby'
  emit('game-left')

  if (openModalAfter) {
    openCreateSeekModal()
  }
}

watch(
  () => props.initialGameId,
  (newId) => {
    if (newId && activeGameId.value !== newId) {
      joinOnlineGame(newId)
    }
  },
  { immediate: true }
)

watch(
  () => currentUser.value?.nickname,
  () => {
    manualFlipOffset.value = false
  }
)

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

  if (reason !== 'Мат') {
    boardWidgetRef.value?.playSoundFile('checkmate.mp3')
  }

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

  const category = gameMeta.tournamentId
    ? 'tournament'
    : gameMeta.isFriendChallenge
      ? 'friend'
      : 'online'

  await saveCompletedGame({
    id: activeGameId.value || `online-${Date.now()}`,
    category,
    tournamentTitle: gameMeta.tournamentTitle || '',
    white: { nick: gameMeta.white.nick, elo: gameMeta.white.elo },
    black: { nick: gameMeta.black.nick, elo: gameMeta.black.elo },
    winner: winnerColor,
    winReason: reason,
    timeControl: `${gameMeta.minutes}+${gameMeta.increment}`,
    rated: gameMeta.rated,
    history: [...moveHistory.value],
    finalFen: boardFen.value
  })

  if (activeGameId.value) {
    await updateDoc(doc(db, 'chess_online_games', activeGameId.value), {
      status: 'finished',
      winner: winnerColor,
      winReason: reason
    })
  }
}

const handleBoardMove = async ({ from, to, promotion }) => {
  if (gameMeta.status !== 'active') return
  if (chess.turn() !== playerColor.value) return

  const move = chess.move({ from, to, promotion: promotion || 'q' })
  if (!move) return

  const nextFen = chess.fen()
  boardFen.value = nextFen
  moveHistory.value = chess.history()
  lastMove.value = [move.from, move.to]

  if (move.color === 'w') whiteTimeMs.value += gameMeta.increment * 1000
  else blackTimeMs.value += gameMeta.increment * 1000

  boardWidgetRef.value?.playMoveFeedbackSound(move, nextFen)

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
    return
  }
  if (chess.isDraw()) {
    await concludeMatch('draw', 'Нічия')
  }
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
    <!-- ==================== РЕЖИМ 1: ЛОБІ ==================== -->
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

          <button type="button" class="pool-tile custom-tile" @click="openCreateSeekModal">
            <span class="pool-time">Створити</span>
            <span class="pool-type">гру</span>
          </button>
        </div>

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

    <!-- ==================== РЕЖИМ 2: ОНЛАЙН-ПАРТІЯ ==================== -->
    <div v-else class="online-game-layout">
      <div class="board-area">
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
                    leaveOnlineGame(true)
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
                    triggerOpponentToast(opponentBlocked ? 'Користувача заблоковано' : 'Розблокувати')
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

        <!-- ЄДИНА ДОШКА CHESS.COM NEO З DRAG & DROP, ЧЕРВОНИМ ШАХОМ ТА ПЕРЕТВОРЕННЯМ ПІШАКА -->
        <div class="board-shell">
          <ChessBoardWidget
            ref="boardWidgetRef"
            :fen="boardFen"
            :orientation="isBoardFlipped ? 'b' : 'w'"
            :interactive="gameMeta.status === 'active'"
            :allowed-color="playerColor"
            :last-move="lastMove ? [lastMove.from, lastMove.to] : []"
            :sound-enabled="settings.soundEnabled"
            :light-color="activeBoardTheme.light"
            :dark-color="activeBoardTheme.dark"
            :piece-style="settings.pieceStyle"
            :show-coordinates="settings.showCoordinates"
            :move-method="settings.moveMethod"
            :highlight-last-move="settings.highlightLastMove"
            :show-legal-moves="settings.showLegalMoves"
            @move="handleBoardMove"
          />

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
                  <button type="button" class="btn-new-pool" @click="leaveOnlineGame(false)">
                    У Лобі
                  </button>
                  <button type="button" class="btn-rematch" @click="leaveOnlineGame(true)">
                    Новий запит
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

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
              @click="leaveOnlineGame(false)"
            >
              Лобі
            </button>
          </div>
        </div>
      </aside>
    </div>

    <!-- МОДАЛКИ -->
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
            <button type="button" class="king-pick-btn" title="Грати чорними" @click="createSeekWithColor('b')">
              ♚
            </button>
            <button type="button" class="king-pick-btn random" title="Випадковий колір" @click="createSeekWithColor('random')">
              🌓
            </button>
            <button type="button" class="king-pick-btn" title="Грати білими" @click="createSeekWithColor('w')">
              ♔
            </button>
          </div>
        </div>
      </div>
    </div>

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
            <div v-for="fr in filteredFriendsList.slice(0, 8)" :key="fr.id" class="friend-ch-row">
              <div>
                <strong>{{ fr.nickname }}</strong>
                <span class="fr-elo"> ({{ fr.elo || 1200 }})</span>
              </div>
              <button type="button" class="btn-green-sm" @click="sendDirectChallengeToFriend(fr)">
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
  max-width: 1120px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 620px) 340px;
  justify-content: center;
  gap: 20px;
  align-items: start;
}

.board-area {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.player-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 4px 2px;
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
  background: #312e2b;
  color: #ffffff;
  font-weight: 900;
  font-size: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
}

.p-avatar.user {
  background: #81b64c;
  color: #1a1917;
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
  color: #ffffff;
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
  background: #dc2626;
  color: #ffffff;
  font-size: 11px;
  font-weight: 800;
  padding: 2px 7px;
  border-radius: 4px;
}

.captured-pieces-line {
  min-height: 16px;
  font-size: 13px;
  color: #bababa;
  display: flex;
  align-items: center;
  gap: 2px;
}

.mat-diff {
  margin-left: 4px;
  font-size: 11.5px;
  font-weight: 700;
  color: #989795;
}

.chess-clock-box {
  background: #1a1917;
  color: #989795;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 21px;
  font-weight: 900;
  padding: 7px 14px;
  border-radius: 6px;
  min-width: 104px;
  text-align: right;
  border: 1px solid #312e2b;
}

.chess-clock-box.active {
  background: #ffffff;
  color: #1a1917;
  border-color: #ffffff;
}

.chess-clock-box.active.low {
  background: #dc2626;
  color: #ffffff;
  border-color: #dc2626;
}

.opponent-profile-popover {
  position: absolute;
  top: 46px;
  left: 0;
  width: 260px;
  background: #211f1c;
  border: 1px solid #3c3a37;
  border-radius: 8px;
  padding: 12px;
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.75);
  z-index: 60;
}

.opp-pop-top {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.opp-pop-ava {
  width: 40px;
  height: 40px;
  border-radius: 6px;
  background: #312e2b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 900;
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
  cursor: pointer;
}

.opp-pop-nick:hover {
  color: #81b64c;
}

.opp-pop-status {
  font-size: 12px;
  color: #989795;
}

.opp-pop-buttons {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  margin-bottom: 8px;
}

.opp-btn-dark,
.opp-btn-green {
  border: none;
  border-radius: 5px;
  padding: 6px 8px;
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  cursor: pointer;
}

.opp-btn-dark {
  background: #312e2b;
  color: #e5e7eb;
}

.opp-btn-green {
  background: #81b64c;
  color: #ffffff;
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
  padding: 6px 4px;
  font-size: 12.5px;
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  text-align: left;
}

.opp-pop-menu button:hover {
  color: #ffffff;
}

.opp-toast {
  background: #312e2b;
  border-left: 3px solid #81b64c;
  padding: 7px 12px;
  border-radius: 5px;
  font-size: 12.5px;
}

.draw-offer-banner {
  background: rgba(245, 158, 11, 0.16);
  border: 1px solid #f59e0b;
  border-radius: 6px;
  padding: 8px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
}

.btn-accept-draw {
  background: #81b64c;
  color: #ffffff;
  border: none;
  padding: 5px 11px;
  border-radius: 5px;
  font-weight: 800;
  cursor: pointer;
}

.board-shell {
  position: relative;
  width: 100%;
  aspect-ratio: 1;
}

.vs-splash-overlay {
  position: absolute;
  inset: 0;
  background: rgba(20, 19, 17, 0.78);
  z-index: 20;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  pointer-events: none;
}

.vs-card {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 10px;
  padding: 12px 20px;
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 220px;
}

.vs-ava {
  width: 40px;
  height: 40px;
  border-radius: 8px;
  background: #312e2b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 900;
}

.vs-ava.green {
  background: #81b64c;
  color: #1a1917;
}

.vs-sub {
  font-size: 12px;
  color: #989795;
}

.vs-badge {
  font-weight: 900;
  font-size: 18px;
  color: #81b64c;
}

.result-modal-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.65);
  z-index: 25;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.result-card-chesscom {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 12px;
  width: 100%;
  max-width: 320px;
  overflow: hidden;
  text-align: center;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.85);
}

.rc-header {
  background: #1a1917;
  padding: 18px 16px;
  border-bottom: 1px solid #312e2b;
}

.rc-header h3 {
  margin: 0 0 4px;
  font-size: 21px;
  font-weight: 900;
}

.rc-header p {
  margin: 0;
  font-size: 13px;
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
  justify-content: space-between;
  align-items: center;
  background: #1e1d1a;
  padding: 10px 14px;
  border-radius: 8px;
  font-size: 14px;
}

.rc-rating-row small.plus {
  color: #81b64c;
  margin-left: 4px;
}

.rc-rating-row small.minus {
  color: #ef4444;
  margin-left: 4px;
}

.rc-buttons {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.btn-new-pool {
  background: #312e2b;
  color: #ffffff;
  border: 1px solid #45423e;
  padding: 10px;
  border-radius: 7px;
  font-weight: 800;
  cursor: pointer;
}

.btn-rematch {
  background: #81b64c;
  color: #ffffff;
  border: none;
  padding: 10px;
  border-radius: 7px;
  font-weight: 800;
  cursor: pointer;
}

.right-match-sidebar {
  background: #211f1c;
  border: 1px solid #312e2b;
  border-radius: 8px;
  height: 620px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.match-tabs-top {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  background: #1a1917;
  border-bottom: 1px solid #312e2b;
}

.m-tab {
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  color: #989795;
  padding: 11px 6px;
  font-size: 12.5px;
  font-weight: 700;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  cursor: pointer;
}

.m-tab.active {
  color: #ffffff;
  border-bottom-color: #81b64c;
  background: #211f1c;
}

.match-tab-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.opening-header-bar {
  background: #1e1d1a;
  padding: 8px 12px;
  font-size: 12px;
  color: #bababa;
  border-bottom: 1px solid #2e2c29;
}

.moves-scroll-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px 0;
}

.empty-moves-hint {
  padding: 24px 14px;
  text-align: center;
  font-size: 13px;
  color: #989795;
}

.move-line {
  display: grid;
  grid-template-columns: 42px 1fr 1fr;
  padding: 5px 12px;
  font-size: 13px;
}

.move-line:nth-child(even) {
  background: #1e1d1a;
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
  gap: 7px;
  font-size: 13px;
}

.sys-msg {
  color: #989795;
  font-size: 12px;
  font-style: italic;
}

.chat-input-form {
  display: flex;
  border-top: 1px solid #312e2b;
  padding: 8px;
  gap: 6px;
}

.chat-input-form input {
  flex: 1;
  background: #1a1917;
  border: 1px solid #3c3a37;
  border-radius: 5px;
  padding: 7px 10px;
  color: #ffffff;
  font-size: 13px;
  outline: none;
}

.chat-input-form button {
  background: #81b64c;
  border: none;
  color: #ffffff;
  padding: 0 12px;
  border-radius: 5px;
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
  background: #1a1917;
  border-top: 1px solid #312e2b;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.match-mini-summary {
  font-size: 11.5px;
  color: #989795;
  text-align: center;
}

.match-controls-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}

.ctrl-btn {
  background: #2b2926;
  border: 1px solid #3c3a37;
  color: #e5e7eb;
  padding: 8px 4px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.ctrl-btn:hover:not(:disabled) {
  background: #383531;
  color: #ffffff;
}

.ctrl-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.ctrl-btn.danger:hover:not(:disabled) {
  background: rgba(220, 38, 38, 0.25);
  border-color: #dc2626;
  color: #fca5a5;
}

@media (max-width: 960px) {
  .lobby-container,
  .online-game-layout {
    grid-template-columns: 1fr;
  }

  .right-match-sidebar {
    height: 420px;
  }
}
</style>