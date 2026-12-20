<script setup>
import { ref, computed, nextTick, onMounted, onUnmounted } from 'vue'
import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  limit,
  onSnapshot,
  setDoc,
  serverTimestamp
} from 'firebase/firestore'
import { db } from '../firebase.js'
import { currentUser } from '../utils/storage.js'
import { canAccessModeration } from '../rolesConfig.js'

const emit = defineEmits(['open-profile'])

// === ТЕКСТОВИЙ ЧАТ (Telegram-стиль) ===
const messages = ref([])
const newMessage = ref('')
const isSending = ref(false)
const messagesEndRef = ref(null)
const chatBodyRef = ref(null)

// === ГОЛОСОВИЙ КАНАЛ (Discord-стиль) ===
const voiceMembers = ref([])
const inVoiceChannel = ref(false)
const micMuted = ref(false)
const camEnabled = ref(false)
const jitsiFrameRef = ref(null)
const localVideoRef = ref(null)
let localMediaStream = null

const canModerate = computed(() => canAccessModeration(currentUser.value))
const myNickname = computed(() => currentUser.value?.nickname || '')

let unsubMessages = null
let unsubVoice = null

const scrollToBottom = async () => {
  await nextTick()
  if (chatBodyRef.value) {
    chatBodyRef.value.scrollTop = chatBodyRef.value.scrollHeight
  }
}

onMounted(() => {
  // Слухач повідомлень чату
  const qMsg = query(
    collection(db, 'chess_chat_messages'),
    orderBy('createdAtMs', 'asc'),
    limit(150)
  )
  unsubMessages = onSnapshot(qMsg, (snap) => {
    messages.value = snap.docs.map((d) => ({
      id: d.id,
      ...d.data()
    }))
    scrollToBottom()
  })

  // Слухач учасників у голосовому каналі
  unsubVoice = onSnapshot(collection(db, 'chess_voice_channel'), (snap) => {
    const now = Date.now()
    voiceMembers.value = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((m) => !m.updatedAtMs || now - m.updatedAtMs < 1000 * 60 * 60 * 4)
  })
})

onUnmounted(() => {
  if (unsubMessages) unsubMessages()
  if (unsubVoice) unsubVoice()
  if (inVoiceChannel.value) {
    leaveVoiceChannel()
  }
})

// Відправка повідомлення
const handleSendMessage = async () => {
  if (!currentUser.value) {
    window.dispatchEvent(new CustomEvent('open-chess-auth', { detail: { tab: 'login' } }))
    return
  }
  const text = newMessage.value.trim()
  if (!text || isSending.value) return

  isSending.value = true
  newMessage.value = ''
  try {
    await addDoc(collection(db, 'chess_chat_messages'), {
      text,
      authorNickname: currentUser.value.nickname,
      authorAvatar: currentUser.value.avatarUrl || '',
      authorElo: currentUser.value.elo ?? 1200,
      createdAtMs: Date.now(),
      createdAt: serverTimestamp()
    })
    scrollToBottom()
  } catch (err) {
    console.error('Помилка відправки повідомлення:', err)
    newMessage.value = text
  } finally {
    isSending.value = false
  }
}

const handleDeleteMessage = async (msg) => {
  if (!canModerate.value && msg.authorNickname !== myNickname.value) return
  try {
    await deleteDoc(doc(db, 'chess_chat_messages', msg.id))
  } catch (err) {
    console.error('Помилка видалення повідомлення:', err)
  }
}

const formatTime = (ms) => {
  if (!ms) return ''
  return new Date(ms).toLocaleTimeString('uk-UA', {
    hour: '2-digit',
    minute: '2-digit'
  })
}

// === ГОЛОСОВИЙ ТА ВІДЕО КАНАЛ ===
const syncVoiceState = async () => {
  if (!currentUser.value) return
  const docId = currentUser.value.id || currentUser.value.nickname
  await setDoc(doc(db, 'chess_voice_channel', docId), {
    nickname: currentUser.value.nickname,
    avatarUrl: currentUser.value.avatarUrl || '',
    micMuted: micMuted.value,
    camEnabled: camEnabled.value,
    updatedAtMs: Date.now()
  })
}

const stopLocalMedia = () => {
  if (localMediaStream) {
    localMediaStream.getTracks().forEach((t) => t.stop())
    localMediaStream = null
  }
  if (localVideoRef.value) {
    localVideoRef.value.srcObject = null
  }
}

const joinVoiceChannel = async () => {
  if (!currentUser.value) {
    window.dispatchEvent(new CustomEvent('open-chess-auth', { detail: { tab: 'login' } }))
    return
  }

  inVoiceChannel.value = true
  micMuted.value = false
  camEnabled.value = false

  // Запитуємо доступ до мікрофона
  try {
    localMediaStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false })
  } catch (err) {
    console.warn('Мікрофон недоступний або доступ відхилено:', err)
    micMuted.value = true
  }

  await syncVoiceState()
}

const leaveVoiceChannel = async () => {
  inVoiceChannel.value = false
  micMuted.value = false
  camEnabled.value = false
  stopLocalMedia()

  if (currentUser.value) {
    const docId = currentUser.value.id || currentUser.value.nickname
    try {
      await deleteDoc(doc(db, 'chess_voice_channel', docId))
    } catch (err) {
      console.error(err)
    }
  }
}

const toggleMic = async () => {
  micMuted.value = !micMuted.value
  if (localMediaStream) {
    localMediaStream.getAudioTracks().forEach((track) => {
      track.enabled = !micMuted.value
    })
  }
  await syncVoiceState()
}

const toggleCamera = async () => {
  if (!inVoiceChannel.value) return

  if (camEnabled.value) {
    camEnabled.value = false
    if (localMediaStream) {
      localMediaStream.getVideoTracks().forEach((t) => t.stop())
    }
    if (localVideoRef.value) {
      localVideoRef.value.srcObject = null
    }
  } else {
    try {
      const videoStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      const videoTrack = videoStream.getVideoTracks()[0]
      if (!localMediaStream) {
        localMediaStream = videoStream
      } else {
        localMediaStream.addTrack(videoTrack)
      }
      camEnabled.value = true
      await nextTick()
      if (localVideoRef.value) {
        localVideoRef.value.srcObject = localMediaStream
      }
    } catch (err) {
      alert('Не вдалося увімкнути камеру. Перевірте дозволи браузера.')
      camEnabled.value = false
    }
  }
  await syncVoiceState()
}

const jitsiRoomUrl = computed(() => {
  const displayName = encodeURIComponent(currentUser.value?.nickname || 'Гравець Chess.ua')
  return `https://meet.jit.si/ChessUA_MainVoiceChannel#userInfo.displayName="${displayName}"&config.prejoinPageEnabled=false&config.startWithAudioMuted=${micMuted.value}&config.startWithVideoMuted=${!camEnabled.value}`
})
</script>

<template>
  <div class="chat-layout">
    <!-- ЛІВА ПАНЕЛЬ: ГОЛОСОВИЙ КАНАЛ (СТИЛЬ DISCORD) -->
    <aside class="voice-sidebar">
      <div class="voice-panel-header">
        <span class="voice-badge">🔊</span>
        <div>
          <h3>Голосовий канал</h3>
          <p>Загальна кімната Chess.ua</p>
        </div>
      </div>

      <div class="voice-room-card">
        <div class="voice-room-top">
          <span class="room-dot" :class="{ online: voiceMembers.length > 0 }"></span>
          <span class="room-name">Загальний голос</span>
          <span class="room-count">{{ voiceMembers.length }}</span>
        </div>

        <div v-if="voiceMembers.length === 0" class="voice-empty">
          У каналі поки нікого немає. Станьте першим!
        </div>

        <div v-else class="voice-members-list">
          <div
            v-for="m in voiceMembers"
            :key="m.id"
            class="voice-member-row"
            @click="emit('open-profile', m.nickname)"
          >
            <div class="vm-avatar">
              <img v-if="m.avatarUrl" :src="m.avatarUrl" :alt="m.nickname" />
              <span v-else>{{ m.nickname?.charAt(0).toUpperCase() }}</span>
            </div>
            <span class="vm-nick">{{ m.nickname }}</span>
            <div class="vm-icons">
              <span v-if="m.camEnabled" title="Камера увімкнена">📹</span>
              <span v-if="m.micMuted" title="Мікрофон вимкнено">🔇</span>
              <span v-else title="Мікрофон увімкнено">🎙️</span>
            </div>
          </div>
        </div>

        <!-- Кнопка входу / виходу -->
        <button
          v-if="!inVoiceChannel"
          type="button"
          class="btn-voice-join"
          @click="joinVoiceChannel"
        >
          🔊 Приєднатися до каналу
        </button>

        <div v-else class="voice-controls-box">
          <!-- Локальне прев'ю камери -->
          <div v-if="camEnabled" class="local-cam-preview">
            <video ref="localVideoRef" autoplay muted playsinline></video>
          </div>

          <div class="voice-btns-row">
            <button
              type="button"
              class="btn-vc"
              :class="{ off: micMuted }"
              :title="micMuted ? 'Увімкнути мікрофон' : 'Вимкнути мікрофон'"
              @click="toggleMic"
            >
              {{ micMuted ? '🔇 Мікрофон вимк' : '🎙️ Мікрофон увімк' }}
            </button>

            <button
              type="button"
              class="btn-vc"
              :class="{ active: camEnabled }"
              :title="camEnabled ? 'Вимкнути камеру' : 'Увімкнути камеру'"
              @click="toggleCamera"
            >
              {{ camEnabled ? '📹 Камера увімк' : '📷 Камера вимк' }}
            </button>
          </div>

          <button type="button" class="btn-voice-leave" @click="leaveVoiceChannel">
            ✕ Вийти з каналу
          </button>
        </div>
      </div>

      <!-- Вбудований реальний аудіо/відео міст (відкривається лише коли гравець у каналі) -->
      <div v-if="inVoiceChannel" class="jitsi-mini-wrap">
        <div class="jitsi-note">Живий аудіо/відео зв'язок:</div>
        <iframe
          ref="jitsiFrameRef"
          :src="jitsiRoomUrl"
          allow="camera; microphone; fullscreen; display-capture; autoplay"
          class="jitsi-iframe"
        ></iframe>
      </div>
    </aside>

    <!-- ПРАВА ЧАСТИНА: ТЕКСТОВИЙ ЧАТ (СТИЛЬ TELEGRAM) -->
    <section class="tg-chat-panel">
      <div class="tg-chat-header">
        <div class="tg-group-ava">♟️</div>
        <div class="tg-group-info">
          <h2>Спілкування Chess.ua</h2>
          <span>Загальна група • {{ messages.length }} повідомлень</span>
        </div>
      </div>

      <div ref="chatBodyRef" class="tg-chat-body">
        <div v-if="messages.length === 0" class="tg-empty-state">
          Тут поки тихо. Напишіть перше повідомлення у групу!
        </div>

        <div
          v-for="msg in messages"
          :key="msg.id"
          class="tg-msg-row"
          :class="{ own: msg.authorNickname === myNickname }"
        >
          <div
            v-if="msg.authorNickname !== myNickname"
            class="tg-msg-ava"
            @click="emit('open-profile', msg.authorNickname)"
          >
            <img v-if="msg.authorAvatar" :src="msg.authorAvatar" :alt="msg.authorNickname" />
            <span v-else>{{ msg.authorNickname?.charAt(0).toUpperCase() || '?' }}</span>
          </div>

          <div class="tg-bubble">
            <div class="tg-bubble-top">
              <button
                v-if="msg.authorNickname !== myNickname"
                type="button"
                class="tg-author-btn"
                @click="emit('open-profile', msg.authorNickname)"
              >
                {{ msg.authorNickname }}
              </button>
              <span v-if="msg.authorNickname !== myNickname" class="tg-elo">
                ♔ {{ msg.authorElo || 1200 }}
              </span>

              <button
                v-if="canModerate || msg.authorNickname === myNickname"
                type="button"
                class="tg-del-btn"
                title="Видалити"
                @click="handleDeleteMessage(msg)"
              >
                🗑️
              </button>
            </div>

            <div class="tg-text">{{ msg.text }}</div>
            <div class="tg-time">{{ formatTime(msg.createdAtMs) }}</div>
          </div>
        </div>
        <div ref="messagesEndRef"></div>
      </div>

      <form class="tg-input-bar" @submit.prevent="handleSendMessage">
        <input
          v-model="newMessage"
          type="text"
          :placeholder="
            currentUser
              ? 'Напишіть повідомлення...'
              : 'Увійдіть в акаунт, щоб писати в чат...'
          "
          @keydown.enter.exact.prevent="handleSendMessage"
        />
        <button
          type="submit"
          class="tg-send-btn"
          :disabled="isSending || !newMessage.trim()"
        >
          ➤
        </button>
      </form>
    </section>
  </div>
</template>

<style scoped>
.chat-layout {
  display: grid;
  grid-template-columns: 300px 1fr;
  gap: 16px;
  max-width: 1200px;
  margin: 0 auto;
  padding: 20px 16px;
  height: calc(100vh - 40px);
  box-sizing: border-box;
  color: #ffffff;
}

/* === ГОЛОСОВИЙ КАНАЛ (Discord) === */
.voice-sidebar {
  background: #1d1b18;
  border: 1px solid #35322e;
  border-radius: 14px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow-y: auto;
}

.voice-panel-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-bottom: 10px;
  border-bottom: 1px solid #2e2b27;
}

.voice-badge {
  width: 38px;
  height: 38px;
  background: rgba(129, 182, 76, 0.18);
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
}

.voice-panel-header h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
}

.voice-panel-header p {
  margin: 2px 0 0;
  font-size: 11.5px;
  color: #989795;
}

.voice-room-card {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 10px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.voice-room-top {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
  font-weight: 800;
}

.room-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #6b7280;
}

.room-dot.online {
  background: #22c55e;
  box-shadow: 0 0 8px rgba(34, 197, 94, 0.7);
}

.room-count {
  margin-left: auto;
  background: #312e2b;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  color: #d6d3d1;
}

.voice-empty {
  font-size: 12px;
  color: #8b8986;
  text-align: center;
  padding: 8px 0;
}

.voice-members-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.voice-member-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 7px;
  background: #1f1d1a;
  cursor: pointer;
}

.voice-member-row:hover {
  background: #2d2a26;
}

.vm-avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: #312e2b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 800;
  color: #81b64c;
  overflow: hidden;
  flex-shrink: 0;
}

.vm-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.vm-nick {
  font-size: 12.5px;
  font-weight: 700;
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.vm-icons {
  display: flex;
  gap: 4px;
  font-size: 12px;
}

.btn-voice-join {
  width: 100%;
  background: #81b64c;
  color: #1a1917;
  border: none;
  border-radius: 8px;
  padding: 9px 12px;
  font-weight: 900;
  font-size: 13px;
  cursor: pointer;
}

.voice-controls-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.local-cam-preview {
  width: 100%;
  border-radius: 8px;
  overflow: hidden;
  background: #111;
  aspect-ratio: 16 / 9;
}

.local-cam-preview video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transform: scaleX(-1);
}

.voice-btns-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

.btn-vc {
  background: #312e2b;
  border: 1px solid #45423e;
  color: #ffffff;
  border-radius: 7px;
  padding: 7px 6px;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}

.btn-vc.off {
  background: rgba(239, 68, 68, 0.22);
  border-color: #ef4444;
  color: #fca5a5;
}

.btn-vc.active {
  background: rgba(129, 182, 76, 0.25);
  border-color: #81b64c;
  color: #d9f99d;
}

.btn-voice-leave {
  width: 100%;
  background: #dc2626;
  color: #ffffff;
  border: none;
  border-radius: 7px;
  padding: 8px;
  font-size: 12.5px;
  font-weight: 800;
  cursor: pointer;
}

.jitsi-mini-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.jitsi-note {
  font-size: 11.5px;
  color: #a3e635;
  font-weight: 700;
}

.jitsi-iframe {
  width: 100%;
  height: 220px;
  border: 1px solid #3c3a37;
  border-radius: 8px;
  background: #141312;
}

/* === ТЕКСТОВИЙ ЧАТ (Telegram) === */
.tg-chat-panel {
  background: #1d1b18;
  border: 1px solid #35322e;
  border-radius: 14px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-height: 0;
}

.tg-chat-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 18px;
  background: #24221f;
  border-bottom: 1px solid #312e2b;
}

.tg-group-ava {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: #81b64c;
  color: #1a1917;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  font-weight: 900;
}

.tg-group-info h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
}

.tg-group-info span {
  font-size: 12px;
  color: #989795;
}

.tg-chat-body {
  flex: 1;
  overflow-y: auto;
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: radial-gradient(circle at top, #23211e 0%, #191815 100%);
}

.tg-empty-state {
  margin: auto;
  color: #8b8986;
  font-size: 13.5px;
}

.tg-msg-row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  max-width: 78%;
}

.tg-msg-row.own {
  align-self: flex-end;
  flex-direction: row-reverse;
}

.tg-msg-ava {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: #312e2b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 800;
  color: #81b64c;
  overflow: hidden;
  cursor: pointer;
  flex-shrink: 0;
}

.tg-msg-ava img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.tg-bubble {
  background: #2b2926;
  border: 1px solid #3a3733;
  border-radius: 14px 14px 14px 4px;
  padding: 8px 12px 6px;
  min-width: 110px;
}

.tg-msg-row.own .tg-bubble {
  background: #3b5323;
  border-color: #5b7e38;
  border-radius: 14px 14px 4px 14px;
}

.tg-bubble-top {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 3px;
}

.tg-author-btn {
  background: transparent;
  border: none;
  padding: 0;
  color: #a3e635;
  font-size: 12.5px;
  font-weight: 800;
  cursor: pointer;
}

.tg-elo {
  font-size: 10.5px;
  color: #989795;
}

.tg-del-btn {
  margin-left: auto;
  background: transparent;
  border: none;
  font-size: 11px;
  cursor: pointer;
  opacity: 0.65;
}

.tg-del-btn:hover {
  opacity: 1;
}

.tg-text {
  font-size: 14px;
  line-height: 1.42;
  word-break: break-word;
  white-space: pre-wrap;
}

.tg-time {
  font-size: 10.5px;
  color: #a8a29e;
  text-align: right;
  margin-top: 3px;
}

.tg-input-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  background: #24221f;
  border-top: 1px solid #312e2b;
}

.tg-input-bar input {
  flex: 1;
  background: #181714;
  border: 1px solid #3c3a37;
  border-radius: 999px;
  padding: 11px 16px;
  color: #ffffff;
  font-size: 14px;
  outline: none;
}

.tg-input-bar input:focus {
  border-color: #81b64c;
}

.tg-send-btn {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  background: #81b64c;
  color: #1a1917;
  border: none;
  font-size: 17px;
  font-weight: 900;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.tg-send-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

@media (max-width: 900px) {
  .chat-layout {
    grid-template-columns: 1fr;
    height: auto;
    min-height: calc(100vh - 70px);
  }
  .tg-chat-panel {
    height: 70vh;
  }
}
</style>