<template>
    <section class="clubs-page">
      <div class="container">
        <!-- ВЕРХНЯ ПАНЕЛЬ -->
        <div class="clubs-topbar">
          <div>
            <h1 class="clubs-title">
              <template v-if="activeClub">
                <span class="back-link" @click="activeClubId = null">← Усі клуби</span>
                <span> / {{ activeClub.name }}</span>
              </template>
              <template v-else>🛡️ Шахові клуби Chess.ua</template>
            </h1>
            <p class="clubs-subtitle">
              Об'єднуйтесь у команди, запрошуйте друзів та беріть участь у клубних подіях
            </p>
          </div>
  
          <button
            v-if="currentUser && !activeClub"
            type="button"
            class="btn-green"
            @click="openCreateModal"
          >
            + Створити клуб
          </button>
        </div>
  
        <!-- СТОРІНКА ОКРЕМОГО КЛУБУ -->
        <div v-if="activeClub" class="club-detail-wrap">
          <div class="club-hero-card">
            <div class="club-emblem-lg">
              <img v-if="activeClub.emblemUrl" :src="activeClub.emblemUrl" alt="Емблема клубу" />
              <span v-else>🛡️</span>
            </div>
  
            <div class="club-hero-info">
              <div class="club-title-row">
                <h2>{{ activeClub.name }}</h2>
                <span class="club-type-pill" :class="activeClub.isPrivate ? 'private' : 'open'">
                  {{ activeClub.isPrivate ? '🔒 Закритий клуб' : '🌐 Відкритий клуб' }}
                </span>
              </div>
  
              <p class="club-desc-text">
                {{ activeClub.description || 'Опис клубу ще не додано.' }}
              </p>
  
              <div class="club-meta-line">
                <span>
                  👑 Засновник:
                  <strong
                    class="clickable-user-link"
                    title="Перейти в профіль"
                    @click="goToProfile(activeClub.owner)"
                  >
                    {{ activeClub.owner }}
                  </strong>
                </span>
                <span>•</span>
                <span>👥 Учасників: <strong>{{ (activeClub.members || []).length }}</strong></span>
                <span>•</span>
                <span>📅 Створено: {{ activeClub.createdDateText }}</span>
              </div>
            </div>
  
            <div class="club-hero-actions">
              <template v-if="currentUser">
                <button
                  v-if="isClubOwner"
                  type="button"
                  class="btn-dark"
                  @click="openSettingsModal(activeClub)"
                >
                  ⚙️ Налаштування
                </button>
  
                <button
                  v-else-if="isClubMember"
                  type="button"
                  class="btn-danger-outline"
                  @click="handleLeaveClub"
                >
                  Вийти з клубу
                </button>
  
                <button
                  v-else-if="isRequestPending"
                  type="button"
                  class="btn-dark"
                  disabled
                >
                  ⏳ Заявку надіслано
                </button>
  
                <button
                  v-else
                  type="button"
                  class="btn-green"
                  @click="handleJoinOrRequest(activeClub.id)"
                >
                  {{ activeClub.isPrivate ? '📩 Подати заявку' : '+ Вступити в клуб' }}
                </button>
              </template>
            </div>
          </div>
  
          <div class="club-content-grid">
            <!-- Ліва колонка: учасники, додавання гравця та заявки -->
            <div class="club-left-col">
              <!-- Додати гравця (для власника клубу) -->
              <div v-if="isClubOwner" class="club-box">
                <h3>➕ Додати гравця до клубу</h3>
                <form @submit.prevent="handleInvitePlayer" class="invite-row">
                  <input
                    v-model="inviteNick"
                    type="text"
                    placeholder="Нікнейм гравця..."
                    required
                  />
                  <button type="submit" class="btn-green">Додати</button>
                </form>
                <p v-if="inviteFeedback" class="feedback-msg">{{ inviteFeedback }}</p>
              </div>
  
              <!-- Заявки на вступ у закритий клуб -->
              <div
                v-if="isClubOwner && (activeClub.pendingRequests || []).length > 0"
                class="club-box"
              >
                <h3>📩 Заявки на вступ ({{ activeClub.pendingRequests.length }})</h3>
                <div class="members-list">
                  <div
                    v-for="req in activeClub.pendingRequests"
                    :key="req.nickLower"
                    class="member-row"
                  >
                    <div class="member-info">
                      <strong
                        class="clickable-user-link"
                        title="Перейти в профіль"
                        @click="goToProfile(req.nickname)"
                      >
                        {{ req.nickname }}
                      </strong>
                      <span>{{ req.dateText }}</span>
                    </div>
                    <div class="req-btns">
                      <button
                        type="button"
                        class="btn-mini-ok"
                        title="Схвалити"
                        @click="handleClubRequestDecision(activeClub.id, req.nickLower, true)"
                      >
                        ✓
                      </button>
                      <button
                        type="button"
                        class="btn-mini-no"
                        title="Відхилити"
                        @click="handleClubRequestDecision(activeClub.id, req.nickLower, false)"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                </div>
              </div>
  
              <!-- Список учасників -->
              <div class="club-box">
                <h3>👥 Учасники клубу ({{ (activeClub.members || []).length }})</h3>
                <div class="members-list">
                  <div
                    v-for="m in activeClub.members"
                    :key="m.nickLower"
                    class="member-row"
                  >
                    <div class="member-left">
                      <div
                        class="member-ava clickable-ava"
                        title="Відкрити профіль гравця"
                        @click="goToProfile(m.nickname)"
                      >
                        <img v-if="getMemberAvatar(m)" :src="getMemberAvatar(m)" alt="Ava" />
                        <span v-else>{{ m.nickname.charAt(0).toUpperCase() }}</span>
                      </div>
                      <div class="member-info">
                        <strong>
                          <span
                            class="clickable-user-link"
                            title="Відкрити профіль гравця"
                            @click="goToProfile(m.nickname)"
                          >
                            {{ m.nickname }}
                          </span>
                          <span v-if="m.role === 'owner'" class="owner-tag">Засновник</span>
                        </strong>
                        <span>Elo: {{ getMemberElo(m.nickLower) }} • з {{ m.joinedAt }}</span>
                      </div>
                    </div>
  
                    <button
                      v-if="isClubOwner && m.nickLower !== activeClub.ownerLower"
                      type="button"
                      class="btn-mini-no"
                      title="Виключити з клубу"
                      @click="handleKickMember(m.nickLower)"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              </div>
            </div>
  
            <!-- Права колонка: стіна / чат клубу -->
            <div class="club-right-col">
              <div class="club-box club-chat-box">
                <h3>💬 Клубне обговорення</h3>
  
                <div v-if="!isClubMember && activeClub.isPrivate" class="locked-club-msg">
                  🔒 Це закритий клуб. Вступіть до клубу, щоб читати та писати повідомлення.
                </div>
  
                <template v-else>
                  <div class="club-messages-feed">
                    <div
                      v-if="!(activeClub.messages || []).length"
                      class="empty-feed"
                    >
                      Поки що немає повідомлень. Напишіть першим!
                    </div>
  
                    <div
                      v-for="msg in activeClub.messages"
                      :key="msg.id"
                      class="club-msg-item"
                    >
                      <div class="club-msg-head">
                        <strong
                          class="clickable-user-link"
                          title="Відкрити профіль гравця"
                          @click="goToProfile(msg.author)"
                        >
                          {{ msg.author }}
                        </strong>
                        <span>{{ msg.dateText }}</span>
                      </div>
                      <p>{{ msg.text }}</p>
                    </div>
                  </div>
  
                  <form
                    v-if="isClubMember"
                    @submit.prevent="handleSendClubMsg"
                    class="club-msg-form"
                  >
                    <input
                      v-model="clubMsgText"
                      type="text"
                      placeholder="Написати повідомлення учасникам клубу..."
                      required
                    />
                    <button type="submit" class="btn-green">Надіслати</button>
                  </form>
                </template>
              </div>
            </div>
          </div>
        </div>
  
        <!-- КАТАЛОГ УСІХ КЛУБІВ -->
        <template v-else>
          <div class="clubs-filter-bar">
            <input
              v-model="searchQuery"
              type="text"
              class="clubs-search-input"
              placeholder="🔍 Пошук клубу за назвою або описом..."
            />
            <select v-model="typeFilter" class="clubs-type-select">
              <option value="all">Усі клуби</option>
              <option value="open">🌐 Тільки відкриті</option>
              <option value="private">🔒 Тільки закриті</option>
              <option value="mine">⭐ Мої клуби</option>
            </select>
          </div>
  
          <div v-if="filteredClubs.length === 0" class="empty-clubs-box">
            Клубів за вашим запитом не знайдено.
            <span v-if="currentUser">Натисніть «+ Створити клуб», щоб заснувати перший!</span>
          </div>
  
          <div v-else class="clubs-grid">
            <div
              v-for="club in filteredClubs"
              :key="club.id"
              class="club-card"
              @click="activeClubId = club.id"
            >
              <div class="club-card-top">
                <div class="club-emblem-sm">
                  <img v-if="club.emblemUrl" :src="club.emblemUrl" alt="Emblem" />
                  <span v-else>🛡️</span>
                </div>
  
                <div class="club-card-head-info">
                  <h3>{{ club.name }}</h3>
                  <span class="club-type-pill" :class="club.isPrivate ? 'private' : 'open'">
                    {{ club.isPrivate ? '🔒 Закритий' : '🌐 Відкритий' }}
                  </span>
                </div>
              </div>
  
              <p class="club-card-desc">
                {{ club.description || 'Шаховий клуб спільноти Chess.ua' }}
              </p>
  
              <div class="club-card-footer">
                <span>👥 {{ (club.members || []).length }} учасників</span>
  
                <div @click.stop>
                  <span
                    v-if="currentUser && (club.membersLower || []).includes(currentUser.nickname.toLowerCase())"
                    class="member-badge-ok"
                  >
                    ✓ Ви учасник
                  </span>
                  <button
                    v-else-if="currentUser"
                    type="button"
                    class="btn-green-sm"
                    @click="handleJoinOrRequest(club.id)"
                  >
                    {{ club.isPrivate ? 'Подати заявку' : 'Вступити' }}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </template>
      </div>
  
      <!-- МОДАЛКА СТВОРЕННЯ АБО НАЛАШТУВАННЯ КЛУБУ -->
      <div v-if="isModalOpen" class="modal-overlay" @click.self="isModalOpen = false">
        <div class="modal-card">
          <h3>{{ modalForm.isEdit ? '⚙️ Налаштування клубу' : '🛡️ Створення нового клубу' }}</h3>
  
          <form @submit.prevent="handleSaveClub" class="club-form">
            <label>Назва клубу *</label>
            <input
              v-model="modalForm.name"
              type="text"
              placeholder="Наприклад: Львівські гросмейстери"
              required
            />
  
            <label>Емблема клубу (посилання на зображення URL)</label>
            <input
              v-model="modalForm.emblemUrl"
              type="url"
              placeholder="https://example.com/emblem.png"
            />
  
            <div v-if="modalForm.emblemUrl" class="emblem-preview-row">
              <img :src="modalForm.emblemUrl" alt="Попередній перегляд емблеми" />
              <span>Попередній перегляд емблеми</span>
            </div>
  
            <label>Опис клубу</label>
            <textarea
              v-model="modalForm.description"
              rows="3"
              placeholder="Розкажіть про цілі клубу, турніри та вимоги до гравців..."
            ></textarea>
  
            <label>Тип доступу до клубу</label>
            <div class="privacy-radio-row">
              <label class="privacy-card" :class="{ active: !modalForm.isPrivate }">
                <input type="radio" :value="false" v-model="modalForm.isPrivate" />
                <div>
                  <strong>🌐 Відкритий клуб</strong>
                  <span>Будь-який гравець може вступити одразу</span>
                </div>
              </label>
  
              <label class="privacy-card" :class="{ active: modalForm.isPrivate }">
                <input type="radio" :value="true" v-model="modalForm.isPrivate" />
                <div>
                  <strong>🔒 Закритий клуб</strong>
                  <span>Вступ за схваленням або запрошенням засновника</span>
                </div>
              </label>
            </div>
  
            <div class="modal-actions">
              <button
                v-if="modalForm.isEdit"
                type="button"
                class="btn-danger-outline"
                @click="handleDeleteCurrentClub"
              >
                Видалити клуб
              </button>
              <div class="right-btns">
                <button type="button" class="btn-dark" @click="isModalOpen = false">
                  Скасувати
                </button>
                <button type="submit" class="btn-green">
                  {{ modalForm.isEdit ? 'Зберегти' : 'Створити клуб' }}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </section>
  </template>
  
  <script setup>
  import { ref, reactive, computed, onMounted } from 'vue'
  import { currentUser } from '../utils/storage.js'
  import {
    allClubs,
    usersByNick,
    initForumListeners,
    createClub,
    updateClubSettings,
    deleteClub,
    joinOrRequestClub,
    addMemberToClubByNick,
    handleClubRequestDecision,
    removeMemberFromClub,
    postClubMessage
  } from '../forumStore.js'
  
  const emit = defineEmits(['open-profile'])
  
  const activeClubId = ref(null)
  const searchQuery = ref('')
  const typeFilter = ref('all')
  
  const inviteNick = ref('')
  const inviteFeedback = ref('')
  const clubMsgText = ref('')
  
  onMounted(() => {
    initForumListeners()
    window.scrollTo({ top: 0, behavior: 'instant' })
  })
  
  const goToProfile = (nickname) => {
    if (!nickname) return
    emit('open-profile', nickname)
  }
  
  const activeClub = computed(() =>
    allClubs.value.find((c) => c.id === activeClubId.value) || null
  )
  
  const isClubOwner = computed(() => {
    if (!activeClub.value || !currentUser.value) return false
    return activeClub.value.ownerLower === currentUser.value.nickname?.toLowerCase()
  })
  
  const isClubMember = computed(() => {
    if (!activeClub.value || !currentUser.value) return false
    return (activeClub.value.membersLower || []).includes(currentUser.value.nickname?.toLowerCase())
  })
  
  const isRequestPending = computed(() => {
    if (!activeClub.value || !currentUser.value) return false
    const lower = currentUser.value.nickname?.toLowerCase()
    return (activeClub.value.pendingRequests || []).some((r) => r.nickLower === lower)
  })
  
  const filteredClubs = computed(() => {
    const q = searchQuery.value.trim().toLowerCase()
    const myLower = currentUser.value?.nickname?.toLowerCase() || ''
  
    return allClubs.value.filter((c) => {
      if (typeFilter.value === 'open' && c.isPrivate) return false
      if (typeFilter.value === 'private' && !c.isPrivate) return false
      if (typeFilter.value === 'mine' && !(c.membersLower || []).includes(myLower)) return false
      if (!q) return true
      return (
        c.name?.toLowerCase().includes(q) ||
        c.description?.toLowerCase().includes(q)
      )
    })
  })
  
  const getMemberAvatar = (m) =>
    usersByNick.value[m.nickLower]?.avatarUrl || m.avatar || ''
  
  const getMemberElo = (nickLower) =>
    usersByNick.value[nickLower]?.elo ?? 1200
  
  const isModalOpen = ref(false)
  const modalForm = reactive({
    isEdit: false,
    id: '',
    name: '',
    emblemUrl: '',
    description: '',
    isPrivate: false
  })
  
  const openCreateModal = () => {
    modalForm.isEdit = false
    modalForm.id = ''
    modalForm.name = ''
    modalForm.emblemUrl = ''
    modalForm.description = ''
    modalForm.isPrivate = false
    isModalOpen.value = true
  }
  
  const openSettingsModal = (club) => {
    modalForm.isEdit = true
    modalForm.id = club.id
    modalForm.name = club.name
    modalForm.emblemUrl = club.emblemUrl || ''
    modalForm.description = club.description || ''
    modalForm.isPrivate = Boolean(club.isPrivate)
    isModalOpen.value = true
  }
  
  const handleSaveClub = async () => {
    if (!modalForm.name.trim()) return
    const isEdit = modalForm.isEdit
    const id = modalForm.id
    const payload = {
      name: modalForm.name,
      emblemUrl: modalForm.emblemUrl,
      description: modalForm.description,
      isPrivate: modalForm.isPrivate
    }
    isModalOpen.value = false
  
    try {
      if (isEdit && id) {
        await updateClubSettings(id, payload)
      } else {
        const newId = await createClub({
          ...payload,
          ownerNickname: currentUser.value.nickname,
          ownerAvatar: currentUser.value.avatarUrl || ''
        })
        activeClubId.value = newId
      }
    } catch (err) {
      alert(err?.message || 'Помилка збереження клубу.')
    }
  }
  
  const handleDeleteCurrentClub = async () => {
    if (!activeClub.value) return
    if (confirm(`Видалити клуб «${activeClub.value.name}» назавжди?`)) {
      const id = activeClub.value.id
      isModalOpen.value = false
      activeClubId.value = null
      await deleteClub(id)
    }
  }
  
  const handleJoinOrRequest = async (clubId) => {
    if (!currentUser.value) return
    await joinOrRequestClub(clubId, currentUser.value)
  }
  
  const handleLeaveClub = async () => {
    if (!activeClub.value || !currentUser.value) return
    if (confirm('Вийти з цього клубу?')) {
      await removeMemberFromClub(activeClub.value.id, currentUser.value.nickname.toLowerCase())
    }
  }
  
  const handleInvitePlayer = async () => {
    if (!activeClub.value || !inviteNick.value.trim()) return
    inviteFeedback.value = ''
    try {
      await addMemberToClubByNick(
        activeClub.value.id,
        inviteNick.value,
        currentUser.value?.nickname
      )
      inviteFeedback.value = `Гравця ${inviteNick.value.trim()} додано до клубу!`
      inviteNick.value = ''
    } catch (err) {
      inviteFeedback.value = err?.message || 'Помилка додавання.'
    }
  }
  
  const handleKickMember = async (nickLower) => {
    if (!activeClub.value) return
    if (confirm('Виключити цього гравця з клубу?')) {
      await removeMemberFromClub(activeClub.value.id, nickLower)
    }
  }
  
  const handleSendClubMsg = async () => {
    if (!activeClub.value || !clubMsgText.value.trim()) return
    const txt = clubMsgText.value
    clubMsgText.value = ''
    await postClubMessage(activeClub.value.id, currentUser.value, txt)
  }
  </script>
  
  <style scoped>
  .clubs-page {
    color: #ffffff;
    padding: 20px 0 40px;
  }
  
  .clubs-topbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
    margin-bottom: 18px;
  }
  
  .clubs-title {
    margin: 0;
    font-size: 24px;
    font-weight: 900;
  }
  
  .back-link {
    color: #81b64c;
    cursor: pointer;
  }
  
  .back-link:hover {
    text-decoration: underline;
  }
  
  .clubs-subtitle {
    margin: 4px 0 0;
    font-size: 13.5px;
    color: #989795;
  }
  
  .clickable-user-link {
    cursor: pointer;
    transition: color 0.15s;
  }
  
  .clickable-user-link:hover {
    color: #81b64c;
    text-decoration: underline;
  }
  
  .clickable-ava {
    cursor: pointer;
    transition: transform 0.15s, box-shadow 0.15s;
  }
  
  .clickable-ava:hover {
    transform: scale(1.06);
    box-shadow: 0 0 0 2px #81b64c;
  }
  
  .clubs-filter-bar {
    display: flex;
    gap: 10px;
    margin-bottom: 18px;
    flex-wrap: wrap;
  }
  
  .clubs-search-input {
    flex: 1;
    min-width: 240px;
    background: #211f1c;
    border: 1px solid #3c3a37;
    border-radius: 7px;
    padding: 10px 14px;
    color: #ffffff;
    font-size: 13.5px;
  }
  
  .clubs-type-select {
    background: #211f1c;
    border: 1px solid #3c3a37;
    border-radius: 7px;
    padding: 10px 14px;
    color: #ffffff;
    font-size: 13.5px;
  }
  
  .clubs-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
    gap: 14px;
  }
  
  .club-card {
    background: #211f1c;
    border: 1px solid #312e2b;
    border-radius: 10px;
    padding: 16px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 12px;
    cursor: pointer;
    transition: border-color 0.16s, transform 0.16s;
  }
  
  .club-card:hover {
    border-color: #81b64c;
    transform: translateY(-2px);
  }
  
  .club-card-top {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  
  .club-emblem-sm {
    width: 52px;
    height: 52px;
    border-radius: 10px;
    background: #2c2926;
    border: 1px solid #3c3a37;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 24px;
    overflow: hidden;
    flex-shrink: 0;
  }
  
  .club-emblem-sm img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  
  .club-card-head-info h3 {
    margin: 0 0 4px;
    font-size: 16px;
    font-weight: 800;
  }
  
  .club-type-pill {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 5px;
    font-size: 11px;
    font-weight: 700;
  }
  
  .club-type-pill.open {
    background: rgba(129, 182, 76, 0.2);
    color: #a3e635;
  }
  
  .club-type-pill.private {
    background: rgba(245, 158, 11, 0.2);
    color: #fbbf24;
  }
  
  .club-card-desc {
    margin: 0;
    font-size: 13px;
    color: #bababa;
    line-height: 1.45;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  
  .club-card-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-top: 10px;
    border-top: 1px solid #2e2c29;
    font-size: 12.5px;
    color: #989795;
  }
  
  .member-badge-ok {
    color: #81b64c;
    font-weight: 700;
  }
  
  /* Детальна сторінка клубу */
  .club-hero-card {
    background: #211f1c;
    border: 1px solid #312e2b;
    border-radius: 10px;
    padding: 20px;
    display: flex;
    align-items: center;
    gap: 18px;
    flex-wrap: wrap;
    margin-bottom: 16px;
  }
  
  .club-emblem-lg {
    width: 84px;
    height: 84px;
    border-radius: 12px;
    background: #2c2926;
    border: 1px solid #45423e;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 38px;
    overflow: hidden;
    flex-shrink: 0;
  }
  
  .club-emblem-lg img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  
  .club-hero-info {
    flex: 1;
    min-width: 240px;
  }
  
  .club-title-row {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  
  .club-title-row h2 {
    margin: 0;
    font-size: 22px;
    font-weight: 900;
  }
  
  .club-desc-text {
    margin: 6px 0 8px;
    font-size: 14px;
    color: #d1d5db;
  }
  
  .club-meta-line {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    font-size: 12.5px;
    color: #989795;
  }
  
  .club-content-grid {
    display: grid;
    grid-template-columns: 360px 1fr;
    gap: 16px;
  }
  
  .club-left-col {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  
  .club-box {
    background: #211f1c;
    border: 1px solid #312e2b;
    border-radius: 10px;
    padding: 16px;
  }
  
  .club-box h3 {
    margin: 0 0 12px;
    font-size: 15px;
    font-weight: 800;
  }
  
  .invite-row {
    display: flex;
    gap: 8px;
  }
  
  .invite-row input {
    flex: 1;
    background: #1a1917;
    border: 1px solid #3c3a37;
    border-radius: 6px;
    padding: 8px 10px;
    color: #ffffff;
    font-size: 13px;
  }
  
  .feedback-msg {
    margin: 8px 0 0;
    font-size: 12.5px;
    color: #a3e635;
  }
  
  .members-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-height: 360px;
    overflow-y: auto;
  }
  
  .member-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: #1a1917;
    padding: 8px 10px;
    border-radius: 7px;
  }
  
  .member-left {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  
  .member-ava {
    width: 34px;
    height: 34px;
    border-radius: 7px;
    background: #312e2b;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 800;
    color: #81b64c;
    overflow: hidden;
  }
  
  .member-ava img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  
  .member-info {
    display: flex;
    flex-direction: column;
    font-size: 13px;
  }
  
  .member-info span {
    font-size: 11.5px;
    color: #989795;
  }
  
  .owner-tag {
    background: rgba(245, 158, 11, 0.22);
    color: #fbbf24;
    padding: 1px 6px;
    border-radius: 4px;
    font-size: 10.5px;
    margin-left: 4px;
  }
  
  .req-btns {
    display: flex;
    gap: 5px;
  }
  
  .btn-mini-ok,
  .btn-mini-no {
    width: 26px;
    height: 26px;
    border-radius: 5px;
    border: none;
    cursor: pointer;
    font-weight: 800;
  }
  
  .btn-mini-ok {
    background: #81b64c;
    color: #ffffff;
  }
  
  .btn-mini-no {
    background: #312e2b;
    color: #f87171;
  }
  
  .club-chat-box {
    display: flex;
    flex-direction: column;
    min-height: 380px;
  }
  
  .club-messages-feed {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-height: 420px;
    overflow-y: auto;
    margin-bottom: 12px;
  }
  
  .club-msg-item {
    background: #1a1917;
    border: 1px solid #2e2c29;
    border-radius: 8px;
    padding: 10px 12px;
  }
  
  .club-msg-head {
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    color: #81b64c;
    margin-bottom: 4px;
  }
  
  .club-msg-head span {
    color: #989795;
  }
  
  .club-msg-item p {
    margin: 0;
    font-size: 13.5px;
    color: #e5e7eb;
  }
  
  .club-msg-form {
    display: flex;
    gap: 8px;
  }
  
  .club-msg-form input {
    flex: 1;
    background: #1a1917;
    border: 1px solid #3c3a37;
    border-radius: 7px;
    padding: 9px 12px;
    color: #ffffff;
    font-size: 13.5px;
  }
  
  .locked-club-msg,
  .empty-feed,
  .empty-clubs-box {
    text-align: center;
    color: #989795;
    padding: 30px 16px;
    background: #1a1917;
    border-radius: 8px;
    font-size: 13.5px;
  }
  
  /* Кнопки та модалка */
  .btn-green {
    background: #81b64c;
    color: #ffffff;
    border: none;
    padding: 9px 16px;
    border-radius: 7px;
    font-weight: 800;
    font-size: 13px;
    cursor: pointer;
  }
  
  .btn-green-sm {
    background: #81b64c;
    color: #ffffff;
    border: none;
    padding: 5px 11px;
    border-radius: 5px;
    font-weight: 700;
    font-size: 12px;
    cursor: pointer;
  }
  
  .btn-dark {
    background: #312e2b;
    border: 1px solid #45423e;
    color: #ffffff;
    padding: 8px 14px;
    border-radius: 7px;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
  }
  
  .btn-danger-outline {
    background: transparent;
    border: 1px solid #dc2626;
    color: #f87171;
    padding: 8px 14px;
    border-radius: 7px;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
  }
  
  .modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.8);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 3500;
    padding: 16px;
  }
  
  .modal-card {
    background: #211f1c;
    border: 1px solid #3c3a37;
    border-radius: 10px;
    width: 100%;
    max-width: 500px;
    padding: 20px;
    color: #ffffff;
  }
  
  .modal-card h3 {
    margin: 0 0 14px;
    font-size: 18px;
    font-weight: 900;
  }
  
  .club-form {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  
  .club-form label {
    font-size: 12.5px;
    font-weight: 700;
    color: #d1d5db;
  }
  
  .club-form input,
  .club-form textarea {
    background: #1a1917;
    border: 1px solid #3c3a37;
    border-radius: 7px;
    padding: 9px 12px;
    color: #ffffff;
    font-size: 13.5px;
  }
  
  .emblem-preview-row {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 12px;
    color: #989795;
  }
  
  .emblem-preview-row img {
    width: 44px;
    height: 44px;
    border-radius: 8px;
    object-fit: cover;
    border: 1px solid #3c3a37;
  }
  
  .privacy-radio-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  
  .privacy-card {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    background: #1a1917;
    border: 1px solid #312e2b;
    border-radius: 7px;
    padding: 10px;
    cursor: pointer;
  }
  
  .privacy-card.active {
    border-color: #81b64c;
    background: rgba(129, 182, 76, 0.14);
  }
  
  .privacy-card div {
    display: flex;
    flex-direction: column;
  }
  
  .privacy-card strong {
    font-size: 12.5px;
  }
  
  .privacy-card span {
    font-size: 11px;
    color: #989795;
  }
  
  .modal-actions {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: 8px;
    gap: 8px;
  }
  
  .right-btns {
    display: flex;
    gap: 8px;
    margin-left: auto;
  }
  
  @media (max-width: 820px) {
    .club-content-grid {
      grid-template-columns: 1fr;
    }
    .privacy-radio-row {
      grid-template-columns: 1fr;
    }
  }
  </style>