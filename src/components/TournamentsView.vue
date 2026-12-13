<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  where,
  orderBy,
  serverTimestamp
} from 'firebase/firestore'
import { db } from '../firebase.js'
import { currentUser } from '../utils/storage.js'
import { ROLES_HIERARCHY, getRoleLevel } from '../rolesConfig.js'

const emit = defineEmits(['open-profile', 'start-game'])

const TOURNAMENT_FORMATS = [
  { id: 'swiss_7', label: 'Швейцарська система (7 турів)', type: 'swiss', defaultRounds: 7 },
  { id: 'swiss_9', label: 'Швейцарська система (9 турів)', type: 'swiss', defaultRounds: 9 },
  { id: 'swiss_11', label: 'Швейцарська система (11 турів)', type: 'swiss', defaultRounds: 11 },
  { id: 'round_robin', label: 'Колова система (1 коло)', type: 'rr', multiplier: 1 },
  { id: 'double_round_robin', label: 'Двоколова система (2 кола)', type: 'rr', multiplier: 2 }
]

const TIME_CONTROLS = [
  { label: '1+0 Куля', baseSec: 60, incSec: 0 },
  { label: '3+0 Бліц', baseSec: 180, incSec: 0 },
  { label: '3+2 Бліц', baseSec: 180, incSec: 2 },
  { label: '5+0 Бліц', baseSec: 300, incSec: 0 },
  { label: '10+0 Рапід', baseSec: 600, incSec: 0 },
  { label: '15+10 Рапід', baseSec: 900, incSec: 10 }
]

const tournaments = ref([])
const activeTournamentGames = ref([])
const isLoading = ref(true)
const isStartingTournamentId = ref(null)
const activeFilter = ref('all')
const selectedTournamentId = ref(null)
const advancingRoundLock = new Set()
const autoJoinedMatchIds = new Set()

const showCreateModal = ref(false)
const isCreating = ref(false)
const createError = ref('')
const form = ref({
  title: '',
  timeControl: '5+0 Бліц',
  formatId: 'swiss_7',
  startsAtText: 'Сьогодні о 20:00',
  minElo: 0,
  maxElo: 3000,
  prize: 'Кубок переможця Chess.ua'
})

const isAdminOrHigher = computed(() => {
  if (!currentUser.value) return false
  const adminRole = ROLES_HIERARCHY.find((r) => r.id === 'admin')
  const adminLvl = adminRole ? adminRole.level : 9
  return getRoleLevel(currentUser.value) >= adminLvl
})

const canStartTournament = (t) => {
  if (!currentUser.value || t.status !== 'upcoming') return false
  const isFounder =
    t.organizer && t.organizer.toLowerCase() === currentUser.value.nickname?.toLowerCase()
  return isFounder || isAdminOrHigher.value
}

const canForceFinishTournament = (t) => {
  if (!currentUser.value || t.status !== 'live') return false
  return isAdminOrHigher.value
}

const selectedTournament = computed(() => {
  if (!selectedTournamentId.value) return null
  return tournaments.value.find((t) => t.id === selectedTournamentId.value) || null
})

// Генерація пар для колової / двоколової системи (метод Бергера)
const buildRoundRobinSchedule = (players, doubleRound = false) => {
  const list = [...players]
  if (list.length % 2 === 1) {
    list.push({ nickname: '__BYE__', elo: 0 })
  }
  const n = list.length
  const roundsCount = n - 1
  const firstLeg = []

  const rotating = [...list]
  for (let r = 0; r < roundsCount; r++) {
    const pairings = []
    for (let i = 0; i < n / 2; i++) {
      const p1 = rotating[i]
      const p2 = rotating[n - 1 - i]
      if (p1.nickname === '__BYE__') {
        pairings.push({ white: p2.nickname, black: null, isBye: true })
      } else if (p2.nickname === '__BYE__') {
        pairings.push({ white: p1.nickname, black: null, isBye: true })
      } else {
        const swap = r % 2 === 1 && i === 0
        pairings.push({
          white: swap ? p2.nickname : p1.nickname,
          black: swap ? p1.nickname : p2.nickname,
          isBye: false
        })
      }
    }
    firstLeg.push(pairings)
    const last = rotating.pop()
    rotating.splice(1, 0, last)
  }

  if (!doubleRound) return firstLeg

  const secondLeg = firstLeg.map((roundPairs) =>
    roundPairs.map((p) =>
      p.isBye ? { ...p } : { white: p.black, black: p.white, isBye: false }
    )
  )
  return [...firstLeg, ...secondLeg]
}

// Генерація пар для туру швейцарської системи
const buildSwissRoundPairings = (participants, previousRounds) => {
  const pastOpponents = new Map()
  const colorBalance = new Map()

  for (const p of participants) {
    pastOpponents.set(p.nickname, new Set())
    colorBalance.set(p.nickname, 0)
  }

  for (const rnd of previousRounds || []) {
    for (const m of rnd.matches || []) {
      if (m.white && m.black) {
        pastOpponents.get(m.white)?.add(m.black)
        pastOpponents.get(m.black)?.add(m.white)
        colorBalance.set(m.white, (colorBalance.get(m.white) || 0) + 1)
        colorBalance.set(m.black, (colorBalance.get(m.black) || 0) - 1)
      }
    }
  }

  const sorted = [...participants].sort(
    (a, b) => (b.points || 0) - (a.points || 0) || (b.elo || 1200) - (a.elo || 1200)
  )

  const used = new Set()
  const pairings = []

  if (sorted.length % 2 === 1) {
    for (let i = sorted.length - 1; i >= 0; i--) {
      const candidate = sorted[i]
      const hadBye = (previousRounds || []).some((r) =>
        (r.matches || []).some((m) => m.isBye && m.white === candidate.nickname)
      )
      if (!hadBye || i === 0) {
        used.add(candidate.nickname)
        pairings.push({ white: candidate.nickname, black: null, isBye: true })
        break
      }
    }
  }

  for (let i = 0; i < sorted.length; i++) {
    const p1 = sorted[i]
    if (used.has(p1.nickname)) continue
    used.add(p1.nickname)

    let chosenIdx = -1
    for (let j = i + 1; j < sorted.length; j++) {
      const p2 = sorted[j]
      if (used.has(p2.nickname)) continue
      if (!pastOpponents.get(p1.nickname)?.has(p2.nickname)) {
        chosenIdx = j
        break
      }
    }
    if (chosenIdx === -1) {
      for (let j = i + 1; j < sorted.length; j++) {
        if (!used.has(sorted[j].nickname)) {
          chosenIdx = j
          break
        }
      }
    }

    if (chosenIdx !== -1) {
      const p2 = sorted[chosenIdx]
      used.add(p2.nickname)
      const b1 = colorBalance.get(p1.nickname) || 0
      const b2 = colorBalance.get(p2.nickname) || 0
      const p1White = b1 <= b2
      pairings.push({
        white: p1White ? p1.nickname : p2.nickname,
        black: p1White ? p2.nickname : p1.nickname,
        isBye: false
      })
    }
  }

  return pairings
}

// Миттєве паралельне створення онлайн-партій у chess_online_games з повною сумісністю з PlayOnlineArena.vue
const launchRoundMatches = async (tournament, roundNum, rawPairings) => {
  const tcObj =
    TIME_CONTROLS.find((t) => t.label === tournament.timeControl) || TIME_CONTROLS[3]
  const eloMap = new Map(
    (tournament.participants || []).map((p) => [p.nickname, Number(p.elo || 1200)])
  )

  const initialMs = tcObj.baseSec * 1000
  const minsVal = Math.max(1, Math.round(tcObj.baseSec / 60))

  const tasks = rawPairings.map(async (pair) => {
    if (pair.isBye || !pair.black) {
      return {
        white: pair.white,
        black: null,
        isBye: true,
        gameId: null,
        result: '1-0',
        status: 'finished'
      }
    }

    const gameDoc = await addDoc(collection(db, 'chess_online_games'), {
      status: 'active',
      tournamentId: tournament.id,
      tournamentTitle: tournament.title,
      roundNumber: roundNum,
      timeControl: tournament.timeControl,
      minutes: minsVal,
      increment: tcObj.incSec,
      baseTimeSec: tcObj.baseSec,
      incrementSec: tcObj.incSec,
      rated: true,
      whiteTimeMs: initialMs,
      blackTimeMs: initialMs,
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      turn: 'w',
      pgn: '',
      history: [],
      moves: [],
      lastMove: null,
      winner: '',
      winReason: '',
      drawOfferBy: '',
      chat: [
        {
          id: 'sys-1',
          system: true,
          text: `ТУРНІР «${tournament.title}» (Тур ${roundNum}): ${pair.white} vs ${pair.black}`
        }
      ],
      white: {
        nick: pair.white,
        elo: eloMap.get(pair.white) || 1200,
        avatar: '',
        flag: '🇺🇦'
      },
      black: {
        nick: pair.black,
        elo: eloMap.get(pair.black) || 1200,
        avatar: '',
        flag: '🇺🇦'
      },
      createdAt: serverTimestamp(),
      createdAtMs: Date.now(),
      lastMoveAt: serverTimestamp()
    })

    return {
      white: pair.white,
      black: pair.black,
      isBye: false,
      gameId: gameDoc.id,
      result: null,
      status: 'active'
    }
  })

  return Promise.all(tasks)
}

const recalculateStandings = (participants, rounds) => {
  const statsMap = new Map()
  for (const p of participants) {
    statsMap.set(p.nickname, {
      ...p,
      points: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      roundScores: {}
    })
  }

  for (const rnd of rounds) {
    for (const m of rnd.matches || []) {
      if (m.isBye && m.white) {
        const w = statsMap.get(m.white)
        if (w) {
          w.points += 1
          w.wins += 1
          w.roundScores[rnd.roundNumber] = '+1 (BYE)'
        }
        continue
      }

      if (!m.result || !m.white || !m.black) continue
      const w = statsMap.get(m.white)
      const b = statsMap.get(m.black)

      if (m.result === '1-0') {
        if (w) {
          w.points += 1
          w.wins += 1
          w.roundScores[rnd.roundNumber] = '1'
        }
        if (b) {
          b.losses += 1
          b.roundScores[rnd.roundNumber] = '0'
        }
      } else if (m.result === '0-1') {
        if (b) {
          b.points += 1
          b.wins += 1
          b.roundScores[rnd.roundNumber] = '1'
        }
        if (w) {
          w.losses += 1
          w.roundScores[rnd.roundNumber] = '0'
        }
      } else if (m.result === '1/2-1/2') {
        if (w) {
          w.points += 0.5
          w.draws += 1
          w.roundScores[rnd.roundNumber] = '½'
        }
        if (b) {
          b.points += 0.5
          b.draws += 1
          b.roundScores[rnd.roundNumber] = '½'
        }
      }
    }
  }

  return Array.from(statsMap.values()).sort(
    (a, b) => b.points - a.points || b.wins - a.wins || (b.elo || 1200) - (a.elo || 1200)
  )
}

// Миттєве перекидання поточного гравця в його активну партію туру
const redirectPlayerToActiveTournamentMatch = (tournament) => {
  if (!currentUser.value || tournament.status !== 'live') return
  const myNick = currentUser.value.nickname?.trim().toLowerCase()
  if (!myNick) return

  const curRound = (tournament.rounds || []).find(
    (r) => r.roundNumber === tournament.currentRound
  )
  if (!curRound) return

  const myMatch = (curRound.matches || []).find(
    (m) =>
      m.status === 'active' &&
      m.gameId &&
      (m.white?.trim().toLowerCase() === myNick || m.black?.trim().toLowerCase() === myNick)
  )

  if (myMatch && !autoJoinedMatchIds.has(myMatch.gameId)) {
    autoJoinedMatchIds.add(myMatch.gameId)
    emit('start-game', myMatch.gameId)
  }
}

const checkAndAdvanceTournamentRound = async (tournament, allGames) => {
  if (tournament.status !== 'live') return
  const lockKey = `${tournament.id}_r${tournament.currentRound}`
  if (advancingRoundLock.has(lockKey)) return

  const rounds = JSON.parse(JSON.stringify(tournament.rounds || []))
  const curIdx = rounds.findIndex((r) => r.roundNumber === tournament.currentRound)
  if (curIdx === -1) return

  const curRound = rounds[curIdx]
  let anyUpdated = false
  let allFinished = true

  for (const m of curRound.matches) {
    if (m.isBye || m.status === 'finished') continue

    const liveGame = allGames.find((g) => g.id === m.gameId)
    if (!liveGame || liveGame.status === 'active') {
      allFinished = false
      continue
    }

    let res = '1/2-1/2'
    if (liveGame.winner === 'w' || liveGame.result === '1-0') res = '1-0'
    else if (liveGame.winner === 'b' || liveGame.result === '0-1') res = '0-1'

    m.result = res
    m.status = 'finished'
    anyUpdated = true
  }

  if (!allFinished) {
    if (anyUpdated) {
      const updatedParticipants = recalculateStandings(tournament.participants, rounds)
      await updateDoc(doc(db, 'chess_tournaments', tournament.id), {
        rounds,
        participants: updatedParticipants
      })
    }
    return
  }

  advancingRoundLock.add(lockKey)
  try {
    const updatedParticipants = recalculateStandings(tournament.participants, rounds)
    const totalRounds = Number(tournament.totalRounds || 1)

    if (tournament.currentRound >= totalRounds) {
      await updateDoc(doc(db, 'chess_tournaments', tournament.id), {
        status: 'finished',
        rounds,
        participants: updatedParticipants,
        finishedAt: serverTimestamp()
      })
      return
    }

    const nextRoundNum = tournament.currentRound + 1
    let nextRawPairings = []

    if (tournament.formatType === 'rr') {
      nextRawPairings = tournament.rrSchedule?.[nextRoundNum - 1] || []
    } else {
      nextRawPairings = buildSwissRoundPairings(updatedParticipants, rounds)
    }

    const nextMatches = await launchRoundMatches(
      { ...tournament, participants: updatedParticipants },
      nextRoundNum,
      nextRawPairings
    )

    rounds.push({
      roundNumber: nextRoundNum,
      matches: nextMatches
    })

    const finalParticipants = recalculateStandings(updatedParticipants, rounds)

    await updateDoc(doc(db, 'chess_tournaments', tournament.id), {
      currentRound: nextRoundNum,
      rounds,
      participants: finalParticipants
    })
  } finally {
    setTimeout(() => advancingRoundLock.delete(lockKey), 3000)
  }
}

let unsubTournaments = null
let unsubGames = null

onMounted(() => {
  const qTourn = query(collection(db, 'chess_tournaments'), orderBy('createdAt', 'desc'))
  unsubTournaments = onSnapshot(
    qTourn,
    (snap) => {
      tournaments.value = snap.docs.map((d) => ({
        id: d.id,
        ...d.data(),
        participants: Array.isArray(d.data().participants) ? d.data().participants : [],
        rounds: Array.isArray(d.data().rounds) ? d.data().rounds : []
      }))
      isLoading.value = false

      for (const t of tournaments.value) {
        if (t.status === 'live') {
          redirectPlayerToActiveTournamentMatch(t)
          checkAndAdvanceTournamentRound(t, activeTournamentGames.value)
        }
      }
    },
    () => {
      isLoading.value = false
    }
  )

  const qGames = query(
    collection(db, 'chess_online_games'),
    where('tournamentId', '!=', '')
  )
  unsubGames = onSnapshot(qGames, (snap) => {
    activeTournamentGames.value = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    for (const t of tournaments.value) {
      if (t.status === 'live') {
        checkAndAdvanceTournamentRound(t, activeTournamentGames.value)
      }
    }
  })
})

onUnmounted(() => {
  if (unsubTournaments) unsubTournaments()
  if (unsubGames) unsubGames()
})

const filteredTournaments = computed(() => {
  if (activeFilter.value === 'all') return tournaments.value
  return tournaments.value.filter((t) => t.status === activeFilter.value)
})

const isUserJoined = (tournament) => {
  if (!currentUser.value) return false
  const myNick = currentUser.value.nickname?.toLowerCase()
  return (tournament.participants || []).some((p) => p.nickname?.toLowerCase() === myNick)
}

const getMyCurrentMatch = (tournament) => {
  if (!currentUser.value || tournament.status !== 'live') return null
  const myNick = currentUser.value.nickname?.toLowerCase()
  const curRound = (tournament.rounds || []).find(
    (r) => r.roundNumber === tournament.currentRound
  )
  if (!curRound) return null
  return (
    (curRound.matches || []).find(
      (m) =>
        m.status === 'active' &&
        (m.white?.toLowerCase() === myNick || m.black?.toLowerCase() === myNick)
    ) || null
  )
}

const sortedLeaderboard = (tournament) => {
  return [...(tournament.participants || [])].sort(
    (a, b) =>
      (b.points || 0) - (a.points || 0) ||
      (b.wins || 0) - (a.wins || 0) ||
      (b.elo || 1200) - (a.elo || 1200)
  )
}

const toggleJoinTournament = async (tournament) => {
  if (!currentUser.value) {
    window.dispatchEvent(new CustomEvent('open-chess-auth', { detail: { tab: 'login' } }))
    return
  }
  if (tournament.status !== 'upcoming') return

  const myNick = currentUser.value.nickname
  const myElo = Number(currentUser.value.elo ?? 1200)
  const list = [...(tournament.participants || [])]
  const existingIdx = list.findIndex((p) => p.nickname?.toLowerCase() === myNick.toLowerCase())

  if (existingIdx !== -1) {
    list.splice(existingIdx, 1)
  } else {
    if (tournament.minElo && myElo < Number(tournament.minElo)) {
      alert(`Для участі потрібен рейтинг від ${tournament.minElo} Elo (ваш: ${myElo}).`)
      return
    }
    if (tournament.maxElo && myElo > Number(tournament.maxElo)) {
      alert(`Максимальний рейтинг для цього турніру — ${tournament.maxElo} Elo.`)
      return
    }
    list.push({
      nickname: myNick,
      elo: myElo,
      points: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      roundScores: {},
      joinedAt: Date.now()
    })
  }

  await updateDoc(doc(db, 'chess_tournaments', tournament.id), {
    participants: list
  })
}

const startTournamentNow = async (tournament) => {
  if (!canStartTournament(tournament) || isStartingTournamentId.value) return
  const players = tournament.participants || []
  if (players.length < 2) {
    alert('Для старту турніру потрібно щонайменше 2 зареєстровані гравці.')
    return
  }

  isStartingTournamentId.value = tournament.id
  try {
    const fmt =
      TOURNAMENT_FORMATS.find((f) => f.id === tournament.formatId) || TOURNAMENT_FORMATS[0]

    let totalRounds = fmt.defaultRounds || 7
    let rrSchedule = null
    let round1Raw = []

    if (fmt.type === 'rr') {
      rrSchedule = buildRoundRobinSchedule(players, fmt.multiplier === 2)
      totalRounds = rrSchedule.length
      round1Raw = rrSchedule[0] || []
    } else {
      totalRounds = Math.min(fmt.defaultRounds, Math.max(1, players.length - 1))
      round1Raw = buildSwissRoundPairings(players, [])
    }

    const round1Matches = await launchRoundMatches(tournament, 1, round1Raw)
    const rounds = [{ roundNumber: 1, matches: round1Matches }]
    const updatedParticipants = recalculateStandings(players, rounds)

    await updateDoc(doc(db, 'chess_tournaments', tournament.id), {
      status: 'live',
      formatType: fmt.type,
      totalRounds,
      currentRound: 1,
      rrSchedule,
      rounds,
      participants: updatedParticipants,
      startedAt: serverTimestamp()
    })

    const myNickLower = currentUser.value?.nickname?.trim().toLowerCase()
    const myMatch = round1Matches.find(
      (m) =>
        m.status === 'active' &&
        m.gameId &&
        (m.white?.trim().toLowerCase() === myNickLower ||
          m.black?.trim().toLowerCase() === myNickLower)
    )
    if (myMatch?.gameId) {
      autoJoinedMatchIds.add(myMatch.gameId)
      emit('start-game', myMatch.gameId)
    }
  } finally {
    isStartingTournamentId.value = null
  }
}

const forceFinishTournament = async (tournament) => {
  if (!canForceFinishTournament(tournament)) return
  if (!confirm(`Завершити турнір «${tournament.title}» та підбити підсумки зараз?`)) return

  const finalStandings = recalculateStandings(
    tournament.participants || [],
    tournament.rounds || []
  )
  await updateDoc(doc(db, 'chess_tournaments', tournament.id), {
    status: 'finished',
    participants: finalStandings,
    finishedAt: serverTimestamp()
  })
}

const handleCreateTournament = async () => {
  if (!currentUser.value) {
    window.dispatchEvent(new CustomEvent('open-chess-auth', { detail: { tab: 'login' } }))
    return
  }
  if (!form.value.title.trim() || isCreating.value) return
  isCreating.value = true
  createError.value = ''

  const selectedFmt =
    TOURNAMENT_FORMATS.find((f) => f.id === form.value.formatId) || TOURNAMENT_FORMATS[0]

  try {
    await addDoc(collection(db, 'chess_tournaments'), {
      title: form.value.title.trim(),
      timeControl: form.value.timeControl,
      formatId: selectedFmt.id,
      format: selectedFmt.label,
      formatType: selectedFmt.type,
      totalRounds: selectedFmt.defaultRounds || 0,
      currentRound: 0,
      startsAtText: form.value.startsAtText.trim() || 'За рішенням організатора',
      status: 'upcoming',
      minElo: Number(form.value.minElo) || 0,
      maxElo: Number(form.value.maxElo) || 3000,
      prize: form.value.prize.trim(),
      organizer: currentUser.value.nickname,
      rounds: [],
      participants: [
        {
          nickname: currentUser.value.nickname,
          elo: Number(currentUser.value.elo ?? 1200),
          points: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          roundScores: {},
          joinedAt: Date.now()
        }
      ],
      createdAt: serverTimestamp()
    })
    form.value.title = ''
    showCreateModal.value = false
  } catch (e) {
    createError.value = e?.message || 'Не вдалося створити турнір.'
  } finally {
    isCreating.value = false
  }
}

const removeTournament = async (tournament) => {
  if (!isAdminOrHigher.value) return
  if (!confirm(`Видалити турнір «${tournament.title}»?`)) return
  await deleteDoc(doc(db, 'chess_tournaments', tournament.id))
  if (selectedTournamentId.value === tournament.id) {
    selectedTournamentId.value = null
  }
}

const statusLabelMap = {
  live: '🔴 Триває зараз',
  upcoming: '🟢 Реєстрація відкрита',
  finished: '🏁 Турнір завершено'
}
</script>

<template>
  <section class="tournaments-page">
    <div class="tournaments-container">
      <header class="tourn-header">
        <div>
          <h1>🏆 Турніри Chess.ua</h1>
          <p class="tourn-subtitle">
            Офіційні змагання за швейцарською та коловою системами з миттєвим стартом партій
          </p>
        </div>

        <button
          v-if="currentUser"
          type="button"
          class="btn-create-tourn"
          @click="showCreateModal = true"
        >
          + Створити турнір
        </button>
      </header>

      <div class="tourn-filter-bar">
        <button
          type="button"
          :class="{ active: activeFilter === 'all' }"
          @click="activeFilter = 'all'"
        >
          Усі турніри ({{ tournaments.length }})
        </button>
        <button
          type="button"
          :class="{ active: activeFilter === 'live' }"
          @click="activeFilter = 'live'"
        >
          🔴 Активні
        </button>
        <button
          type="button"
          :class="{ active: activeFilter === 'upcoming' }"
          @click="activeFilter = 'upcoming'"
        >
          🟢 Реєстрація
        </button>
        <button
          type="button"
          :class="{ active: activeFilter === 'finished' }"
          @click="activeFilter = 'finished'"
        >
          🏁 Завершені
        </button>
      </div>

      <div v-if="isLoading" class="tourn-empty-box">
        Завантаження списку турнірів...
      </div>

      <div v-else-if="filteredTournaments.length === 0" class="tourn-empty-box">
        <span class="empty-trophy">🏆</span>
        <h3>У цій категорії поки немає турнірів</h3>
        <p>Створіть власний турнір або дочекайтеся старту нового змагання.</p>
      </div>

      <div v-else class="tourn-cards-grid">
        <article
          v-for="t in filteredTournaments"
          :key="t.id"
          class="tourn-card"
          :class="{ 'is-live': t.status === 'live', 'is-finished': t.status === 'finished' }"
        >
          <div class="tourn-card-top">
            <span class="status-pill" :class="t.status">
              {{ statusLabelMap[t.status] || statusLabelMap.upcoming }}
            </span>
            <span class="time-pill">⚡ {{ t.timeControl }}</span>
          </div>

          <h2 class="tourn-title" @click="selectedTournamentId = t.id">{{ t.title }}</h2>

          <div class="tourn-meta-grid">
            <div class="meta-item">
              <span>Система</span>
              <strong>{{ t.format }}</strong>
            </div>
            <div class="meta-item">
              <span>Організатор</span>
              <strong>{{ t.organizer }}</strong>
            </div>
            <div class="meta-item">
              <span>Учасників</span>
              <strong>👥 {{ t.participants.length }}</strong>
            </div>
            <div class="meta-item">
              <span>Прогрес турів</span>
              <strong>
                {{
                  t.status === 'upcoming'
                    ? t.startsAtText
                    : `Тур ${t.currentRound || 1} із ${t.totalRounds || '?'}`
                }}
              </strong>
            </div>
          </div>

          <div v-if="t.status === 'finished' && t.participants.length > 0" class="podium-preview-box">
            <div class="podium-title">🏅 Переможці турніру</div>
            <div
              v-for="(winner, idx) in sortedLeaderboard(t).slice(0, 3)"
              :key="winner.nickname"
              class="podium-row"
            >
              <span class="medal">{{ idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉' }}</span>
              <button
                type="button"
                class="player-nick-link"
                @click="emit('open-profile', winner.nickname)"
              >
                {{ winner.nickname }}
              </button>
              <span class="player-elo-muted">({{ winner.elo }})</span>
              <strong class="player-pts">{{ winner.points }} оч.</strong>
            </div>
          </div>

          <div v-else-if="t.status === 'live'" class="live-pairings-preview">
            <div class="pairings-head">
              Партії {{ t.currentRound }}-го туру:
            </div>
            <div
              v-for="(m, idx) in (t.rounds.find((r) => r.roundNumber === t.currentRound)?.matches || []).slice(0, 3)"
              :key="idx"
              class="pairing-line"
            >
              <span>⬜ {{ m.white }}</span>
              <span class="vs-tag">
                {{ m.isBye ? 'BYE (+1)' : m.status === 'finished' ? m.result : '⚔️ грають' }}
              </span>
              <span v-if="m.black">⬛ {{ m.black }}</span>
            </div>
          </div>

          <div class="tourn-card-footer">
            <button
              type="button"
              class="btn-details"
              @click="selectedTournamentId = t.id"
            >
              {{ t.status === 'finished' ? '📊 Підсумки та таблиця' : `Таблиця і тури (${t.participants.length})` }}
            </button>

            <button
              v-if="getMyCurrentMatch(t)"
              type="button"
              class="btn-play-now"
              @click="emit('start-game', getMyCurrentMatch(t).gameId)"
            >
              ⚔️ Грати партію туру
            </button>

            <button
              v-else-if="t.status === 'upcoming'"
              type="button"
              :class="isUserJoined(t) ? 'btn-leave' : 'btn-join'"
              @click="toggleJoinTournament(t)"
            >
              {{ isUserJoined(t) ? '✓ Ви у списку (Вийти)' : 'Зареєструватися' }}
            </button>
          </div>

          <div
            v-if="canStartTournament(t) || canForceFinishTournament(t) || isAdminOrHigher"
            class="admin-tourn-controls"
          >
            <button
              v-if="canStartTournament(t)"
              type="button"
              class="btn-start-tourn"
              :disabled="isStartingTournamentId === t.id"
              @click="startTournamentNow(t)"
            >
              {{ isStartingTournamentId === t.id ? '⏳ Розподіл пар...' : '▶ Почати турнір' }}
            </button>

            <button
              v-if="canForceFinishTournament(t)"
              type="button"
              class="btn-finish-tourn"
              @click="forceFinishTournament(t)"
            >
              🏁 Завершити турнір
            </button>

            <button
              v-if="isAdminOrHigher"
              type="button"
              class="danger"
              @click="removeTournament(t)"
            >
              Видалити
            </button>
          </div>
        </article>
      </div>
    </div>

    <Teleport to="body">
      <div
        v-if="selectedTournament"
        class="modal-backdrop"
        @click.self="selectedTournamentId = null"
      >
        <div class="modal-box modal-wide">
          <div class="modal-head">
            <div>
              <h3>🏆 {{ selectedTournament.title }}</h3>
              <small>
                {{ selectedTournament.format }} • {{ selectedTournament.timeControl }} •
                Організатор: {{ selectedTournament.organizer }}
              </small>
            </div>
            <button type="button" class="close-btn" @click="selectedTournamentId = null">✕</button>
          </div>

          <div
            v-if="selectedTournament.status === 'finished' && selectedTournament.participants.length > 0"
            class="winners-podium-banner"
          >
            <div
              v-for="(w, idx) in sortedLeaderboard(selectedTournament).slice(0, 3)"
              :key="w.nickname"
              class="podium-card"
              :class="`place-${idx + 1}`"
            >
              <span class="podium-medal">{{ idx === 0 ? '🥇 1 місце' : idx === 1 ? '🥈 2 місце' : '🥉 3 місце' }}</span>
              <strong>{{ w.nickname }}</strong>
              <small>{{ w.elo }} Elo • {{ w.points }} очок</small>
            </div>
          </div>

          <div class="standings-table-wrap">
            <table class="standings-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Гравець</th>
                  <th>Elo</th>
                  <th
                    v-for="rNum in selectedTournament.rounds.map((r) => r.roundNumber)"
                    :key="rNum"
                  >
                    Т{{ rNum }}
                  </th>
                  <th>+ / = / −</th>
                  <th>Очки</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(p, idx) in sortedLeaderboard(selectedTournament)"
                  :key="p.nickname"
                >
                  <td>
                    <strong>{{ idx + 1 }}</strong>
                  </td>
                  <td>
                    <button
                      type="button"
                      class="player-nick-link"
                      @click="
                        selectedTournamentId = null;
                        emit('open-profile', p.nickname)
                      "
                    >
                      {{ p.nickname }}
                    </button>
                  </td>
                  <td>{{ p.elo }}</td>
                  <td
                    v-for="rNum in selectedTournament.rounds.map((r) => r.roundNumber)"
                    :key="rNum"
                    class="round-cell"
                  >
                    {{ p.roundScores?.[rNum] ?? '—' }}
                  </td>
                  <td>{{ p.wins || 0 }} / {{ p.draws || 0 }} / {{ p.losses || 0 }}</td>
                  <td>
                    <strong class="total-pts">{{ p.points || 0 }}</strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div v-if="selectedTournament.rounds.length > 0" class="rounds-breakdown">
            <h4>Результати та пари по турах:</h4>
            <div
              v-for="rnd in [...selectedTournament.rounds].reverse()"
              :key="rnd.roundNumber"
              class="round-block"
            >
              <div class="round-block-title">Тур {{ rnd.roundNumber }}</div>
              <div
                v-for="(m, idx) in rnd.matches"
                :key="idx"
                class="round-match-row"
              >
                <span>⬜ {{ m.white }}</span>
                <span class="match-score-pill">
                  {{ m.isBye ? 'Вільний тур (+1)' : m.result || 'Триває' }}
                </span>
                <span>{{ m.black ? `⬛ ${m.black}` : '—' }}</span>
                <button
                  v-if="
                    m.status === 'active' &&
                    m.gameId &&
                    (m.white?.toLowerCase() === currentUser?.nickname?.toLowerCase() ||
                      m.black?.toLowerCase() === currentUser?.nickname?.toLowerCase())
                  "
                  type="button"
                  class="btn-mini-play"
                  @click="
                    selectedTournamentId = null;
                    emit('start-game', m.gameId)
                  "
                >
                  Грати
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div
        v-if="showCreateModal"
        class="modal-backdrop"
        @click.self="showCreateModal = false"
      >
        <div class="modal-box">
          <div class="modal-head">
            <h3>🏆 Створити новий турнір</h3>
            <button type="button" class="close-btn" @click="showCreateModal = false">✕</button>
          </div>

          <form class="create-form" @submit.prevent="handleCreateTournament">
            <label>
              Назва турніру
              <input
                v-model="form.title"
                type="text"
                placeholder="Наприклад: Кубок України — Швейцарка 7 турів"
                required
              />
            </label>

            <div class="form-row-2">
              <label>
                Формат турніру (5 систем)
                <select v-model="form.formatId">
                  <option
                    v-for="fmt in TOURNAMENT_FORMATS"
                    :key="fmt.id"
                    :value="fmt.id"
                  >
                    {{ fmt.label }}
                  </option>
                </select>
              </label>

              <label>
                Контроль часу
                <select v-model="form.timeControl">
                  <option
                    v-for="tc in TIME_CONTROLS"
                    :key="tc.label"
                    :value="tc.label"
                  >
                    {{ tc.label }}
                  </option>
                </select>
              </label>
            </div>

            <div class="form-row-2">
              <label>
                Орієнтовний старт
                <input v-model="form.startsAtText" type="text" placeholder="Сьогодні о 20:00" />
              </label>
              <label>
                Нагорода / приз
                <input v-model="form.prize" type="text" />
              </label>
            </div>

            <div class="form-row-2">
              <label>
                Мін. рейтинг Elo
                <input v-model.number="form.minElo" type="number" min="0" max="3000" />
              </label>
              <label>
                Макс. рейтинг Elo
                <input v-model.number="form.maxElo" type="number" min="100" max="3500" />
              </label>
            </div>

            <div v-if="createError" class="form-error">{{ createError }}</div>

            <div class="modal-footer">
              <button type="button" class="btn-details" @click="showCreateModal = false">
                Скасувати
              </button>
              <button type="submit" class="btn-join" :disabled="isCreating">
                {{ isCreating ? 'Створення...' : 'Створити турнір' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.tournaments-page {
  background: #161512;
  color: #e5e7eb;
  min-height: calc(100vh - 54px);
  padding: 24px 24px 48px;
}

.tournaments-container {
  max-width: 1140px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.tourn-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.tourn-header h1 {
  margin: 0;
  font-size: 26px;
  font-weight: 900;
  color: #ffffff;
}

.tourn-subtitle {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: #989795;
}

.btn-create-tourn {
  background: #81b64c;
  color: #ffffff;
  border: none;
  border-radius: 7px;
  padding: 10px 16px;
  font-size: 13.5px;
  font-weight: 800;
  cursor: pointer;
}

.btn-create-tourn:hover {
  background: #95bb4a;
}

.tourn-filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tourn-filter-bar button {
  background: #262421;
  border: 1px solid #363431;
  color: #cfcdc9;
  border-radius: 7px;
  padding: 7px 14px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.tourn-filter-bar button.active {
  background: #81b64c;
  border-color: #81b64c;
  color: #ffffff;
}

.tourn-empty-box {
  background: #262421;
  border: 1px solid #363431;
  border-radius: 10px;
  padding: 44px 20px;
  text-align: center;
  color: #989795;
}

.empty-trophy {
  font-size: 42px;
  display: block;
  margin-bottom: 10px;
}

.tourn-cards-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
}

.tourn-card {
  background: #262421;
  border: 1px solid #363431;
  border-radius: 10px;
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.tourn-card.is-live {
  border-color: #81b64c;
  box-shadow: 0 0 0 1px rgba(129, 182, 76, 0.25);
}

.tourn-card.is-finished {
  border-color: #4b4844;
}

.tourn-card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.status-pill {
  font-size: 11.5px;
  font-weight: 800;
  padding: 3px 9px;
  border-radius: 999px;
  background: #1b1917;
}

.status-pill.live {
  color: #f87171;
  border: 1px solid rgba(248, 113, 113, 0.35);
}

.status-pill.upcoming {
  color: #a3e635;
  border: 1px solid rgba(163, 230, 53, 0.35);
}

.status-pill.finished {
  color: #fbbf24;
  border: 1px solid rgba(251, 191, 36, 0.35);
}

.time-pill {
  background: #312e2b;
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  padding: 3px 9px;
  border-radius: 5px;
}

.tourn-title {
  margin: 0;
  font-size: 18px;
  font-weight: 900;
  color: #ffffff;
  cursor: pointer;
}

.tourn-title:hover {
  color: #81b64c;
}

.tourn-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
  background: #1d1b19;
  border-radius: 7px;
  padding: 10px 12px;
}

.meta-item {
  display: flex;
  flex-direction: column;
}

.meta-item span {
  font-size: 11px;
  color: #8c8a87;
}

.meta-item strong {
  font-size: 13px;
  color: #ffffff;
}

.podium-preview-box,
.live-pairings-preview {
  background: #1c1a18;
  border: 1px solid #312e2b;
  border-radius: 7px;
  padding: 9px 12px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.podium-title,
.pairings-head {
  font-size: 11.5px;
  font-weight: 800;
  color: #fbbf24;
}

.podium-row,
.pairing-line {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
}

.vs-tag {
  margin: 0 auto;
  font-size: 11px;
  color: #989795;
  font-weight: 700;
}

.player-nick-link {
  background: transparent;
  border: none;
  padding: 0;
  color: #ffffff;
  font-weight: 700;
  cursor: pointer;
}

.player-nick-link:hover {
  text-decoration: underline;
  color: #81b64c;
}

.player-elo-muted {
  color: #8c8a87;
  font-size: 11.5px;
}

.player-pts {
  margin-left: auto;
  color: #81b64c;
}

.tourn-card-footer {
  display: flex;
  gap: 8px;
  margin-top: auto;
}

.btn-details {
  background: #312e2b;
  border: 1px solid #45423e;
  color: #e5e7eb;
  border-radius: 6px;
  padding: 8px 12px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.btn-details:hover {
  background: #3d3935;
}

.btn-join,
.btn-play-now {
  flex: 1;
  background: #81b64c;
  border: none;
  color: #ffffff;
  border-radius: 6px;
  padding: 8px 12px;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
}

.btn-join:hover,
.btn-play-now:hover {
  background: #95bb4a;
}

.btn-leave {
  flex: 1;
  background: rgba(129, 182, 76, 0.16);
  border: 1px solid #81b64c;
  color: #d9f99d;
  border-radius: 6px;
  padding: 8px 12px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.admin-tourn-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  border-top: 1px dashed #3a3733;
  padding-top: 8px;
}

.admin-tourn-controls button {
  background: #1c1a18;
  border: 1px solid #3c3a37;
  color: #cfcdc9;
  font-size: 12px;
  font-weight: 700;
  padding: 5px 10px;
  border-radius: 5px;
  cursor: pointer;
}

.admin-tourn-controls button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.admin-tourn-controls button.btn-start-tourn {
  background: rgba(129, 182, 76, 0.2);
  border-color: #81b64c;
  color: #d9f99d;
}

.admin-tourn-controls button.btn-finish-tourn {
  background: rgba(251, 191, 36, 0.15);
  border-color: #f59e0b;
  color: #fde68a;
}

.admin-tourn-controls button.danger {
  color: #f87171;
  margin-left: auto;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 3500;
  padding: 16px;
}

.modal-box {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 10px;
  width: 100%;
  max-width: 540px;
  max-height: 90vh;
  overflow-y: auto;
  padding: 18px 20px;
  color: #ffffff;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.modal-box.modal-wide {
  max-width: 780px;
}

.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.modal-head h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 900;
}

.modal-head small {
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

.winners-podium-banner {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}

.podium-card {
  background: #1b1917;
  border: 1px solid #3c3a37;
  border-radius: 8px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 4px;
}

.podium-card.place-1 {
  border-color: #fbbf24;
  background: rgba(251, 191, 36, 0.1);
}

.podium-card.place-2 {
  border-color: #9ca3af;
}

.podium-card.place-3 {
  border-color: #b45309;
}

.podium-medal {
  font-size: 13px;
  font-weight: 900;
}

.standings-table-wrap {
  overflow-x: auto;
}

.standings-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}

.standings-table th,
.standings-table td {
  padding: 8px 8px;
  text-align: left;
  border-bottom: 1px solid #33302c;
  white-space: nowrap;
}

.standings-table th {
  color: #989795;
  font-size: 11px;
}

.round-cell {
  color: #cfcdc9;
  font-family: monospace;
}

.total-pts {
  color: #81b64c;
  font-size: 14px;
}

.rounds-breakdown {
  display: flex;
  flex-direction: column;
  gap: 10px;
  border-top: 1px solid #363431;
  padding-top: 12px;
}

.rounds-breakdown h4 {
  margin: 0;
  font-size: 14px;
  color: #ffffff;
}

.round-block {
  background: #1b1917;
  border: 1px solid #312e2b;
  border-radius: 7px;
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.round-block-title {
  font-size: 12px;
  font-weight: 800;
  color: #81b64c;
}

.round-match-row {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12.5px;
}

.match-score-pill {
  background: #2b2926;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 11.5px;
  font-weight: 700;
}

.btn-mini-play {
  margin-left: auto;
  background: #81b64c;
  border: none;
  color: #ffffff;
  border-radius: 4px;
  padding: 3px 10px;
  font-size: 11.5px;
  font-weight: 800;
  cursor: pointer;
}

.create-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.create-form label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12.5px;
  font-weight: 700;
  color: #cfcdc9;
}

.create-form input,
.create-form select {
  background: #181715;
  border: 1px solid #3c3a37;
  border-radius: 6px;
  padding: 8px 10px;
  color: #ffffff;
  font-size: 13.5px;
  outline: none;
}

.form-row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.form-error {
  color: #f87171;
  font-size: 12.5px;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

@media (max-width: 820px) {
  .tourn-cards-grid {
    grid-template-columns: 1fr;
  }
  .winners-podium-banner {
    grid-template-columns: 1fr;
  }
}
</style>