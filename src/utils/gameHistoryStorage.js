import { collection, addDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase.js'
import { currentUser } from './storage.js'

const LOCAL_HISTORY_KEY = 'chess_ua_saved_games_v1'

export const getLocalSavedGames = () => {
  try {
    const raw = localStorage.getItem(LOCAL_HISTORY_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export const saveCompletedGame = async (gameData) => {
  const nick = currentUser.value?.nickname || gameData.playerNick || 'Гість_UA'
  const record = {
    id: gameData.id || `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    ownerNick: nick,
    category: gameData.category || 'online', // 'online' | 'bot' | 'tournament' | 'friend'
    tournamentTitle: gameData.tournamentTitle || '',
    white: gameData.white || { nick: 'Білі', elo: 1200 },
    black: gameData.black || { nick: 'Чорні', elo: 1200 },
    winner: gameData.winner || 'draw', // 'w' | 'b' | 'draw'
    winReason: gameData.winReason || '',
    timeControl: gameData.timeControl || '5+0',
    rated: gameData.rated !== false,
    history: Array.isArray(gameData.history) ? gameData.history : [],
    finalFen: gameData.finalFen || '',
    createdAtMs: gameData.createdAtMs || Date.now()
  }

  // 1. Зберігаємо локально (без дублікатів за id)
  try {
    const existing = getLocalSavedGames()
    if (!existing.some((g) => g.id === record.id)) {
      localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify([record, ...existing].slice(0, 200)))
    }
  } catch {}

  // 2. Дублюємо у Firestore для авторизованих користувачів
  if (currentUser.value?.nickname) {
    try {
      await addDoc(collection(db, 'chess_game_history'), {
        ...record,
        createdAt: serverTimestamp()
      })
    } catch {}
  }

  return record
}