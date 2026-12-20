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

// === ГОЛОСОВИЙ КАНАЛ (Discord-стиль + Jitsi Meet для реального аудіо/відео) ===
const voiceMembers = ref([])
const inVoiceChannel = ref(false)
const activeMainView = ref('chat')
const micMuted = ref(false)
const camEnabled = ref(false)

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

const joinVoiceChannel = async () => {
  if (!currentUser.value) {
    window.dispatchEvent(new CustomEvent('open-chess-auth', { detail: { tab: 'login' } }))
    return
  }
  inVoiceChannel.value = true
  activeMainView.value = 'voice'
  micMuted.value = false
  camEnabled.value = false
  await syncVoiceState()
}

const leaveVoiceChannel = async () => {
  inVoiceChannel.value = false
  activeMainView.value = 'chat'
  micMuted.value = false
  camEnabled.value = false

  if (currentUser.value) {
    const docId = currentUser.value.id || currentUser.value.nickname
    try {
      await deleteDoc(doc(db, 'chess_voice_channel', docId))
    } catch (err) {
      console.error(err)
    }
  }
}

const switchToView = (view) => {
  activeMainView.value = view
  if (view === 'chat') {
    scrollToBottom()
  }
}

// Реальна WebRTC-кімната Jitsi Meet (аудіо + відео між усіма учасниками)
const jitsiRoomUrl = computed(() => {
  const displayName = encodeURIComponent(currentUser.value?.nickname || 'Гравець Chess.ua')
  return `https://meet.jit.si/ChessUA_MainVoiceRoom#userInfo.displayName="${displayName}"&config.prejoinPageEnabled=false&config.startWithAudioMuted=false&config.startWithVideoMuted=true&config.disableDeepLinking=true`
})
</script>

<template>
  <div class="chat-layout">
    <!-- ЛІВА ПАНЕЛЬ: СПИСОК КАНАЛІВ (СТИЛЬ DISCORD) -->
    <aside class="voice-sidebar">
      <div class="voice-panel-header">
        <span class="voice-badge">♟️</span>
        <div>
          <h3>Chess.ua</h3>
          <p>Спільнота та голос</p>
        </div>
      </div>

      <button
        type="button"
        class="channel-nav-btn"
        :class="{ active: activeMainView === 'chat' }"
        @click="switchToView('chat')"
      >
        <span class="ch-hash">#</span>
        <span>Загальний чат</span>
      </button>

      <div class="voice-section-label">ГОЛОСОВІ КАНАЛИ</div>
      <div class="voice-room-card" :class="{ joined: inVoiceChannel }">
        <button
          type="button"
          class="voice-room-top-btn"
          @click="inVoiceChannel ? switchToView('voice') : joinVoiceChannel()"
        >
          <span class="room-dot" :class="{ online: voiceMembers.length > 0 }"></span>
          <span class="room-name">🔊 Загальний голос</span>
          <span class="room-count">{{ voiceMembers.length }}</span>
        </button>

        <div v-if="voiceMembers.length === 0" class="voice-empty">
          У каналі поки нікого немає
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
          </div>
        </div>

        <button
          v-if="!inVoiceChannel"
          type="button"
          class="btn-voice-join"
          @click="joinVoiceChannel"
        >
          🔊 Приєднатися до каналу
        </button>
      </div>

      <!-- Нижня панель стану підключення -->
      <div v-if="inVoiceChannel" class="discord-mini-status">
        <div class="dms-top" @click="switchToView('voice')">
          <div class="dms-info">
            <span class="dms-ok">● Голосовий зв'язок</span>
            <span class="dms-room">Загальний голос</span>
          </div>
          <button
            type="button"
            class="dms-hangup"
            title="Вийти з каналу"
            @click.stop="leaveVoiceChannel"
          >
            ✕
          </button>
        </div>
      </div>
    </aside>

    <!-- ПРАВА ЧАСТИНА: DISCORD ГОЛОСОВА КІМНАТА (РЕАЛЬНИЙ АУДІО/ВІДЕО ЗВ'ЯЗОК) -->
    <section
      v-show="activeMainView === 'voice' && inVoiceChannel"
      class="discord-voice-stage"
    >
      <div class="discord-stage-header">
        <div class="dsh-left">
          <span class="dsh-icon">🔊</span>
          <h2>Загальний голос</h2>
          <span class="dsh-pill">{{ voiceMembers.length }} у каналі</span>
        </div>
        <div class="dsh-actions">
          <button
            type="button"
            class="btn-back-to-chat"
            @click="switchToView('chat')"
          >
            💬 Відкрити чат
          </button>
          <button
            type="button"
            class="btn-leave-header"
            @click="leaveVoiceChannel"
          >
            ✕ Вийти з каналу
          </button>
        </div>
      </div>

      <!-- Реальна кімната Jitsi Meet (передає звук і відео між усіма гравцями) -->
      <iframe
        v-if="inVoiceChannel"
        :src="jitsiRoomUrl"
        allow="camera; microphone; fullscreen; display-capture; autoplay"
        class="jitsi-full-iframe"
      ></iframe>
    </section>

    <!-- ПРАВА ЧАСТИНА: ТЕКСТОВИЙ ЧАТ (СТИЛЬ TELEGRAM) -->
    <section v-show="!(activeMainView === 'voice' && inVoiceChannel)" class="tg-chat-panel">
      <div class="tg-chat-header">
        <div class="tg-group-ava">♟️</div>
        <div class="tg-group-info">
          <h2>Спілкування Chess.ua</h2>
          <span>Загальна група • {{ messages.length }} повідомлень</span>
        </div>
        <button
          v-if="inVoiceChannel"
          type="button"
          class="btn-return-voice"
          @click="switchToView('voice')"
        >
          🔊 Повернутись у голос
        </button>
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
            class="tg-msg-ava"
            :title="`Перейти до профілю ${msg.authorNickname}`"
            @click="emit('open-profile', msg.authorNickname)"
          >
            <img v-if="msg.authorAvatar" :src="msg.authorAvatar" :alt="msg.authorNickname" />
            <span v-else>{{ msg.authorNickname?.charAt(0).toUpperCase() || '?' }}</span>
          </div>

          <div class="tg-bubble">
            <div class="tg-bubble-top">
              <button
                type="button"
                class="tg-author-btn"
                :title="`Відкрити профіль ${msg.authorNickname}`"
                @click="emit('open-profile', msg.authorNickname)"
              >
                {{ msg.authorNickname }}
              </button>
              <span class="tg-elo">♔ {{ msg.authorElo || 1200 }}</span>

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
  grid-template-columns: 280px 1fr;
  gap: 16px;
  max-width: 1240px;
  margin: 0 auto;
  padding: 20px 16px;
  height: calc(100vh - 40px);
  box-sizing: border-box;
  color: #ffffff;
}

.voice-sidebar {
  background: #1d1b18;
  border: 1px solid #35322e;
  border-radius: 14px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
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
  width: 36px;
  height: 36px;
  background: rgba(129, 182, 76, 0.2);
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

.channel-nav-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  background: transparent;
  border: none;
  border-radius: 8px;
  padding: 9px 10px;
  color: #cfcdc9;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  text-align: left;
}

.channel-nav-btn:hover {
  background: #2a2824;
  color: #ffffff;
}

.channel-nav-btn.active {
  background: #312e2b;
  color: #ffffff;
}

.ch-hash {
  color: #8b8986;
  font-size: 17px;
  font-weight: 900;
}

.voice-section-label {
  font-size: 10.5px;
  font-weight: 900;
  letter-spacing: 0.06em;
  color: #8b8986;
  margin-top: 6px;
  padding-left: 4px;
}

.voice-room-card {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 10px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.voice-room-card.joined {
  border-color: #22c55e;
}

.voice-room-top-btn {
  display: flex;
  align-items: center;
  gap: 7px;
  background: transparent;
  border: none;
  color: #ffffff;
  font-size: 13.5px;
  font-weight: 800;
  padding: 0;
  cursor: pointer;
  width: 100%;
  text-align: left;
}

.room-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #6b7280;
}

.room-dot.online {
  background: #22c55e;
  box-shadow: 0 0 8px rgba(34, 197, 94, 0.75);
}

.room-count {
  margin-left: auto;
  background: #312e2b;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  color: #d6d3d1;
}

.voice-empty {
  font-size: 12px;
  color: #8b8986;
  text-align: center;
  padding: 4px 0;
}

.voice-members-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.voice-member-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 7px;
  border-radius: 7px;
  background: #1f1d1a;
  cursor: pointer;
}

.voice-member-row:hover {
  background: #2d2a26;
}

.vm-avatar {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: #312e2b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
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

.btn-voice-join {
  width: 100%;
  background: #81b64c;
  color: #1a1917;
  border: none;
  border-radius: 8px;
  padding: 9px 10px;
  font-weight: 900;
  font-size: 12.5px;
  cursor: pointer;
}

.discord-mini-status {
  margin-top: auto;
  background: #141312;
  border: 1px solid #2e2b27;
  border-radius: 10px;
  padding: 10px;
}

.dms-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
}

.dms-info {
  display: flex;
  flex-direction: column;
}

.dms-ok {
  font-size: 11.5px;
  font-weight: 800;
  color: #22c55e;
}

.dms-room {
  font-size: 11px;
  color: #9ca3af;
}

.dms-hangup {
  background: #ef4444;
  color: #ffffff;
  border: none;
  border-radius: 6px;
  width: 28px;
  height: 28px;
  font-weight: 900;
  cursor: pointer;
}

/* === DISCORD ГОЛОСОВА КІМНАТА === */
.discord-voice-stage {
  background: #111110;
  border: 1px solid #35322e;
  border-radius: 14px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.discord-stage-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 18px;
  background: #1a1917;
  border-bottom: 1px solid #2b2926;
  gap: 10px;
}

.dsh-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.dsh-icon {
  font-size: 20px;
}

.dsh-left h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
}

.dsh-pill {
  background: rgba(34, 197, 94, 0.16);
  color: #4ade80;
  font-size: 11.5px;
  font-weight: 800;
  padding: 3px 9px;
  border-radius: 999px;
}

.dsh-actions {
  display: flex;
  gap: 8px;
}

.btn-back-to-chat {
  background: #2b2926;
  border: 1px solid #413d38;
  color: #ffffff;
  border-radius: 8px;
  padding: 7px 12px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.btn-leave-header {
  background: #ef4444;
  border: none;
  color: #ffffff;
  border-radius: 8px;
  padding: 7px 12px;
  font-size: 12.5px;
  font-weight: 800;
  cursor: pointer;
}

.jitsi-full-iframe {
  flex: 1;
  width: 100%;
  height: 100%;
  border: none;
  background: #111110;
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

.btn-return-voice {
  margin-left: auto;
  background: rgba(34, 197, 94, 0.2);
  border: 1px solid #22c55e;
  color: #86efac;
  border-radius: 8px;
  padding: 6px 12px;
  font-size: 12.5px;
  font-weight: 800;
  cursor: pointer;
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
  width: 34px;
  height: 34px;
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
  border: 1px solid #413d38;
}

.tg-msg-ava:hover {
  border-color: #81b64c;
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
  min-width: 140px;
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

.tg-author-btn:hover {
  text-decoration: underline;
}

.tg-msg-row.own .tg-author-btn {
  color: #d9f99d;
}

.tg-elo {
  font-size: 10.5px;
  color: #cfcdc9;
  opacity: 0.85;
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
  color: #d6d3d1;
  opacity: 0.75;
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
  .tg-chat-panel,
  .discord-voice-stage {
    height: 75vh;
  }
}
</style>