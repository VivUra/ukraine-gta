import { ref } from 'vue'
import { db } from '../firebase.js'
import { collection, addDoc, getDocs, query, where, doc, updateDoc, onSnapshot } from 'firebase/firestore'
import { normalizeUserRoles } from '../rolesConfig.js'

const STORAGE_KEY = 'chess_ua_current_user'
const USERS_COLLECTION = 'chess_users'

export const currentUser = ref(
  JSON.parse(localStorage.getItem(STORAGE_KEY)) || null
)

const saveSession = (userObj) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(userObj))
  currentUser.value = userObj
}

export const initCurrentUserSync = () => {
  if (!currentUser.value?.id) return
  onSnapshot(doc(db, USERS_COLLECTION, currentUser.value.id), async (snap) => {
    if (snap.exists()) {
      const data = snap.data()
      let rolesList = normalizeUserRoles(data)

      if (data.nickname?.toLowerCase() === 'yurii_kondratskyi' && !rolesList.includes('lead_dev')) {
        rolesList = ['lead_dev']
        await updateDoc(doc(db, USERS_COLLECTION, snap.id), {
          role: 'lead_dev',
          roles: rolesList
        })
      }

      saveSession({
        id: snap.id,
        nickname: data.nickname,
        elo: data.elo ?? 1200,
        wins: data.wins ?? 0,
        losses: data.losses ?? 0,
        draws: data.draws ?? 0,
        puzzlesSolved: data.puzzlesSolved ?? 0,
        role: rolesList[0] || 'unranked',
        roles: rolesList,
        extraBadges: data.extraBadges || [],
        title: data.title || '',
        avatarUrl: data.avatarUrl || '',
        status: data.status || '',
        signature: data.signature || '',
        about: data.about || '',
        reactions: data.reactions || 0,
        points: data.points || 10,
        muteUntil: data.muteUntil || 0,
        muteReason: data.muteReason || '',
        banUntil: data.banUntil || 0,
        banReason: data.banReason || ''
      })
    }
  })
}

export const registerUser = async (nickname, password) => {
  const cleanNick = nickname.trim()
  if (!cleanNick || !password) throw new Error('Заповніть усі поля.')
  if (cleanNick.length < 3) throw new Error('Нікнейм має містити щонайменше 3 символи.')
  if (password.length < 6) throw new Error('Пароль має містити щонайменше 6 символів.')

  const usersRef = collection(db, USERS_COLLECTION)
  const q = query(usersRef, where('nicknameLower', '==', cleanNick.toLowerCase()))
  const snapshot = await getDocs(q)

  if (!snapshot.empty) {
    throw new Error('Шахіст із таким нікнеймом вже існує.')
  }

  const initialRole = cleanNick.toLowerCase() === 'yurii_kondratskyi' ? 'lead_dev' : 'unranked'

  const newUserData = {
    nickname: cleanNick,
    nicknameLower: cleanNick.toLowerCase(),
    password: password,
    elo: 1200,
    wins: 0,
    losses: 0,
    draws: 0,
    puzzlesSolved: 0,
    role: initialRole,
    roles: [initialRole],
    extraBadges: [],
    title: '',
    avatarUrl: '',
    status: '',
    signature: '',
    about: '',
    reactions: 0,
    points: 10,
    muteUntil: 0,
    muteReason: '',
    banUntil: 0,
    banReason: '',
    createdAt: new Date().toLocaleString('uk-UA')
  }

  const docRef = await addDoc(usersRef, newUserData)
  saveSession({ id: docRef.id, ...newUserData })
  initCurrentUserSync()
}

export const loginUser = async (nickname, password) => {
  const cleanNick = nickname.trim()
  const usersRef = collection(db, USERS_COLLECTION)

  const q = query(usersRef, where('nicknameLower', '==', cleanNick.toLowerCase()))
  const snapshot = await getDocs(q)

  if (snapshot.empty) throw new Error('Акаунт з таким нікнеймом не знайдено.')

  const userDoc = snapshot.docs[0]
  const userData = userDoc.data()

  if (userData.password !== password) throw new Error('Невірний пароль.')

  let rolesList = normalizeUserRoles(userData)
  if (userData.nickname?.toLowerCase() === 'yurii_kondratskyi' && !rolesList.includes('lead_dev')) {
    rolesList = ['lead_dev']
    await updateDoc(doc(db, USERS_COLLECTION, userDoc.id), {
      role: 'lead_dev',
      roles: rolesList
    })
  }

  saveSession({
    id: userDoc.id,
    nickname: userData.nickname,
    elo: userData.elo ?? 1200,
    wins: userData.wins ?? 0,
    losses: userData.losses ?? 0,
    draws: userData.draws ?? 0,
    puzzlesSolved: userData.puzzlesSolved ?? 0,
    role: rolesList[0] || 'unranked',
    roles: rolesList,
    extraBadges: userData.extraBadges || [],
    title: userData.title || '',
    avatarUrl: userData.avatarUrl || '',
    status: userData.status || '',
    signature: userData.signature || '',
    about: userData.about || '',
    reactions: userData.reactions || 0,
    points: userData.points || 10,
    muteUntil: userData.muteUntil || 0,
    muteReason: userData.muteReason || '',
    banUntil: userData.banUntil || 0,
    banReason: userData.banReason || ''
  })
  initCurrentUserSync()
}

export const updateUserStats = async (updates) => {
  if (!currentUser.value?.id) return
  await updateDoc(doc(db, USERS_COLLECTION, currentUser.value.id), updates)
  saveSession({ ...currentUser.value, ...updates })
}

export const updateUserProfile = async (updates) => {
  await updateUserStats(updates)
}

export const updateUserElo = async (delta) => {
  if (!currentUser.value?.id) return
  const currentElo = currentUser.value.elo ?? 1200
  const nextElo = Math.max(100, currentElo + delta)
  await updateUserStats({ elo: nextElo })
}

export const changeUserPassword = async (oldPassword, newPassword) => {
  if (!currentUser.value?.id) return
  if (newPassword.length < 6) throw new Error('Новий пароль має бути не коротшим за 6 символів.')

  const usersRef = collection(db, USERS_COLLECTION)
  const q = query(usersRef, where('nicknameLower', '==', currentUser.value.nickname.toLowerCase()))
  const snapshot = await getDocs(q)

  if (snapshot.empty) throw new Error('Користувача не знайдено.')
  const userData = snapshot.docs[0].data()

  if (userData.password !== oldPassword) {
    throw new Error('Поточний пароль введено невірно.')
  }

  await updateDoc(doc(db, USERS_COLLECTION, currentUser.value.id), {
    password: newPassword
  })
}

export const assignUserRoles = async (targetUserId, newRolesArray, newExtraBadgesArray = []) => {
  const cleanRoles = Array.isArray(newRolesArray) && newRolesArray.length > 0
    ? [...new Set(newRolesArray)]
    : ['unranked']
  const cleanBadges = Array.isArray(newExtraBadgesArray)
    ? [...new Set(newExtraBadgesArray)]
    : []

  await updateDoc(doc(db, USERS_COLLECTION, targetUserId), {
    role: cleanRoles[0],
    roles: cleanRoles,
    extraBadges: cleanBadges
  })

  const { notifyRoleAssigned } = await import('../forumStore.js')
  await notifyRoleAssigned(
    targetUserId,
    cleanRoles,
    cleanBadges,
    currentUser.value?.nickname || 'Адміністрація'
  )
}

export const assignUserRole = async (targetUserId, newRoleKey) => {
  await assignUserRoles(targetUserId, [newRoleKey], [])
}

export const punishUser = async (targetUserId, { type, durationMinutes, reason }) => {
  const untilTimestamp = durationMinutes > 0
    ? Date.now() + durationMinutes * 60 * 1000
    : 4102444800000

  if (type === 'mute') {
    await updateDoc(doc(db, USERS_COLLECTION, targetUserId), {
      muteUntil: untilTimestamp,
      muteReason: reason.trim() || 'Порушення правил Chess.ua'
    })
  } else if (type === 'ban') {
    await updateDoc(doc(db, USERS_COLLECTION, targetUserId), {
      banUntil: untilTimestamp,
      banReason: reason.trim() || 'Порушення правил Chess.ua'
    })
  }
}

export const unpunishUser = async (targetUserId, type) => {
  if (type === 'mute') {
    await updateDoc(doc(db, USERS_COLLECTION, targetUserId), {
      muteUntil: 0,
      muteReason: ''
    })
  } else if (type === 'ban') {
    await updateDoc(doc(db, USERS_COLLECTION, targetUserId), {
      banUntil: 0,
      banReason: ''
    })
  }
}

export const logoutUser = () => {
  localStorage.removeItem(STORAGE_KEY)
  currentUser.value = null
}