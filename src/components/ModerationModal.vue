<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { doc, updateDoc, increment } from 'firebase/firestore'
import { db } from '../firebase.js'
import {
  CHESS_RANKS,
  STAFF_ROLES,
  EXTRA_BADGES,
  getUserRolesList,
  normalizeUserRoles,
  getRoleLevel,
  canAccessModeration,
  getExtraBadgeInfo
} from '../rolesConfig.js'
import { currentUser, assignUserRoles, punishUser, unpunishUser } from '../utils/storage.js'
import { allUsersList, initForumListeners, deleteUserAccount } from '../forumStore.js'
import {
  fideRequests,
  initFideRequestsListener,
  updateFideRequestStatus,
  deleteFideRequest
} from '../utils/fideRequestsStore.js'
import AdminLogsPanel from './AdminLogsPanel.vue'
import { logAdminAction } from '../utils/adminLogger.js'

const props = defineProps({
  isOpen: { type: Boolean, default: false },
  initialTab: { type: String, default: 'roles' }
})

const emit = defineEmits(['close'])

const activeModTab = ref(props.initialTab || 'roles')
const searchQuery = ref('')
const selectedUserId = ref('')
const selectedRoles = ref(['unranked'])
const selectedBadges = ref([])

const punishType = ref('mute')
const punishDuration = ref(60)
const punishReason = ref('')
const statusToast = ref('')

// Керування Карбованцями (лише для Головного розробника)
const krbMode = ref('add') // 'add' | 'subtract' | 'set'
const krbAmount = ref(100)
const isSavingKrb = ref(false)

// Підтвердження видалення акаунту (лише для Головного розробника)
const deleteConfirmNick = ref('')
const isDeletingUser = ref(false)

// Заявки FIDE (лише для Головного розробника)
const fideFilter = ref('all') // 'all' | 'pending' | 'photo' | 'register'
const selectedFideReq = ref(null)
const adminNoteInput = ref('')
const assignedFideIdInput = ref('')

watch(
  () => props.initialTab,
  (val) => {
    if (val) activeModTab.value = val
  }
)

watch(
  () => props.isOpen,
  (open) => {
    if (open && props.initialTab) {
      activeModTab.value = props.initialTab
    }
  }
)

onMounted(() => {
  initForumListeners()
  initFideRequestsListener()
})

const hasAccess = computed(() => canAccessModeration(currentUser.value))
const myLevel = computed(() => getRoleLevel(currentUser.value))

// Перевірка виключно на роль «Головний розробник» (lead_dev, level 20)
const isLeadDeveloper = computed(() => {
  if (!currentUser.value) return false
  const roles = normalizeUserRoles(currentUser.value)
  return roles.includes('lead_dev') || myLevel.value >= 20
})

// Перевірка доступу до логів: від звання «Старший адміністратор» і вище
const canViewLogs = computed(() => {
  if (!currentUser.value) return false
  if (isLeadDeveloper.value) return true
  const roles = getUserRolesList(currentUser.value)
  return roles.some((r) => {
    const id = (r.id || '').toLowerCase()
    const label = (r.label || '').toLowerCase()
    return (
      ['senior_admin', 'head_admin', 'deputy_head_admin', 'owner', 'lead_dev', 'developer'].includes(id) ||
      label.includes('старший адміністратор') ||
      label.includes('головний адміністратор') ||
      label.includes('власник') ||
      label.includes('розробник')
    )
  })
})

const pendingFideCount = computed(
  () => fideRequests.value.filter((r) => r.status === 'pending').length
)

const filteredFideRequests = computed(() => {
  return fideRequests.value.filter((item) => {
    if (fideFilter.value === 'pending') return item.status === 'pending'
    if (fideFilter.value === 'photo') return item.goalType === 'photo'
    if (fideFilter.value === 'register') return item.goalType === 'register'
    return true
  })
})

const filteredUsers = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return allUsersList.value.filter(
    (u) => !q || u.nickname?.toLowerCase().includes(q)
  )
})

const selectedUser = computed(() =>
  allUsersList.value.find((u) => u.id === selectedUserId.value) || null
)

const canDeleteSelectedUser = computed(() => {
  if (!isLeadDeveloper.value || !selectedUser.value) return false
  if (selectedUser.value.nickname?.toLowerCase() === currentUser.value?.nickname?.toLowerCase()) {
    return false
  }
  const targetRoles = normalizeUserRoles(selectedUser.value)
  return !targetRoles.includes('lead_dev')
})

const selectUserForMod = (user) => {
  selectedUserId.value = user.id
  selectedRoles.value = normalizeUserRoles(user)
  selectedBadges.value = Array.isArray(user.extraBadges) ? [...user.extraBadges] : []
  punishReason.value = ''
  deleteConfirmNick.value = ''
}

const toggleRole = (roleId) => {
  if (selectedRoles.value.includes(roleId)) {
    if (selectedRoles.value.length > 1) {
      selectedRoles.value = selectedRoles.value.filter((id) => id !== roleId)
    }
  } else {
    selectedRoles.value.push(roleId)
  }
}

const toggleBadge = (badgeId) => {
  if (selectedBadges.value.includes(badgeId)) {
    selectedBadges.value = selectedBadges.value.filter((id) => id !== badgeId)
  } else {
    selectedBadges.value.push(badgeId)
  }
}

const showSuccess = (msg) => {
  statusToast.value = msg
  setTimeout(() => {
    statusToast.value = ''
  }, 3000)
}

const handleSaveRoles = async () => {
  if (!selectedUser.value || !hasAccess.value) return
  const targetNick = selectedUser.value.nickname
  const allDefs = [...CHESS_RANKS, ...STAFF_ROLES]
  const roleLabels = selectedRoles.value
    .map((id) => allDefs.find((r) => r.id === id)?.label || id)
    .join(', ')
  const badgeLabels = selectedBadges.value
    .map((id) => EXTRA_BADGES.find((b) => b.id === id)?.label || id)
    .join(', ')

  await assignUserRoles(selectedUser.value.id, selectedRoles.value, selectedBadges.value)
  await logAdminAction({
    actionType: 'role',
    actorNickname: currentUser.value?.nickname || 'Адміністратор',
    target: targetNick,
    details: badgeLabels
      ? `Ролі: ${roleLabels} | Додатково: ${badgeLabels}`
      : `Ролі: ${roleLabels}`
  })
  showSuccess(`Ролі гравця ${targetNick} оновлено!`)
}

const handleApplyPunishment = async () => {
  if (!selectedUser.value || !hasAccess.value) return
  const targetNick = selectedUser.value.nickname
  const typeLabel = punishType.value === 'ban' ? 'Бан' : 'Мут'
  const durLabel =
    Number(punishDuration.value) === 0 ? 'назавжди' : `на ${punishDuration.value} хв`
  const reasonText = punishReason.value.trim() || 'не вказано'

  await punishUser(selectedUser.value.id, {
    type: punishType.value,
    durationMinutes: Number(punishDuration.value),
    reason: punishReason.value
  })
  await logAdminAction({
    actionType: 'punishment',
    actorNickname: currentUser.value?.nickname || 'Адміністратор',
    target: targetNick,
    details: `${typeLabel} ${durLabel}. Причина: ${reasonText}`
  })
  showSuccess(
    punishType.value === 'ban'
      ? `Гравця ${targetNick} заблоковано.`
      : `Гравцю ${targetNick} видано мут.`
  )
  punishReason.value = ''
}

const handleRemovePunishment = async (type) => {
  if (!selectedUser.value || !hasAccess.value) return
  const targetNick = selectedUser.value.nickname

  await unpunishUser(selectedUser.value.id, type)
  await logAdminAction({
    actionType: 'punishment',
    actorNickname: currentUser.value?.nickname || 'Адміністратор',
    target: targetNick,
    details: type === 'ban' ? 'Знято бан' : 'Знято мут'
  })
  showSuccess(type === 'ban' ? 'Бан знято!' : 'Мут знято!')
}

// Керування Карбованцями гравця (тільки Головний розробник)
const handleApplyKarbovantsi = async () => {
  if (!isLeadDeveloper.value || !selectedUser.value || isSavingKrb.value) return

  const amount = Math.floor(Number(krbAmount.value))
  if (!Number.isFinite(amount) || amount < 0) {
    alert('Введіть коректне число Карбованців (0 або більше).')
    return
  }

  isSavingKrb.value = true
  try {
    const userRef = doc(db, 'chess_users', selectedUser.value.id)
    const currentBal = Number(selectedUser.value.karbovantsi ?? 0)
    const targetNick = selectedUser.value.nickname

    if (krbMode.value === 'add') {
      await updateDoc(userRef, { karbovantsi: increment(amount) })
      showSuccess(`Нараховано +${amount} К гравцю ${targetNick}!`)
    } else if (krbMode.value === 'subtract') {
      const nextBal = Math.max(0, currentBal - amount)
      await updateDoc(userRef, { karbovantsi: nextBal })
      showSuccess(`Списано ${amount} К у ${targetNick}. Залишок: ${nextBal} К.`)
    } else if (krbMode.value === 'set') {
      await updateDoc(userRef, { karbovantsi: amount })
      showSuccess(`Встановлено баланс ${amount} К для ${targetNick}.`)
    }
  } catch (err) {
    alert(err?.message || 'Помилка під час оновлення балансу Карбованців.')
  } finally {
    isSavingKrb.value = false
  }
}

const handleDeleteAccount = async () => {
  if (!canDeleteSelectedUser.value || !selectedUser.value || isDeletingUser.value) return

  const targetNick = selectedUser.value.nickname
  if (deleteConfirmNick.value.trim() !== targetNick) {
    alert(`Для підтвердження введіть точний нікнейм гравця: ${targetNick}`)
    return
  }

  if (!confirm(`Ви дійсно хочете НАЗАВЖДИ видалити акаунт «${targetNick}»? Цю дію неможливо скасувати!`)) {
    return
  }

  isDeletingUser.value = true
  try {
    await deleteUserAccount(selectedUser.value.id)
    selectedUserId.value = ''
    deleteConfirmNick.value = ''
    showSuccess(`Акаунт гравця ${targetNick} назавжди видалено з платформи.`)
  } catch (err) {
    alert(err?.message || 'Помилка під час видалення акаунту.')
  } finally {
    isDeletingUser.value = false
  }
}

// Методи для вкладки FIDE
const openFideDetails = (req) => {
  selectedFideReq.value = req
  adminNoteInput.value = req.adminNote || ''
  assignedFideIdInput.value = req.assignedFideId || req.fideId || ''
}

const saveFideDecision = async (newStatus) => {
  if (!selectedFideReq.value || !isLeadDeveloper.value) return
  await updateFideRequestStatus(selectedFideReq.value.id, {
    status: newStatus,
    adminNote: adminNoteInput.value.trim(),
    assignedFideId: assignedFideIdInput.value.trim()
  })
  selectedFideReq.value = {
    ...selectedFideReq.value,
    status: newStatus,
    adminNote: adminNoteInput.value.trim(),
    assignedFideId: assignedFideIdInput.value.trim()
  }
  showSuccess('Статус заявки FIDE оновлено!')
}

const handleDeleteFideReq = async (id) => {
  if (!isLeadDeveloper.value) return
  if (!confirm('Видалити цю заявку FIDE назавжди?')) return
  await deleteFideRequest(id)
  selectedFideReq.value = null
  showSuccess('Заявку FIDE видалено.')
}

const downloadBase64File = (dataUrl, fileName) => {
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = fileName || 'fide_file.jpg'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}

const copyText = (text) => {
  if (!text) return
  navigator.clipboard?.writeText(text)
  showSuccess(`Скопійовано: ${text}`)
}
</script>

<template>
  <div v-if="isOpen && hasAccess" class="mod-backdrop" @click.self="$emit('close')">
    <div class="mod-modal-window">
      <div class="mod-header">
        <div>
          <h2>🛡️ Панель модерації Chess.ua</h2>
          <p>Видача кількох ролей одночасно, звань, мутів та блокувань</p>
        </div>
        <button type="button" class="mod-close-btn" @click="$emit('close')">✕</button>
      </div>

      <div class="mod-tabs-bar">
        <button
          type="button"
          class="mod-tab-btn"
          :class="{ active: activeModTab === 'roles' }"
          @click="activeModTab = 'roles'"
        >
          👑 Видача ролей
        </button>
        <button
          type="button"
          class="mod-tab-btn"
          :class="{ active: activeModTab === 'punishments' }"
          @click="activeModTab = 'punishments'"
        >
          ⚖️ Видача покарань
        </button>
        <button
          v-if="canViewLogs"
          type="button"
          class="mod-tab-btn"
          :class="{ active: activeModTab === 'logs' }"
          @click="activeModTab = 'logs'"
        >
          📋 Логи
        </button>
        <button
          v-if="isLeadDeveloper"
          type="button"
          class="mod-tab-btn"
          :class="{ active: activeModTab === 'fide' }"
          @click="activeModTab = 'fide'"
        >
          🌐 Заявки FIDE
          <span v-if="pendingFideCount" class="mod-counter-badge">{{ pendingFideCount }}</span>
        </button>
        <button
          v-if="isLeadDeveloper"
          type="button"
          class="mod-tab-btn"
          :class="{ active: activeModTab === 'karbovantsi' }"
          @click="activeModTab = 'karbovantsi'"
        >
          🪙 Карбованці
        </button>
      </div>

      <div v-if="statusToast" class="mod-toast">
        ✓ {{ statusToast }}
      </div>

      <!-- ВКЛАДКА: ЛОГИ АДМІНІСТРАЦІЇ (ВІД СТАРШОГО АДМІНІСТРАТОРА) -->
      <div v-if="activeModTab === 'logs' && canViewLogs" class="logs-mod-wrapper">
        <AdminLogsPanel />
      </div>

      <!-- ВКЛАДКА 3: ЗАЯВКИ FIDE (ВИКЛЮЧНО ДЛЯ ГОЛОВНОГО РОЗРОБНИКА) -->
      <div v-else-if="activeModTab === 'fide' && isLeadDeveloper" class="fide-mod-panel">
        <div class="fide-mod-filters">
          <button
            type="button"
            :class="{ active: fideFilter === 'all' }"
            @click="fideFilter = 'all'"
          >
            Усі ({{ fideRequests.length }})
          </button>
          <button
            type="button"
            :class="{ active: fideFilter === 'pending' }"
            @click="fideFilter = 'pending'"
          >
            Нові ({{ pendingFideCount }})
          </button>
          <button
            type="button"
            :class="{ active: fideFilter === 'photo' }"
            @click="fideFilter = 'photo'"
          >
            📸 Фото профілю
          </button>
          <button
            type="button"
            :class="{ active: fideFilter === 'register' }"
            @click="fideFilter = 'register'"
          >
            🪪 Реєстрація FIDE ID
          </button>
        </div>

        <div v-if="!filteredFideRequests.length" class="mod-empty-pick">
          Заявок у цій категорії поки немає.
        </div>

        <div v-else class="fide-mod-list">
          <div
            v-for="req in filteredFideRequests"
            :key="req.id"
            class="fide-mod-row"
            :class="{ selected: selectedFideReq?.id === req.id }"
            @click="openFideDetails(req)"
          >
            <div class="fide-mod-left">
              <span class="fide-pill-type">
                {{ req.goalType === 'photo' ? '📸 Фото FIDE' : '🪪 Новий FIDE ID' }}
              </span>
              <strong>{{ req.fullNameLat }}</strong>
              <span v-if="req.fullNameUa" class="muted-ua"> ({{ req.fullNameUa }})</span>
              <div class="fide-mod-meta">
                Акаунт: <strong>{{ req.applicantUsername }}</strong> • Д.н.: {{ req.birthDate }} • {{ req.regionCity || req.federation }}
              </div>
            </div>

            <div class="fide-mod-right">
              <span class="fide-st-pill" :class="req.status">
                {{
                  req.status === 'approved'
                    ? 'Схвалено'
                    : req.status === 'clarification'
                      ? 'Уточнення'
                      : req.status === 'rejected'
                        ? 'Відхилено'
                        : 'Нова'
                }}
              </span>
              <button type="button" class="btn-open-fide">Відкрити</button>
            </div>
          </div>
        </div>

        <!-- ДЕТАЛЬНИЙ ПЕРЕГЛЯД АНКЕТИ -->
        <div v-if="selectedFideReq" class="fide-detail-card">
          <div class="fide-detail-head">
            <h4>
              {{
                selectedFideReq.goalType === 'photo'
                  ? '📸 Заявка на фото профілю FIDE'
                  : '🪪 Заявка на первинну реєстрацію FIDE ID'
              }}
            </h4>
            <button type="button" class="btn-close-detail" @click="selectedFideReq = null">✕</button>
          </div>

          <div class="fide-fields-table">
            <div class="f-row">
              <span>Гравець на сайті:</span>
              <strong>{{ selectedFideReq.applicantUsername }}</strong>
            </div>
            <div class="f-row">
              <span>ПІБ латиницею:</span>
              <strong>
                {{ selectedFideReq.fullNameLat }}
                <button type="button" class="copy-btn" @click="copyText(selectedFideReq.fullNameLat)">📋</button>
              </strong>
            </div>
            <div v-if="selectedFideReq.fullNameUa" class="f-row">
              <span>ПІБ українською:</span>
              <strong>
                {{ selectedFideReq.fullNameUa }}
                <button type="button" class="copy-btn" @click="copyText(selectedFideReq.fullNameUa)">📋</button>
              </strong>
            </div>
            <div class="f-row">
              <span>Дата народження:</span>
              <strong>{{ selectedFideReq.birthDate }}</strong>
            </div>
            <div v-if="selectedFideReq.fideId" class="f-row">
              <span>Поточний FIDE ID:</span>
              <strong>
                {{ selectedFideReq.fideId }}
                <button type="button" class="copy-btn" @click="copyText(selectedFideReq.fideId)">📋</button>
              </strong>
            </div>
            <div v-if="selectedFideReq.regionCity" class="f-row">
              <span>Регіон / місто:</span>
              <strong>{{ selectedFideReq.regionCity }}</strong>
            </div>
            <div v-if="selectedFideReq.goalType === 'register'" class="f-row">
              <span>Стать / Федерація:</span>
              <strong>{{ selectedFideReq.gender }} / {{ selectedFideReq.federation || 'UKR' }}</strong>
            </div>
            <div v-if="selectedFideReq.contactInfo" class="f-row">
              <span>Контакти:</span>
              <strong>
                {{ selectedFideReq.contactInfo }}
                <button type="button" class="copy-btn" @click="copyText(selectedFideReq.contactInfo)">📋</button>
              </strong>
            </div>
          </div>

          <!-- ПРИКРІПЛЕНІ ФАЙЛИ -->
          <div class="fide-attachments-grid">
            <div v-if="selectedFideReq.profilePhoto" class="attach-box">
              <div class="attach-title">📸 Фотографія профілю ({{ selectedFideReq.profilePhoto.resolution }})</div>
              <img :src="selectedFideReq.profilePhoto.dataUrl" alt="Profile Photo" class="attach-full-img" />
              <button
                type="button"
                class="btn-dl-attach"
                @click="downloadBase64File(selectedFideReq.profilePhoto.dataUrl, `${selectedFideReq.fullNameLat}_profile.jpg`)"
              >
                ⬇️ Завантажити оригінал фото
              </button>
            </div>

            <div v-if="selectedFideReq.idDocumentPhoto" class="attach-box">
              <div class="attach-title">🪪 Документ, що посвідчує особу ({{ selectedFideReq.idDocumentPhoto.resolution }})</div>
              <img :src="selectedFideReq.idDocumentPhoto.dataUrl" alt="Document" class="attach-full-img" />
              <button
                type="button"
                class="btn-dl-attach"
                @click="downloadBase64File(selectedFideReq.idDocumentPhoto.dataUrl, `${selectedFideReq.fullNameLat}_document.jpg`)"
              >
                ⬇️ Завантажити документ
              </button>
            </div>
          </div>

          <!-- РІШЕННЯ ГОЛОВНОГО РОЗРОБНИКА -->
          <div class="fide-decision-box">
            <div class="decision-inputs">
              <input
                v-model="assignedFideIdInput"
                type="text"
                placeholder="Присвоєний або підтверджений FIDE ID (необов'язково)"
              />
              <input
                v-model="adminNoteInput"
                type="text"
                placeholder="Коментар для гравця (напр. Передано у ФШУ / Потрібне світліше фото)"
              />
            </div>

            <div class="decision-buttons">
              <button type="button" class="btn-dec approve" @click="saveFideDecision('approved')">
                ✅ Схвалити
              </button>
              <button type="button" class="btn-dec clarify" @click="saveFideDecision('clarification')">
                💬 На уточнення
              </button>
              <button type="button" class="btn-dec reject" @click="saveFideDecision('rejected')">
                ❌ Відхилити
              </button>
              <button
                type="button"
                class="btn-dec del"
                @click="handleDeleteFideReq(selectedFideReq.id)"
              >
                🗑️ Видалити
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- ВКЛАДКИ 1, 2 ТА 4: РОЛІ, ПОКАРАННЯ, КАРБОВАНЦІ -->
      <div v-else class="mod-body-grid">
        <!-- Ліва колонка: список користувачів -->
        <div class="mod-users-sidebar">
          <input
            v-model="searchQuery"
            type="text"
            class="mod-search"
            placeholder="🔍 Пошук гравця за ніком..."
          />

          <div class="mod-users-list">
            <button
              v-for="u in filteredUsers"
              :key="u.id"
              type="button"
              class="mod-user-item"
              :class="{ active: u.id === selectedUserId }"
              @click="selectUserForMod(u)"
            >
              <div class="mu-top">
                <strong>{{ u.nickname }}</strong>
                <span class="mu-elo">
                  {{ activeModTab === 'karbovantsi' ? `🪙 ${Number(u.karbovantsi ?? 0)} К` : (u.elo || 1200) }}
                </span>
              </div>
              <div class="mu-roles-row">
                <span
                  v-for="r in getUserRolesList(u)"
                  :key="r.id"
                  class="mini-role-tag"
                >
                  {{ r.label }}
                </span>
                <span
                  v-for="bId in (u.extraBadges || [])"
                  :key="bId"
                  class="mini-role-tag extra"
                >
                  {{ getExtraBadgeInfo(bId)?.label }}
                </span>
              </div>
            </button>
          </div>
        </div>

        <!-- Права колонка: керування обраним гравцем -->
        <div class="mod-actions-panel">
          <div v-if="!selectedUser" class="mod-empty-pick">
            Оберіть гравця зі списку ліворуч, щоб змінити ролі, видати покарання або керувати Карбованцями.
          </div>

          <template v-else>
            <div class="selected-user-banner">
              <div>
                <h3>{{ selectedUser.nickname }}</h3>
                <span>
                  Elo: {{ selectedUser.elo || 1200 }} • Бали: {{ selectedUser.points || 10 }} •
                  <strong style="color: #fde047;">🪙 {{ Number(selectedUser.karbovantsi ?? 0).toLocaleString('uk-UA') }} К</strong>
                </span>
              </div>
              <div class="punish-status-badges">
                <span v-if="selectedUser.banUntil > Date.now()" class="status-pill ban">
                  Заблокований
                </span>
                <span v-if="selectedUser.muteUntil > Date.now()" class="status-pill mute">
                  У муті
                </span>
              </div>
            </div>

            <!-- Вкладка 1: Видача ролей (3 категорії) -->
            <div v-if="activeModTab === 'roles'" class="mod-section-box">
              <h4>1. Шахові звання</h4>
              <div class="roles-checkbox-grid">
                <label
                  v-for="rank in CHESS_RANKS"
                  :key="rank.id"
                  class="role-check-chip"
                  :class="{
                    checked: selectedRoles.includes(rank.id),
                    disabled: rank.level > myLevel
                  }"
                >
                  <input
                    type="checkbox"
                    :checked="selectedRoles.includes(rank.id)"
                    :disabled="rank.level > myLevel"
                    @change="toggleRole(rank.id)"
                  />
                  <span>{{ rank.order }}. {{ rank.label }}</span>
                </label>
              </div>

              <h4 class="mt-12">2. Основні ролі</h4>
              <div class="roles-checkbox-grid">
                <label
                  v-for="role in STAFF_ROLES"
                  :key="role.id"
                  class="role-check-chip"
                  :class="{
                    checked: selectedRoles.includes(role.id),
                    disabled: role.level > myLevel
                  }"
                >
                  <input
                    type="checkbox"
                    :checked="selectedRoles.includes(role.id)"
                    :disabled="role.level > myLevel"
                    @change="toggleRole(role.id)"
                  />
                  <span>{{ role.order }}. {{ role.label }}</span>
                </label>
              </div>

              <h4 class="mt-12">3. Додаткові ролі</h4>
              <div class="roles-checkbox-grid">
                <label
                  v-for="badge in EXTRA_BADGES"
                  :key="badge.id"
                  class="role-check-chip extra-chip"
                  :class="{ checked: selectedBadges.includes(badge.id) }"
                >
                  <input
                    type="checkbox"
                    :checked="selectedBadges.includes(badge.id)"
                    @change="toggleBadge(badge.id)"
                  />
                  <span>{{ badge.order }}. {{ badge.label }}</span>
                </label>
              </div>

              <button type="button" class="btn-mod-green" @click="handleSaveRoles">
                Зберегти обрані ролі
              </button>
            </div>

            <!-- Вкладка 4: Керування Карбованцями (Тільки Головний розробник) -->
            <div v-else-if="activeModTab === 'karbovantsi' && isLeadDeveloper" class="mod-section-box">
              <h4>🪙 Керування балансом Карбованців (Тільки Головний розробник)</h4>

              <div class="punish-form-grid">
                <select v-model="krbMode">
                  <option value="add">➕ Нарахувати Карбованці (+)</option>
                  <option value="subtract">➖ Списати Карбованці (-)</option>
                  <option value="set">🎯 Встановити точний баланс (=)</option>
                </select>

                <input
                  v-model.number="krbAmount"
                  type="number"
                  min="0"
                  placeholder="Кількість Карбованців"
                />
              </div>

              <div class="punish-btns-row" style="margin-top: 10px; flex-wrap: wrap;">
                <button
                  v-for="preset in [50, 100, 200, 500, 1000]"
                  :key="preset"
                  type="button"
                  class="btn-mod-secondary"
                  @click="krbAmount = preset"
                >
                  {{ preset }} К
                </button>
              </div>

              <div class="punish-btns-row" style="margin-top: 12px;">
                <button
                  type="button"
                  class="btn-mod-green"
                  :disabled="isSavingKrb"
                  @click="handleApplyKarbovantsi"
                >
                  {{
                    isSavingKrb
                      ? 'Збереження...'
                      : krbMode === 'add'
                        ? `Нарахувати +${krbAmount || 0} К`
                        : krbMode === 'subtract'
                          ? `Списати -${krbAmount || 0} К`
                          : `Встановити ${krbAmount || 0} К`
                  }}
                </button>
              </div>
            </div>

            <!-- Вкладка 2: Видача покарань та видалення акаунту -->
            <template v-else>
              <div class="mod-section-box">
                <h4>Обмеження (Мут / Бан)</h4>
                <div class="punish-form-grid">
                  <select v-model="punishType">
                    <option value="mute">🔇 Мут (заборона писати)</option>
                    <option value="ban">⛔ Бан (блокування доступу)</option>
                  </select>

                  <select v-model.number="punishDuration">
                    <option :value="15">15 хвилин</option>
                    <option :value="60">1 година</option>
                    <option :value="1440">24 години</option>
                    <option :value="10080">7 днів</option>
                    <option :value="43200">30 днів</option>
                    <option :value="0">Назавжди (перманентно)</option>
                  </select>
                </div>

                <input
                  v-model="punishReason"
                  type="text"
                  class="mod-reason-input"
                  placeholder="Причина покарання..."
                />

                <div class="punish-btns-row">
                  <button type="button" class="btn-mod-danger" @click="handleApplyPunishment">
                    Застосувати покарання
                  </button>
                  <button
                    v-if="selectedUser.muteUntil > Date.now()"
                    type="button"
                    class="btn-mod-secondary"
                    @click="handleRemovePunishment('mute')"
                  >
                    Зняти мут
                  </button>
                  <button
                    v-if="selectedUser.banUntil > Date.now()"
                    type="button"
                    class="btn-mod-secondary"
                    @click="handleRemovePunishment('ban')"
                  >
                    Зняти бан
                  </button>
                </div>
              </div>

              <!-- Небезпечна зона: тільки для Головного розробника -->
              <div v-if="isLeadDeveloper" class="mod-section-box danger-zone-box">
                <h4>🗑️ Видалення акаунту (Тільки Головний розробник)</h4>

                <p v-if="!canDeleteSelectedUser" class="danger-zone-note">
                  Неможливо видалити власний акаунт або акаунт іншого Головного розробника.
                </p>

                <template v-else>
                  <p class="danger-zone-note">
                    Акаунт <strong>{{ selectedUser.nickname }}</strong> буде безповоротно видалено з бази гравців. Для підтвердження введіть нікнейм нижче:
                  </p>

                  <div class="delete-account-row">
                    <input
                      v-model="deleteConfirmNick"
                      type="text"
                      class="mod-reason-input"
                      :placeholder="`Введіть: ${selectedUser.nickname}`"
                    />
                    <button
                      type="button"
                      class="btn-mod-hard-delete"
                      :disabled="isDeletingUser || deleteConfirmNick.trim() !== selectedUser.nickname"
                      @click="handleDeleteAccount"
                    >
                      {{ isDeletingUser ? 'Видалення...' : 'Видалити акаунт' }}
                    </button>
                  </div>
                </template>
              </div>
            </template>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mod-counter-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: #81b64c;
  color: #1a1917;
  font-size: 11px;
  font-weight: 900;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  margin-left: 6px;
}

.logs-mod-wrapper {
  padding: 16px 20px 22px;
  max-height: 75vh;
  overflow-y: auto;
}

.fide-mod-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px 20px 22px;
  max-height: 75vh;
  overflow-y: auto;
}

.fide-mod-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.fide-mod-filters button {
  background: #2b2926;
  border: 1px solid #3f3c37;
  color: #cfcdc9;
  padding: 6px 12px;
  border-radius: 6px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.fide-mod-filters button.active {
  background: #81b64c;
  color: #1a1917;
  border-color: #81b64c;
}

.fide-mod-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 240px;
  overflow-y: auto;
}

.fide-mod-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  background: #1f1d1b;
  border: 1px solid #35322e;
  border-radius: 8px;
  padding: 10px 14px;
  cursor: pointer;
}

.fide-mod-row:hover,
.fide-mod-row.selected {
  border-color: #81b64c;
}

.fide-pill-type {
  display: inline-block;
  font-size: 11px;
  font-weight: 800;
  background: #2f2c28;
  padding: 2px 8px;
  border-radius: 4px;
  margin-right: 8px;
}

.muted-ua {
  color: #989795;
  font-size: 12.5px;
}

.fide-mod-meta {
  font-size: 12px;
  color: #989795;
  margin-top: 3px;
}

.fide-mod-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.fide-st-pill {
  font-size: 11px;
  font-weight: 800;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.16);
  color: #fbbf24;
}

.fide-st-pill.approved {
  background: rgba(129, 182, 76, 0.2);
  color: #a3e635;
}

.fide-st-pill.clarification {
  background: rgba(56, 189, 248, 0.18);
  color: #7dd3fc;
}

.fide-st-pill.rejected {
  background: rgba(239, 68, 68, 0.2);
  color: #fca5a5;
}

.btn-open-fide {
  background: #312e2b;
  color: #ffffff;
  border: 1px solid #4a4640;
  border-radius: 6px;
  padding: 5px 10px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.fide-detail-card {
  background: #1a1917;
  border: 1px solid #81b64c;
  border-radius: 10px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.fide-detail-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.btn-close-detail {
  background: transparent;
  border: none;
  color: #989795;
  font-size: 16px;
  cursor: pointer;
}

.fide-fields-table {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px 16px;
  font-size: 13px;
}

.f-row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  border-bottom: 1px solid #292724;
  padding-bottom: 4px;
}

.f-row span {
  color: #989795;
}

.copy-btn {
  background: transparent;
  border: none;
  cursor: pointer;
  margin-left: 4px;
}

.fide-attachments-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 14px;
}

.attach-box {
  background: #262421;
  border: 1px solid #383530;
  border-radius: 8px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.attach-title {
  font-size: 12px;
  font-weight: 800;
  color: #d6d3d1;
}

.attach-full-img {
  width: 100%;
  max-height: 220px;
  object-fit: contain;
  background: #141312;
  border-radius: 6px;
}

.btn-dl-attach {
  background: #312e2b;
  color: #a3e635;
  border: 1px solid #4a4640;
  border-radius: 6px;
  padding: 7px 10px;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
}

.decision-inputs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-bottom: 10px;
}

.decision-inputs input {
  background: #262421;
  border: 1px solid #3f3c37;
  border-radius: 6px;
  padding: 8px 10px;
  color: #ffffff;
  font-size: 12.5px;
}

.decision-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.btn-dec {
  border: none;
  border-radius: 6px;
  padding: 8px 14px;
  font-size: 12.5px;
  font-weight: 800;
  cursor: pointer;
}

.btn-dec.approve { background: #81b64c; color: #1a1917; }
.btn-dec.clarify { background: #0284c7; color: #ffffff; }
.btn-dec.reject { background: #dc2626; color: #ffffff; }
.btn-dec.del { background: #312e2b; color: #fca5a5; margin-left: auto; }

.mod-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.82);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 4000;
  padding: 16px;
}

.mod-modal-window {
  background: #211f1c;
  border: 1px solid #3c3a37;
  border-radius: 12px;
  width: 100%;
  max-width: 920px;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: #ffffff;
}

.mod-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  background: #1a1917;
  border-bottom: 1px solid #312e2b;
}

.mod-header h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 900;
}

.mod-header p {
  margin: 2px 0 0;
  font-size: 12.5px;
  color: #989795;
}

.mod-close-btn {
  background: #312e2b;
  border: none;
  color: #ffffff;
  width: 32px;
  height: 32px;
  border-radius: 6px;
  cursor: pointer;
}

.mod-tabs-bar {
  display: flex;
  background: #1a1917;
  border-bottom: 1px solid #312e2b;
  padding: 0 16px;
  gap: 8px;
  overflow-x: auto;
}

.mod-tab-btn {
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  color: #989795;
  padding: 10px 14px;
  font-size: 13.5px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}

.mod-tab-btn:hover {
  color: #ffffff;
}

.mod-tab-btn.active {
  color: #ffffff;
  border-bottom-color: #81b64c;
}

.mod-toast {
  background: rgba(129, 182, 76, 0.25);
  border-bottom: 1px solid #81b64c;
  color: #d9f99d;
  padding: 9px 20px;
  font-size: 13px;
  font-weight: 700;
}

.mod-body-grid {
  display: grid;
  grid-template-columns: 290px 1fr;
  min-height: 460px;
  overflow: hidden;
}

.mod-users-sidebar {
  background: #1a1917;
  border-right: 1px solid #312e2b;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow-y: auto;
}

.mod-search {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 6px;
  padding: 8px 10px;
  color: #ffffff;
  font-size: 13px;
}

.mod-users-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
}

.mod-user-item {
  background: #262421;
  border: 1px solid #312e2b;
  border-radius: 7px;
  padding: 9px 11px;
  text-align: left;
  color: #ffffff;
  cursor: pointer;
}

.mod-user-item:hover,
.mod-user-item.active {
  border-color: #81b64c;
  background: #2e2c28;
}

.mu-top {
  display: flex;
  justify-content: space-between;
  font-size: 13.5px;
  margin-bottom: 4px;
}

.mu-elo {
  color: #81b64c;
  font-weight: 700;
}

.mu-roles-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.mini-role-tag {
  background: #312e2b;
  color: #d1d5db;
  font-size: 10.5px;
  padding: 2px 6px;
  border-radius: 4px;
}

.mini-role-tag.extra {
  background: rgba(245, 158, 11, 0.22);
  color: #fbbf24;
}

.mod-actions-panel {
  padding: 16px 20px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.mod-empty-pick {
  margin: auto;
  color: #989795;
  text-align: center;
}

.selected-user-banner {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 8px;
  padding: 12px 14px;
}

.selected-user-banner h3 {
  margin: 0;
  font-size: 16px;
}

.selected-user-banner span {
  font-size: 12px;
  color: #989795;
}

.status-pill {
  padding: 3px 8px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 800;
  margin-left: 6px;
}

.status-pill.ban {
  background: #dc2626;
}

.status-pill.mute {
  background: #d97706;
}

.mod-section-box {
  background: #262421;
  border: 1px solid #312e2b;
  border-radius: 8px;
  padding: 14px;
}

.mod-section-box h4 {
  margin: 0 0 10px;
  font-size: 13.5px;
  color: #e5e7eb;
}

.mt-12 {
  margin-top: 12px !important;
}

.roles-checkbox-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
}

.role-check-chip {
  display: flex;
  align-items: center;
  gap: 7px;
  background: #1a1917;
  border: 1px solid #312e2b;
  padding: 6px 10px;
  border-radius: 6px;
  font-size: 12.5px;
  cursor: pointer;
}

.role-check-chip.checked {
  border-color: #81b64c;
  background: rgba(129, 182, 76, 0.16);
}

.role-check-chip.extra-chip.checked {
  border-color: #f59e0b;
  background: rgba(245, 158, 11, 0.16);
}

.role-check-chip.disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.btn-mod-green {
  margin-top: 12px;
  background: #81b64c;
  color: #ffffff;
  border: none;
  padding: 9px 16px;
  border-radius: 6px;
  font-weight: 800;
  font-size: 13px;
  cursor: pointer;
}

.punish-form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 8px;
}

.punish-form-grid select,
.mod-reason-input {
  background: #1a1917;
  border: 1px solid #3c3a37;
  border-radius: 6px;
  padding: 8px 10px;
  color: #ffffff;
  font-size: 13px;
  width: 100%;
  box-sizing: border-box;
}

.punish-btns-row {
  display: flex;
  gap: 8px;
  margin-top: 10px;
  flex-wrap: wrap;
}

.btn-mod-danger {
  background: #dc2626;
  color: #ffffff;
  border: none;
  padding: 8px 14px;
  border-radius: 6px;
  font-weight: 700;
  font-size: 13px;
  cursor: pointer;
}

.btn-mod-secondary {
  background: #312e2b;
  border: 1px solid #45423e;
  color: #ffffff;
  padding: 8px 14px;
  border-radius: 6px;
  font-size: 13px;
  cursor: pointer;
}

/* Небезпечна зона видалення акаунту */
.danger-zone-box {
  border-color: rgba(239, 68, 68, 0.45);
  background: rgba(127, 29, 29, 0.14);
}

.danger-zone-box h4 {
  color: #fca5a5;
}

.danger-zone-note {
  margin: 0 0 10px;
  font-size: 12.5px;
  color: #d1d5db;
  line-height: 1.45;
}

.delete-account-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.btn-mod-hard-delete {
  background: #b91c1c;
  color: #ffffff;
  border: 1px solid #ef4444;
  padding: 8px 14px;
  border-radius: 6px;
  font-weight: 800;
  font-size: 13px;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s;
}

.btn-mod-hard-delete:hover:not(:disabled) {
  background: #dc2626;
}

.btn-mod-hard-delete:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

@media (max-width: 760px) {
  .mod-body-grid {
    grid-template-columns: 1fr;
  }
  .roles-checkbox-grid {
    grid-template-columns: 1fr;
  }
  .delete-account-row {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>