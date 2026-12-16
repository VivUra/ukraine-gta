import { ref } from 'vue'
import { db } from '../firebase'
import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy
} from 'firebase/firestore'

const LOCAL_KEY = 'chess_ua_fide_requests_v1'
const COL_NAME = 'chess_fide_requests'

export const fideRequests = ref([])
let isListening = false

const loadLocal = () => {
  try {
    const raw = localStorage.getItem(LOCAL_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

const saveLocal = (list) => {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(list))
  } catch {
    // Ігноруємо переповнення localStorage для великих фото
  }
}

export const initFideRequestsListener = () => {
  if (isListening) return
  isListening = true
  fideRequests.value = loadLocal()

  try {
    const q = query(collection(db, COL_NAME), orderBy('createdAt', 'desc'))
    onSnapshot(q, (snap) => {
      const items = []
      snap.forEach((d) => items.push({ id: d.id, ...d.data() }))
      fideRequests.value = items
      saveLocal(items)
    })
  } catch (err) {
    console.warn('FIDE requests Firestore listener fallback:', err)
  }
}

/**
 * Конвертує файл зображення у DataURL високої якості (до 1600px),
 * щоб без стиснення месенджерами вмістити у Firestore (< 900 KB)
 */
export const processHighResImageFile = (file) => {
  return new Promise((resolve, reject) => {
    if (!file) return resolve(null)
    if (!file.type.startsWith('image/')) {
      return reject(new Error('Підтримуються лише файли зображень (JPG, PNG, WEBP).'))
    }

    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Не вдалося прочитати файл.'))
    reader.onload = (e) => {
      const img = new Image()
      img.onerror = () => reject(new Error('Пошкоджене зображення.'))
      img.onload = () => {
        const MAX_SIDE = 1600
        let { width, height } = img
        if (width > MAX_SIDE || height > MAX_SIDE) {
          if (width > height) {
            height = Math.round((height * MAX_SIDE) / width)
            width = MAX_SIDE
          } else {
            width = Math.round((width * MAX_SIDE) / height)
            height = MAX_SIDE
          }
        }

        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, width, height)

        const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg'
        let dataUrl = canvas.toDataURL(mime, 0.92)

        // Якщо PNG занадто важкий (> 850 KB), конвертуємо в якісний JPEG 0.9
        if (dataUrl.length > 880000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.88)
        }

        resolve({
          dataUrl,
          fileName: file.name,
          resolution: `${width}×${height}`
        })
      }
      img.src = e.target.result
    }
    reader.readAsDataURL(file)
  })
}

export const submitFideRequest = async (payload) => {
  const id = `fide_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  const entry = {
    id,
    ...payload,
    status: 'pending', // pending | approved | clarification | rejected
    adminNote: '',
    assignedFideId: payload.fideId || '',
    createdAt: Date.now(),
    updatedAt: Date.now()
  }

  fideRequests.value = [entry, ...fideRequests.value]
  saveLocal(fideRequests.value)

  await setDoc(doc(db, COL_NAME, id), entry)
  return entry
}

export const updateFideRequestStatus = async (id, updates) => {
  const patch = {
    ...updates,
    updatedAt: Date.now()
  }
  fideRequests.value = fideRequests.value.map((item) =>
    item.id === id ? { ...item, ...patch } : item
  )
  saveLocal(fideRequests.value)

  await updateDoc(doc(db, COL_NAME, id), patch)
}

export const deleteFideRequest = async (id) => {
  fideRequests.value = fideRequests.value.filter((item) => item.id !== id)
  saveLocal(fideRequests.value)
  await deleteDoc(doc(db, COL_NAME, id))
}