import { ref } from 'vue'
import { db } from './firebase.js'
import {
  collection,
  addDoc,
  getDocs,
  deleteDoc,
  doc,
  updateDoc,
  increment,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  arrayUnion
} from 'firebase/firestore'
import { getRoleInfo, getExtraBadgeInfo } from './rolesConfig.js'

const USERS_COLLECTION = 'chess_users'

export const REACTION_TYPES = [
  { id: 'like', emoji: '👍', label: 'Лайк' },
  { id: 'love', emoji: '❤️', label: 'Любов' },
  { id: 'haha', emoji: '😂', label: 'Сміх' },
  { id: 'wow', emoji: '😮', label: 'Здивування' },
  { id: 'sad', emoji: '😢', label: 'Сум' }
]

export const forumNodes = ref([])
export const forumTopics = ref([])
export const forumReplies = ref([])
export const profilePosts = ref([])
export const allNotifications = ref([])
export const allConversations = ref([])
export const allConversationMessages = ref([])
export const allClubs = ref([])
export const allUsersList = ref([])
export const usersByNick = ref({})
export const isForumLoading = ref(true)

let listenersInitialized = false

export const initForumListeners = () => {
  if (listenersInitialized) return
  listenersInitialized = true

  onSnapshot(collection(db, USERS_COLLECTION), (snapshot) => {
    const map = {}
    const list = []
    snapshot.docs.forEach((d) => {
      const data = { id: d.id, ...d.data() }
      list.push(data)
      if (data.nickname) {
        map[data.nickname.toLowerCase()] = data
      }
    })
    allUsersList.value = list
    usersByNick.value = map
  })

  const nodesQuery = query(collection(db, 'nodes'), orderBy('order', 'asc'))
  onSnapshot(nodesQuery, (snapshot) => {
    forumNodes.value = snapshot.docs.map((d) => ({
      id: d.id,
      ...d.data()
    }))
    isForumLoading.value = false
  })

  const topicsQuery = query(collection(db, 'topics'), orderBy('createdAt', 'desc'))
  onSnapshot(topicsQuery, (snapshot) => {
    forumTopics.value = snapshot.docs.map((d) => ({
      id: d.id,
      ...d.data()
    }))
  })

  const repliesQuery = query(collection(db, 'replies'), orderBy('createdAt', 'asc'))
  onSnapshot(repliesQuery, (snapshot) => {
    forumReplies.value = snapshot.docs.map((d) => ({
      id: d.id,
      ...d.data()
    }))
  })

  const profilePostsQuery = query(collection(db, 'profile_posts'), orderBy('createdAt', 'desc'))
  onSnapshot(profilePostsQuery, (snapshot) => {
    profilePosts.value = snapshot.docs.map((d) => ({
      id: d.id,
      ...d.data()
    }))
  })

  const notifQuery = query(collection(db, 'notifications'), orderBy('createdAt', 'desc'))
  onSnapshot(notifQuery, (snapshot) => {
    allNotifications.value = snapshot.docs.map((d) => ({
      id: d.id,
      ...d.data()
    }))
  })

  const convQuery = query(collection(db, 'conversations'), orderBy('updatedAt', 'desc'))
  onSnapshot(convQuery, (snapshot) => {
    allConversations.value = snapshot.docs.map((d) => ({
      id: d.id,
      ...d.data()
    }))
  })

  const convMsgsQuery = query(collection(db, 'conversation_messages'), orderBy('createdAt', 'asc'))
  onSnapshot(convMsgsQuery, (snapshot) => {
    allConversationMessages.value = snapshot.docs.map((d) => ({
      id: d.id,
      ...d.data()
    }))
  })

  const clubsQuery = query(collection(db, 'clubs'), orderBy('createdAt', 'desc'))
  onSnapshot(clubsQuery, (snapshot) => {
    allClubs.value = snapshot.docs.map((d) => ({
      id: d.id,
      ...d.data()
    }))
  })
}

// ==========================================
// СИСТЕМА СПОВІЩЕНЬ (NOTIFICATIONS)
// ==========================================
export const sendNotification = async ({
  targetNickLower,
  actorNickname,
  actorAvatar = '',
  type = 'reply',
  text,
  topicId = '',
  profileNick = ''
}) => {
  if (!targetNickLower) return
  if (actorNickname && targetNickLower === actorNickname.toLowerCase()) return

  await addDoc(collection(db, 'notifications'), {
    targetNickLower: targetNickLower.toLowerCase(),
    actorNickname: actorNickname || 'Система Chess.ua',
    actorAvatar,
    type,
    text,
    topicId,
    profileNick,
    isRead: false,
    dateText: new Date().toLocaleString('uk-UA', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    }),
    createdAt: serverTimestamp()
  })
}

export const markNotificationRead = async (notifId) => {
  if (!notifId) return
  await updateDoc(doc(db, 'notifications', notifId), { isRead: true })
}

export const markAllNotificationsRead = async (nickLower) => {
  if (!nickLower) return
  const unread = allNotifications.value.filter(
    (n) => n.targetNickLower === nickLower.toLowerCase() && !n.isRead
  )
  await Promise.all(
    unread.map((n) => updateDoc(doc(db, 'notifications', n.id), { isRead: true }))
  )
}

export const sendBroadcastNotification = async ({
  actorNickname,
  actorAvatar = '',
  text
}) => {
  const cleanText = (text || '').trim()
  if (!cleanText) throw new Error('Введіть текст повідомлення для розсилки.')

  const usersSnap = await getDocs(collection(db, USERS_COLLECTION))
  const uniqueNicks = new Set()

  usersSnap.forEach((docSnap) => {
    const data = docSnap.data()
    const nickLower = data?.nicknameLower || data?.nickname?.toLowerCase()
    if (nickLower) uniqueNicks.add(nickLower)
  })

  const dateText = new Date().toLocaleString('uk-UA', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  })

  const promises = Array.from(uniqueNicks).map((targetNickLower) =>
    addDoc(collection(db, 'notifications'), {
      targetNickLower,
      actorNickname: actorNickname || 'Адміністрація Chess.ua',
      actorAvatar,
      type: 'broadcast',
      text: `📢 ${cleanText}`,
      topicId: '',
      profileNick: '',
      isRead: false,
      dateText,
      createdAt: serverTimestamp()
    })
  )

  await Promise.all(promises)
  return uniqueNicks.size
}

// ==========================================
// РЕАКЦІЇ ПІД ДОПИСАМИ (ЕМОДЗІ + ЛІЧИЛЬНИК)
// ==========================================
export const togglePostReaction = async ({
  collectionName,
  itemId,
  reactionId = 'like',
  actorNickname,
  actorAvatar = ''
}) => {
  if (!itemId || !actorNickname) return

  const sourceList = collectionName === 'topics' ? forumTopics.value : forumReplies.value
  const targetItem = sourceList.find((x) => x.id === itemId)
  if (!targetItem) return

  const authorNick = targetItem.author || ''
  if (authorNick.toLowerCase() === actorNickname.toLowerCase()) return

  const currentReactions = Array.isArray(targetItem.reactions) ? [...targetItem.reactions] : []
  const actorLower = actorNickname.toLowerCase()
  const existingIdx = currentReactions.findIndex((r) => r.nickLower === actorLower)

  let delta = 0
  let shouldNotify = false

  if (existingIdx !== -1) {
    if (currentReactions[existingIdx].type === reactionId) {
      currentReactions.splice(existingIdx, 1)
      delta = -1
    } else {
      currentReactions[existingIdx] = {
        nick: actorNickname,
        nickLower: actorLower,
        type: reactionId
      }
      delta = 0
    }
  } else {
    currentReactions.push({
      nick: actorNickname,
      nickLower: actorLower,
      type: reactionId
    })
    delta = 1
    shouldNotify = true
  }

  await updateDoc(doc(db, collectionName, itemId), {
    reactions: currentReactions
  })

  if (delta !== 0 && authorNick) {
    const authorUser = usersByNick.value[authorNick.toLowerCase()]
    if (authorUser?.id) {
      const nextCount = Math.max(0, (Number(authorUser.reactions) || 0) + delta)
      await updateDoc(doc(db, USERS_COLLECTION, authorUser.id), {
        reactions: nextCount
      })
    }
  }

  if (shouldNotify && authorNick) {
    const rMeta = REACTION_TYPES.find((r) => r.id === reactionId) || REACTION_TYPES[0]
    const topicId = collectionName === 'topics' ? targetItem.id : targetItem.topicId
    const parentTopic = forumTopics.value.find((t) => t.id === topicId)
    await sendNotification({
      targetNickLower: authorNick.toLowerCase(),
      actorNickname,
      actorAvatar,
      type: 'reaction',
      text: `${actorNickname} відреагував(ла) ${rMeta.emoji} (${rMeta.label}) на ваш допис у темі «${parentTopic?.title || 'Форум'}»`,
      topicId: topicId || ''
    })
  }
}

// ==========================================
// ОСОБИСТІ ПОВІДОМЛЕННЯ (ПРИВАТНІ БЕСІДИ)
// ==========================================
export const createConversation = async ({
  title,
  creatorNickname,
  creatorAvatar = '',
  participantNicknames = [],
  firstMessage
}) => {
  const cleanTitle = title.trim()
  if (!cleanTitle || !firstMessage.trim()) {
    throw new Error('Заповніть тему бесіди та текст повідомлення.')
  }

  const lowerSet = new Set([creatorNickname.toLowerCase()])
  const displayNames = [creatorNickname]

  for (const rawNick of participantNicknames) {
    const clean = rawNick.trim()
    if (!clean) continue
    const lower = clean.toLowerCase()
    const foundUser = usersByNick.value[lower]
    if (!foundUser) {
      throw new Error(`Шахіста «${clean}» не знайдено на платформі.`)
    }
    if (!lowerSet.has(lower)) {
      lowerSet.add(lower)
      displayNames.push(foundUser.nickname)
    }
  }

  if (lowerSet.size < 2) {
    throw new Error('Вкажіть хоча б одного співрозмовника.')
  }

  const nowStr = new Date().toLocaleString('uk-UA', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })

  const convRef = await addDoc(collection(db, 'conversations'), {
    title: cleanTitle,
    creator: creatorNickname,
    participantsLower: Array.from(lowerSet),
    participantsNames: displayNames,
    unreadBy: Array.from(lowerSet).filter((n) => n !== creatorNickname.toLowerCase()),
    lastMessagePreview: firstMessage.trim().replace(/\[\/?[A-Z0-9=#'"\s-]+\]/gi, '').slice(0, 90),
    lastSender: creatorNickname,
    dateText: nowStr,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  })

  await addDoc(collection(db, 'conversation_messages'), {
    conversationId: convRef.id,
    author: creatorNickname,
    authorAvatar: creatorAvatar,
    content: firstMessage.trim(),
    dateText: nowStr,
    createdAt: serverTimestamp()
  })

  return convRef.id
}

export const sendConversationMessage = async ({
  conversationId,
  authorNickname,
  authorAvatar = '',
  content
}) => {
  if (!conversationId || !content.trim()) return
  const conv = allConversations.value.find((c) => c.id === conversationId)
  if (!conv) return

  const nowStr = new Date().toLocaleString('uk-UA', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })

  await addDoc(collection(db, 'conversation_messages'), {
    conversationId,
    author: authorNickname,
    authorAvatar,
    content: content.trim(),
    dateText: nowStr,
    createdAt: serverTimestamp()
  })

  const others = (conv.participantsLower || []).filter(
    (n) => n !== authorNickname.toLowerCase()
  )

  await updateDoc(doc(db, 'conversations', conversationId), {
    unreadBy: others,
    lastMessagePreview: content.trim().replace(/\[\/?[A-Z0-9=#'"\s-]+\]/gi, '').slice(0, 90),
    lastSender: authorNickname,
    dateText: nowStr,
    updatedAt: serverTimestamp()
  })
}

export const markConversationRead = async (conversationId, userNickLower) => {
  const conv = allConversations.value.find((c) => c.id === conversationId)
  if (!conv || !userNickLower) return
  const lower = userNickLower.toLowerCase()
  if (!Array.isArray(conv.unreadBy) || !conv.unreadBy.includes(lower)) return

  await updateDoc(doc(db, 'conversations', conversationId), {
    unreadBy: conv.unreadBy.filter((n) => n !== lower)
  })
}

export const addParticipantToConversation = async (conversationId, newNickname) => {
  const clean = newNickname.trim()
  if (!clean) throw new Error('Введіть нікнейм шахіста.')
  const foundUser = usersByNick.value[clean.toLowerCase()]
  if (!foundUser) throw new Error(`Шахіста «${clean}» не знайдено.`)

  const conv = allConversations.value.find((c) => c.id === conversationId)
  if (!conv) return

  const lower = foundUser.nickname.toLowerCase()
  if ((conv.participantsLower || []).includes(lower)) {
    throw new Error('Цей шахіст вже є учасником бесіди.')
  }

  await updateDoc(doc(db, 'conversations', conversationId), {
    participantsLower: arrayUnion(lower),
    participantsNames: arrayUnion(foundUser.nickname),
    unreadBy: arrayUnion(lower)
  })
}

// ==========================================
// РОЗДІЛИ, ТЕМИ, РОЛІ ТА ПРОФІЛІ
// ==========================================
export const createNode = async ({
  title,
  description = '',
  parentId = null,
  allowSubforums = true,
  minSubforumLevel = 8,
  allowTopics = true,
  minTopicLevel = 1
}) => {
  const cleanTitle = title.trim()
  if (!cleanTitle) throw new Error('Введіть назву.')

  await addDoc(collection(db, 'nodes'), {
    title: cleanTitle,
    description: (description || '').trim(),
    parentId: parentId,
    allowSubforums: Boolean(allowSubforums),
    minSubforumLevel: Number(minSubforumLevel) || 8,
    allowTopics: Boolean(allowTopics),
    minTopicLevel: Number(minTopicLevel) || 1,
    order: Date.now(),
    createdAt: serverTimestamp()
  })
}

export const updateNode = async (nodeId, payload) => {
  if (!nodeId) return
  await updateDoc(doc(db, 'nodes', nodeId), {
    title: payload.title.trim(),
    description: (payload.description || '').trim(),
    allowSubforums: Boolean(payload.allowSubforums),
    minSubforumLevel: Number(payload.minSubforumLevel) || 8,
    allowTopics: Boolean(payload.allowTopics),
    minTopicLevel: Number(payload.minTopicLevel) || 1
  })
}

export const deleteNode = async (nodeId) => {
  await deleteDoc(doc(db, 'nodes', nodeId))
}

export const updateUserExtraBadges = async (userId, badgesArray, actorNickname = 'Адміністрація') => {
  if (!userId) return
  const cleanArr = Array.isArray(badgesArray) ? badgesArray : []
  await updateDoc(doc(db, USERS_COLLECTION, userId), {
    extraBadges: cleanArr
  })

  const targetUser = allUsersList.value.find((u) => u.id === userId)
  if (targetUser && cleanArr.length > 0) {
    const lastBadge = getExtraBadgeInfo(cleanArr[cleanArr.length - 1])
    if (lastBadge) {
      await sendNotification({
        targetNickLower: targetUser.nickname.toLowerCase(),
        actorNickname,
        type: 'role',
        text: `Вам видано почесне звання «${lastBadge.label}»`,
        profileNick: targetUser.nickname
      })
    }
  }
}

export const updateUserBanner = async (userId, bannerUrl) => {
  if (!userId) return
  await updateDoc(doc(db, USERS_COLLECTION, userId), {
    bannerUrl: (bannerUrl || '').trim()
  })
}

export const createProfilePost = async ({
  targetNickLower,
  authorNickname,
  authorAvatar = '',
  authorRole = 'player',
  content
}) => {
  if (!content.trim()) return
  await addDoc(collection(db, 'profile_posts'), {
    targetNickLower,
    author: authorNickname,
    authorAvatar,
    authorRole,
    content: content.trim(),
    comments: [],
    likes: [],
    dateText: new Date().toLocaleString('uk-UA', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }),
    createdAt: serverTimestamp()
  })

  await sendNotification({
    targetNickLower,
    actorNickname: authorNickname,
    actorAvatar: authorAvatar,
    type: 'wall',
    text: `${authorNickname} залишив(ла) запис на стіні вашого профілю`,
    profileNick: targetNickLower
  })
}

export const addProfilePostComment = async (postId, { authorNickname, authorAvatar = '', text }) => {
  if (!postId || !text.trim()) return
  await updateDoc(doc(db, 'profile_posts', postId), {
    comments: arrayUnion({
      id: Date.now().toString(),
      author: authorNickname,
      authorAvatar,
      text: text.trim(),
      dateText: new Date().toLocaleString('uk-UA', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    })
  })
}

export const deleteProfilePost = async (postId) => {
  await deleteDoc(doc(db, 'profile_posts', postId))
}

export const createTopic = async ({
  nodeId,
  title,
  content,
  prefix,
  authorNickname,
  authorRole,
  authorAvatar = '',
  isLocked = false,
  isPinned = false
}) => {
  if (!title.trim() || !content.trim()) {
    throw new Error('Заповніть заголовок та текст теми.')
  }

  await addDoc(collection(db, 'topics'), {
    nodeId,
    title: title.trim(),
    content: content.trim(),
    prefix: prefix || '',
    author: authorNickname,
    authorAvatar: authorAvatar,
    authorRole: authorRole || 'player',
    isLocked: isLocked,
    isPinned: isPinned,
    reactions: [],
    views: 1,
    dateText: new Date().toLocaleString('uk-UA', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }),
    createdAt: serverTimestamp()
  })
}

export const updateTopic = async (topicId, updates, actorNickname = '') => {
  const prevTopic = forumTopics.value.find((t) => t.id === topicId)
  await updateDoc(doc(db, 'topics', topicId), updates)

  if (
    prevTopic &&
    updates.prefix !== undefined &&
    updates.prefix !== prevTopic.prefix &&
    prevTopic.author
  ) {
    const statusLabel = updates.prefix || 'Без тегу'
    await sendNotification({
      targetNickLower: prevTopic.author.toLowerCase(),
      actorNickname: actorNickname || 'Адміністрація',
      type: 'status',
      text: `Статус вашої теми «${prevTopic.title}» змінено на [${statusLabel}]`,
      topicId: prevTopic.id
    })
  }
}

export const incrementTopicViews = async (topicId) => {
  try {
    await updateDoc(doc(db, 'topics', topicId), {
      views: increment(1)
    })
  } catch (e) {}
}

export const deleteTopic = async (topicId) => {
  await deleteDoc(doc(db, 'topics', topicId))
}

export const createReply = async ({
  topicId,
  content,
  authorNickname,
  authorRole,
  authorAvatar = ''
}) => {
  if (!content.trim()) throw new Error('Введіть текст повідомлення.')

  await addDoc(collection(db, 'replies'), {
    topicId,
    content: content.trim(),
    author: authorNickname,
    authorAvatar: authorAvatar,
    authorRole: authorRole || 'player',
    reactions: [],
    dateText: new Date().toLocaleString('uk-UA', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }),
    createdAt: serverTimestamp()
  })

  const parentTopic = forumTopics.value.find((t) => t.id === topicId)
  if (parentTopic && parentTopic.author) {
    await sendNotification({
      targetNickLower: parentTopic.author.toLowerCase(),
      actorNickname: authorNickname,
      actorAvatar: authorAvatar,
      type: 'reply',
      text: `${authorNickname} відповів(ла) у вашій темі «${parentTopic.title}»`,
      topicId: parentTopic.id
    })
  }
}

export const updateReply = async (replyId, newContent) => {
  if (!replyId || !newContent.trim()) return
  await updateDoc(doc(db, 'replies', replyId), {
    content: newContent.trim(),
    editedText: new Date().toLocaleString('uk-UA', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  })
}

export const deleteReply = async (replyId) => {
  await deleteDoc(doc(db, 'replies', replyId))
}

export const notifyRoleAssigned = async (
  targetUserId,
  newRolesArray,
  newBadgesArray = [],
  actorNickname = 'Адміністрація'
) => {
  const targetUser = allUsersList.value.find((u) => u.id === targetUserId)
  if (!targetUser) return
  const rolesLabels = (Array.isArray(newRolesArray) ? newRolesArray : [newRolesArray])
    .map((id) => getRoleInfo(id).label)
  const badgesLabels = (Array.isArray(newBadgesArray) ? newBadgesArray : [])
    .map((id) => getExtraBadgeInfo(id)?.label)
    .filter(Boolean)

  const combined = [...rolesLabels, ...badgesLabels].join(', ')
  await sendNotification({
    targetNickLower: targetUser.nickname.toLowerCase(),
    actorNickname,
    type: 'role',
    text: `Вам оновлено ролі та звання: ${combined}`,
    profileNick: targetUser.nickname
  })
}

export const deleteUserAccount = async (targetUserId) => {
  if (!targetUserId) throw new Error('Не вказано ID користувача.')
  await deleteDoc(doc(db, USERS_COLLECTION, targetUserId))
}

// ==========================================
// ШАХОВІ КЛУБИ (CLUBS)
// ==========================================
export const createClub = async ({
  name,
  description = '',
  emblemUrl = '',
  isPrivate = false,
  ownerNickname,
  ownerAvatar = ''
}) => {
  const cleanName = (name || '').trim()
  if (!cleanName) throw new Error('Введіть назву клубу.')
  if (!ownerNickname) throw new Error('Увійдіть в акаунт, щоб створити клуб.')

  const ownerLower = ownerNickname.toLowerCase()
  const nowStr = new Date().toLocaleString('uk-UA', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  })

  const docRef = await addDoc(collection(db, 'clubs'), {
    name: cleanName,
    description: (description || '').trim(),
    emblemUrl: (emblemUrl || '').trim(),
    isPrivate: Boolean(isPrivate),
    owner: ownerNickname,
    ownerLower,
    members: [
      {
        nickname: ownerNickname,
        nickLower: ownerLower,
        avatar: ownerAvatar,
        role: 'owner',
        joinedAt: nowStr
      }
    ],
    membersLower: [ownerLower],
    pendingRequests: [],
    messages: [],
    createdDateText: nowStr,
    createdAt: serverTimestamp()
  })

  return docRef.id
}

export const updateClubSettings = async (clubId, { name, description, emblemUrl, isPrivate }) => {
  if (!clubId) return
  const cleanName = (name || '').trim()
  if (!cleanName) throw new Error('Назва клубу не може бути порожньою.')

  await updateDoc(doc(db, 'clubs', clubId), {
    name: cleanName,
    description: (description || '').trim(),
    emblemUrl: (emblemUrl || '').trim(),
    isPrivate: Boolean(isPrivate)
  })
}

export const deleteClub = async (clubId) => {
  if (!clubId) return
  await deleteDoc(doc(db, 'clubs', clubId))
}

export const joinOrRequestClub = async (clubId, user) => {
  if (!clubId || !user?.nickname) return
  const club = allClubs.value.find((c) => c.id === clubId)
  if (!club) return

  const nickLower = user.nickname.toLowerCase()
  if ((club.membersLower || []).includes(nickLower)) return

  const nowStr = new Date().toLocaleString('uk-UA', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  })

  if (club.isPrivate) {
    const alreadyPending = (club.pendingRequests || []).some((r) => r.nickLower === nickLower)
    if (alreadyPending) return

    const nextPending = [
      ...(club.pendingRequests || []),
      {
        nickname: user.nickname,
        nickLower,
        avatar: user.avatarUrl || '',
        dateText: nowStr
      }
    ]
    await updateDoc(doc(db, 'clubs', clubId), { pendingRequests: nextPending })

    await sendNotification({
      targetNickLower: club.ownerLower,
      actorNickname: user.nickname,
      actorAvatar: user.avatarUrl || '',
      type: 'club',
      text: `${user.nickname} подав(ла) заявку на вступ до закритого клубу «${club.name}»`
    })
  } else {
    const nextMembers = [
      ...(club.members || []),
      {
        nickname: user.nickname,
        nickLower,
        avatar: user.avatarUrl || '',
        role: 'member',
        joinedAt: nowStr
      }
    ]
    await updateDoc(doc(db, 'clubs', clubId), {
      members: nextMembers,
      membersLower: arrayUnion(nickLower)
    })
  }
}

export const addMemberToClubByNick = async (clubId, targetNickname, actorNickname = '') => {
  const clean = (targetNickname || '').trim()
  if (!clean) throw new Error('Введіть нікнейм шахіста.')

  const foundUser = usersByNick.value[clean.toLowerCase()]
  if (!foundUser) throw new Error(`Шахіста «${clean}» не знайдено на платформі.`)

  const club = allClubs.value.find((c) => c.id === clubId)
  if (!club) return

  const lower = foundUser.nickname.toLowerCase()
  if ((club.membersLower || []).includes(lower)) {
    throw new Error('Цей шахіст вже є учасником клубу.')
  }

  const nowStr = new Date().toLocaleString('uk-UA', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  })

  const nextMembers = [
    ...(club.members || []),
    {
      nickname: foundUser.nickname,
      nickLower: lower,
      avatar: foundUser.avatarUrl || '',
      role: 'member',
      joinedAt: nowStr
    }
  ]
  const nextPending = (club.pendingRequests || []).filter((r) => r.nickLower !== lower)

  await updateDoc(doc(db, 'clubs', clubId), {
    members: nextMembers,
    membersLower: arrayUnion(lower),
    pendingRequests: nextPending
  })

  await sendNotification({
    targetNickLower: lower,
    actorNickname: actorNickname || club.owner,
    type: 'club',
    text: `Вас додано до шахового клубу «${club.name}»!`
  })
}

export const handleClubRequestDecision = async (clubId, targetNickLower, approve = true) => {
  const club = allClubs.value.find((c) => c.id === clubId)
  if (!club || !targetNickLower) return

  const reqItem = (club.pendingRequests || []).find((r) => r.nickLower === targetNickLower)
  const nextPending = (club.pendingRequests || []).filter((r) => r.nickLower !== targetNickLower)

  if (approve && reqItem) {
    const nowStr = new Date().toLocaleString('uk-UA', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
    const nextMembers = [
      ...(club.members || []),
      {
        nickname: reqItem.nickname,
        nickLower: reqItem.nickLower,
        avatar: reqItem.avatar || '',
        role: 'member',
        joinedAt: nowStr
      }
    ]
    await updateDoc(doc(db, 'clubs', clubId), {
      members: nextMembers,
      membersLower: arrayUnion(reqItem.nickLower),
      pendingRequests: nextPending
    })
    await sendNotification({
      targetNickLower: reqItem.nickLower,
      actorNickname: club.owner,
      type: 'club',
      text: `Вашу заявку до клубу «${club.name}» схвалено!`
    })
  } else {
    await updateDoc(doc(db, 'clubs', clubId), {
      pendingRequests: nextPending
    })
  }
}

export const removeMemberFromClub = async (clubId, targetNickLower) => {
  const club = allClubs.value.find((c) => c.id === clubId)
  if (!club || !targetNickLower || targetNickLower === club.ownerLower) return

  const nextMembers = (club.members || []).filter((m) => m.nickLower !== targetNickLower)
  const nextLower = (club.membersLower || []).filter((n) => n !== targetNickLower)

  await updateDoc(doc(db, 'clubs', clubId), {
    members: nextMembers,
    membersLower: nextLower
  })
}

export const postClubMessage = async (clubId, user, text) => {
  const clean = (text || '').trim()
  if (!clubId || !user?.nickname || !clean) return

  const club = allClubs.value.find((c) => c.id === clubId)
  if (!club) return

  const msg = {
    id: Date.now().toString(),
    author: user.nickname,
    authorAvatar: user.avatarUrl || '',
    text: clean,
    dateText: new Date().toLocaleString('uk-UA', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  await updateDoc(doc(db, 'clubs', clubId), {
    messages: [...(club.messages || []), msg]
  })
}