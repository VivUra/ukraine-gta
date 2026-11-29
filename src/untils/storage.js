import { ref } from 'vue'
import { db } from './firebase.js'
import { collection, addDoc, getDocs, query, where, doc, updateDoc, onSnapshot } from 'firebase/firestore'

export const currentUser = ref(
  JSON.parse(localStorage.getItem('chess_current_user')) || null
)

const saveSession = (userObj) => {
  localStorage.setItem('chess_current_user', JSON.stringify(userObj))
  currentUser.value = userObj
}

export const initCurrentUserSync = () => {
  if (!currentUser.value?.id) return
  onSnapshot(doc(db, 'chess_users', currentUser.value.id), (snap) => {
    if (snap.exists()) {
      const data = snap.data()
      saveSession({
        id: snap.id,
        nickname: data.nickname,
        elo: data.elo ?? 1200,
        wins: data.wins ?? 0,
        losses: data.losses ?? 0,
        draws: data.draws ?? 0,
        puzzlesSolved: data.puzzlesSolved ?? 0
      })
    }
  })
}

export const registerUser = async (nickname, password) => {
  const cleanNick = nickname.trim()
  if (!cleanNick || !password) throw new Error('Заповніть усі поля.')
  if (cleanNick.length < 3) throw new Error('Нікнейм має містити щонайменше 3 символи.')
  if (password.length < 6) throw new Error('Пароль має містити щонайменше 6 символів.')

  const usersRef = collection(db, 'chess_users')
  const q = query(usersRef, where('nicknameLower', '==', cleanNick.toLowerCase()))
  const snapshot = await getDocs(q)

  if (!snapshot.empty) {
    throw new Error('Гравець із таким нікнеймом вже існує.')
  }

  const newUserData = {
    nickname: cleanNick,
    nicknameLower: cleanNick.toLowerCase(),
    password: password,
    elo: 1200,
    wins: 0,
    losses: 0,
    draws: 0,
    puzzlesSolved: 0,
    createdAt: new Date().toLocaleString('uk-UA')
  }

  const docRef = await addDoc(usersRef, newUserData)
  saveSession({ id: docRef.id, ...newUserData })
  initCurrentUserSync()
}

export const loginUser = async (nickname, password) => {
  const cleanNick = nickname.trim()
  const usersRef = collection(db, 'chess_users')

  const q = query(usersRef, where('nicknameLower', '==', cleanNick.toLowerCase()))
  const snapshot = await getDocs(q)

  if (snapshot.empty) throw new Error('Акаунт з таким нікнеймом не знайдено.')

  const userDoc = snapshot.docs[0]
  const userData = userDoc.data()

  if (userData.password !== password) throw new Error('Невірний пароль.')

  saveSession({
    id: userDoc.id,
    nickname: userData.nickname,
    elo: userData.elo ?? 1200,
    wins: userData.wins ?? 0,
    losses: userData.losses ?? 0,
    draws: userData.draws ?? 0,
    puzzlesSolved: userData.puzzlesSolved ?? 0
  })
  initCurrentUserSync()
}

export const updateUserStats = async (updates) => {
  if (!currentUser.value?.id) return
  await updateDoc(doc(db, 'chess_users', currentUser.value.id), updates)
  saveSession({ ...currentUser.value, ...updates })
}

export const logoutUser = () => {
  localStorage.removeItem('chess_current_user')
  currentUser.value = null
}