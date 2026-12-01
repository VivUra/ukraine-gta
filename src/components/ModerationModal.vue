<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import {
  ROLES_HIERARCHY,
  EXTRA_BADGES,
  getUserRolesList,
  normalizeUserRoles,
  getRoleLevel,
  canAccessModeration,
  getExtraBadgeInfo
} from '../rolesConfig.js'
import { currentUser, assignUserRoles, punishUser, unpunishUser } from '../utils/storage.js'
import { allUsersList, initForumListeners, deleteUserAccount } from '../forumStore.js'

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

// Підтвердження видалення акаунту (лише для Головного розробника)
const deleteConfirmNick = ref('')
const isDeletingUser = ref(false)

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
})

const hasAccess = computed(() => canAccessModeration(currentUser.value))
const myLevel = computed(() => getRoleLevel(currentUser.value))

// Перевірка виключно на роль «Головний розробник» (lead_dev, level 14)
const isLeadDeveloper = computed(() => {
  if (!currentUser.value) return false
  const roles = normalizeUserRoles(currentUser.value)
  return roles.includes('lead_dev') || myLevel.value >= 14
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
  await assignUserRoles(selectedUser.value.id, selectedRoles.value, selectedBadges.value)
  showSuccess(`Ролі гравця ${selectedUser.value.nickname} оновлено!`)
}

const handleApplyPunishment = async () => {
  if (!selectedUser.value || !hasAccess.value) return
  await punishUser(selectedUser.value.id, {
    type: punishType.value,
    durationMinutes: Number(punishDuration.value),
    reason: punishReason.value
  })
  showSuccess(
    punishType.value === 'ban'
      ? `Гравця ${selectedUser.value.nickname} заблоковано.`
      : `Гравцю ${selectedUser.value.nickname} видано мут.`
  )
  punishReason.value = ''
}

const handleRemovePunishment = async (type) => {
  if (!selectedUser.value || !hasAccess.value) return
  await unpunishUser(selectedUser.value.id, type)
  showSuccess(type === 'ban' ? 'Бан знято!' : 'Мут знято!')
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
      </div>

      <div v-if="statusToast" class="mod-toast">
        ✓ {{ statusToast }}
      </div>

      <div class="mod-body-grid">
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
                <span class="mu-elo">{{ u.elo || 1200 }}</span>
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
            Оберіть гравця зі списку ліворуч, щоб змінити ролі або видати покарання.
          </div>

          <template v-else>
            <div class="selected-user-banner">
              <div>
                <h3>{{ selectedUser.nickname }}</h3>
                <span>Elo: {{ selectedUser.elo || 1200 }} • Бали: {{ selectedUser.points || 10 }}</span>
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

            <!-- Вкладка 1: Видача ролей -->
            <div v-if="activeModTab === 'roles'" class="mod-section-box">
              <h4>1. Основні ролі та розряди (можна обрати декілька)</h4>
              <div class="roles-checkbox-grid">
                <label
                  v-for="role in ROLES_HIERARCHY"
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
                  <span>{{ role.level }}. {{ role.label }}</span>
                </label>
              </div>

              <h4 class="mt-12">2. Додаткові ролі</h4>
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
                  <span>★ {{ badge.label }}</span>
                </label>
              </div>

              <button type="button" class="btn-mod-green" @click="handleSaveRoles">
                Зберегти обрані ролі
              </button>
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