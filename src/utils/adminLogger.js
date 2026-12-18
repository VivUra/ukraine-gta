import {
    collection,
    addDoc,
    getDocs,
    deleteDoc,
    doc,
    query,
    orderBy,
    limit,
    where
  } from 'firebase/firestore'
  import { db } from '../firebase' // перевір шлях до твого файлу ініціалізації Firebase
  
  const LOGS_COLLECTION = 'admin_logs'
  const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000
  
  /**
   * Автоматичне очищення логів, старших за 30 днів (працює без TTL у Firebase Console)
   */
  export async function cleanupOldLogs() {
    try {
      const cutoff = Date.now() - THIRTY_DAYS_MS
      const oldQuery = query(
        collection(db, LOGS_COLLECTION),
        where('createdAtMs', '<', cutoff)
      )
      const oldSnap = await getDocs(oldQuery)
  
      const deletions = oldSnap.docs.map((d) =>
        deleteDoc(doc(db, LOGS_COLLECTION, d.id)).catch(() => {})
      )
      await Promise.all(deletions)
    } catch (err) {
      console.error('Помилка очищення старих логів:', err)
    }
  }
  
  /**
   * Запис дії адміністрації
   * actionType: 'role' | 'punishment' | 'tournament' | 'broadcast'
   */
  export async function logAdminAction({
    actionType,
    actorNickname,
    actorRole = '',
    target = '',
    details = ''
  }) {
    try {
      const now = Date.now()
  
      await addDoc(collection(db, LOGS_COLLECTION), {
        actionType,
        actorNickname: actorNickname || 'Невідомий адмін',
        actorRole,
        target,
        details,
        createdAtMs: now
      })
  
      // Паралельно у фоні прибираємо старі логи (>30 днів)
      cleanupOldLogs()
    } catch (err) {
      console.error('Помилка запису логу:', err)
    }
  }
  
  /**
   * Завантаження логів за останні 30 днів
   */
  export async function fetchAdminLogs(maxCount = 200) {
    await cleanupOldLogs()
  
    const q = query(
      collection(db, LOGS_COLLECTION),
      orderBy('createdAtMs', 'desc'),
      limit(maxCount)
    )
  
    const snapshot = await getDocs(q)
    return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
  }