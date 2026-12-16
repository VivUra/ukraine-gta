<script setup>
import { ref, computed, onMounted } from 'vue'
import { Icon } from '@iconify/vue'
import { currentUser, spendKarbovantsi } from '../utils/storage.js'
import {
  fideRequests,
  initFideRequestsListener,
  processHighResImageFile,
  submitFideRequest
} from '../utils/fideRequestsStore.js'

const emit = defineEmits(['open-donate'])

const FIDE_REQUEST_COST = 50
const goalType = ref('photo') // 'photo' | 'register'

// Поля форми
const fullNameUa = ref('')
const fullNameLat = ref('')
const fideId = ref('')
const birthDate = ref('')
const regionCity = ref('')
const gender = ref('M')
const federation = ref('UKR')
const contactInfo = ref('')

// Файли
const profilePhoto = ref(null) // { dataUrl, fileName, resolution }
const idDocumentPhoto = ref(null) // { dataUrl, fileName, resolution }

const isSubmitting = ref(false)
const formError = ref('')
const formSuccess = ref('')
const notEnoughKrb = ref(false)

onMounted(() => {
  initFideRequestsListener()
})

const userKarbovantsi = computed(() => Number(currentUser.value?.karbovantsi ?? 0))
const hasEnoughKarbovantsi = computed(() => userKarbovantsi.value >= FIDE_REQUEST_COST)

const openAuthModal = () => {
  window.dispatchEvent(new CustomEvent('open-chess-auth', { detail: { tab: 'login' } }))
}

const myRequests = computed(() => {
  const myNick = currentUser.value?.nickname?.toLowerCase()
  if (!myNick) return []
  return fideRequests.value.filter(
    (r) => r.applicantUsername?.toLowerCase() === myNick
  )
})

const handleFileUpload = async (event, targetType) => {
  formError.value = ''
  const file = event.target.files?.[0]
  if (!file) return

  try {
    const processed = await processHighResImageFile(file)
    if (targetType === 'profile') {
      profilePhoto.value = processed
    } else {
      idDocumentPhoto.value = processed
    }
  } catch (err) {
    formError.value = err.message || 'Помилка обробки файлу.'
  }
}

const resetForm = () => {
  fullNameUa.value = ''
  fullNameLat.value = ''
  fideId.value = ''
  birthDate.value = ''
  regionCity.value = ''
  gender.value = 'M'
  federation.value = 'UKR'
  contactInfo.value = ''
  profilePhoto.value = null
  idDocumentPhoto.value = null
}

const handleSubmit = async () => {
  formError.value = ''
  formSuccess.value = ''
  notEnoughKrb.value = false

  if (!currentUser.value) {
    openAuthModal()
    return
  }

  // Перевірка балансу Карбованців (50 К)
  if (!hasEnoughKarbovantsi.value) {
    notEnoughKrb.value = true
    formError.value = `Недостатньо Карбованців! Для подання заявки потрібно ${FIDE_REQUEST_COST} К, а на вашому рахунку лише ${userKarbovantsi.value} К.`
    return
  }

  if (goalType.value === 'photo') {
    if (!fullNameUa.value.trim() || !fullNameLat.value.trim()) {
      formError.value = 'Вкажіть ПІБ гравця українською та латиницею.'
      return
    }
    if (!birthDate.value || !regionCity.value.trim()) {
      formError.value = 'Вкажіть дату народження та регіон / місто для ідентифікації в базі.'
      return
    }
    if (!idDocumentPhoto.value) {
      formError.value = 'Додайте копію або фото документа, що посвідчує особу (паспорт або свідоцтво про народження).'
      return
    }
    if (!profilePhoto.value) {
      formError.value = 'Завантажте цифрову фотографію профілю (JPG або PNG).'
      return
    }
  } else {
    if (!fullNameLat.value.trim()) {
      formError.value = 'Вкажіть ПІБ латиницею (за закордонним паспортом або правилами транслітерації).'
      return
    }
    if (!birthDate.value) {
      formError.value = 'Вкажіть дату народження.'
      return
    }
    if (!contactInfo.value.trim()) {
      formError.value = 'Вкажіть контактні дані (телефон, Telegram або Email).'
      return
    }
    if (!idDocumentPhoto.value) {
      formError.value = 'Додайте копію або фото документа, що посвідчує особу та вік (паспорт або свідоцтво про народження).'
      return
    }
  }

  isSubmitting.value = true
  try {
    // 1. Списуємо 50 Карбованців з балансу
    await spendKarbovantsi(FIDE_REQUEST_COST)

    // 2. Надсилаємо заявку
    await submitFideRequest({
      goalType: goalType.value,
      applicantUsername: currentUser.value.nickname,
      applicantRating: currentUser.value.elo || 1200,
      fullNameUa: fullNameUa.value.trim(),
      fullNameLat: fullNameLat.value.trim(),
      fideId: fideId.value.trim(),
      birthDate: birthDate.value,
      regionCity: regionCity.value.trim(),
      gender: gender.value,
      federation: federation.value.trim().toUpperCase() || 'UKR',
      contactInfo: contactInfo.value.trim(),
      profilePhoto: profilePhoto.value,
      idDocumentPhoto: idDocumentPhoto.value
    })

    resetForm()
    formSuccess.value =
      `Анкету успішно надіслано! З вашого балансу списано ${FIDE_REQUEST_COST} К. Заявку передано Головному розробнику на перевірку.`
  } catch (err) {
    if (err?.code === 'INSUFFICIENT_KARBOVANTSI') {
      notEnoughKrb.value = true
      formError.value = err.message
    } else {
      formError.value = 'Помилка під час збереження заявки: ' + (err.message || 'спробуйте ще раз.')
    }
  } finally {
    isSubmitting.value = false
  }
}

const statusMeta = (status) => {
  switch (status) {
    case 'approved':
      return { label: 'Схвалено / Передано в FIDE', cls: 'st-approved' }
    case 'clarification':
      return { label: 'Потрібні уточнення', cls: 'st-clarify' }
    case 'rejected':
      return { label: 'Відхилено', cls: 'st-rejected' }
    default:
      return { label: 'На розгляді', cls: 'st-pending' }
  }
}

const formatDate = (ts) => {
  if (!ts) return ''
  return new Date(ts).toLocaleString('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}
</script>

<template>
  <div class="fide-page-wrap">
    <div class="container">
      <!-- ЗАГОЛОВОК -->
      <div class="fide-hero-header">
        <div class="fide-badge-pill">🌐 Офіційна анкета FIDE / ФШУ • Вартість: 50 🪙 К</div>
        <h1>Профіль та фото <span class="accent-green">FIDE</span></h1>
        <p>
          Подайте заявку на додавання офіційної фотографії до вашого профілю в базі FIDE або на первинну реєстрацію міжнародного FIDE ID.
        </p>
      </div>

      <!-- ПЕРЕМИКАЧ МЕТИ ЗАЯВКИ -->
      <div class="goal-tabs-grid">
        <button
          type="button"
          class="goal-tab-card"
          :class="{ active: goalType === 'photo' }"
          @click="goalType = 'photo'; formError = ''; formSuccess = ''; notEnoughKrb = false"
        >
          <div class="goal-icon">📸</div>
          <div class="goal-text">
            <strong>Фото для профілю FIDE</strong>
            <span>Додати або оновити фотографію у вже існуючому профілі • 50 К</span>
          </div>
        </button>

        <button
          type="button"
          class="goal-tab-card"
          :class="{ active: goalType === 'register' }"
          @click="goalType = 'register'; formError = ''; formSuccess = ''; notEnoughKrb = false"
        >
          <div class="goal-icon">🪪</div>
          <div class="goal-text">
            <strong>Первинна реєстрація FIDE ID</strong>
            <span>Отримання нового міжнародного ідентифікатора FIDE • 50 К</span>
          </div>
        </button>
      </div>

      <!-- ОСНОВНА СІТКА: ФОРМА + ПАМ'ЯТКА -->
      <div class="fide-main-grid">
        <!-- ЛІВА КОЛОНКА: ФОРМА -->
        <form class="fide-form-card" @submit.prevent="handleSubmit">
          <div v-if="!currentUser" class="auth-warning-box">
            <span>🔒 Щоб подати анкету та відстежувати її статус, увійдіть в акаунт Chess.ua.</span>
            <button type="button" class="btn-mini-login" @click="openAuthModal">
              Увійти
            </button>
          </div>

          <!-- БАНЕР ВАРТОСТІ ТА БАЛАНСУ КАРБОВАНЦІВ -->
          <div v-else class="krb-cost-banner" :class="{ insufficient: !hasEnoughKarbovantsi }">
            <div class="krb-cost-info">
              <span>🪙 Вартість подання заявки: <strong>{{ FIDE_REQUEST_COST }} К</strong></span>
              <small>Ваш поточний баланс: <strong>{{ userKarbovantsi }} К</strong></small>
            </div>
            <button
              v-if="!hasEnoughKarbovantsi"
              type="button"
              class="btn-go-donate"
              @click="$emit('open-donate')"
            >
              💚 Поповнити (Донат)
            </button>
          </div>

          <h3>
            {{
              goalType === 'photo'
                ? 'Анкета на додавання фото профілю FIDE'
                : 'Анкета на первинну реєстрацію FIDE ID'
            }}
          </h3>

          <!-- ПОЛЯ ДЛЯ МЕТИ: ФОТО ПРОФІЛЮ -->
          <template v-if="goalType === 'photo'">
            <div class="form-row-2">
              <div class="field-group">
                <label>ПІБ гравця (українською) <span class="req">*</span></label>
                <input
                  v-model="fullNameUa"
                  type="text"
                  placeholder="Напр.: Коваленко Олександр Петрович"
                />
              </div>

              <div class="field-group">
                <label>ПІБ гравця (латиницею, як у базі) <span class="req">*</span></label>
                <input
                  v-model="fullNameLat"
                  type="text"
                  placeholder="Напр.: Kovalenko Oleksandr"
                />
              </div>
            </div>

            <div class="form-row-2">
              <div class="field-group">
                <label>FIDE ID (якщо вже присвоєний)</label>
                <input
                  v-model="fideId"
                  type="text"
                  placeholder="Напр.: 14199999"
                />
              </div>

              <div class="field-group">
                <label>Дата народження <span class="req">*</span></label>
                <input v-model="birthDate" type="date" />
              </div>
            </div>

            <div class="field-group">
              <label>Регіон / місто (для швидкої ідентифікації в базі) <span class="req">*</span></label>
              <input
                v-model="regionCity"
                type="text"
                placeholder="Напр.: Київська обл., м. Київ або м. Тернопіль"
              />
            </div>

            <!-- ДОКУМЕНТ ЩО ПОСВІДЧУЄ ОСОБУ -->
            <div class="field-group">
              <label>
                Копія або фото документа, що посвідчує особу (паспорт або свідоцтво про народження) <span class="req">*</span>
              </label>
              <label class="upload-dropzone">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  @change="handleFileUpload($event, 'document')"
                />
                <div v-if="!idDocumentPhoto" class="drop-placeholder">
                  <Icon icon="mdi:card-account-details-outline" class="drop-ico" />
                  <span>Завантажте чітке фото паспорта або свідоцтва про народження</span>
                  <small>Дані документа бачить виключно Головний розробник</small>
                </div>
                <div v-else class="drop-preview-row">
                  <img :src="idDocumentPhoto.dataUrl" alt="Document" class="thumb-img" />
                  <div class="thumb-meta">
                    <strong>{{ idDocumentPhoto.fileName }}</strong>
                    <span>Роздільна здатність: {{ idDocumentPhoto.resolution }}</span>
                    <small class="change-link">Натисніть, щоб замінити документ</small>
                  </div>
                </div>
              </label>
            </div>

            <div class="field-group">
              <label>Фотографія для профілю FIDE (JPG або PNG у високій якості) <span class="req">*</span></label>
              <label class="upload-dropzone">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  @change="handleFileUpload($event, 'profile')"
                />
                <div v-if="!profilePhoto" class="drop-placeholder">
                  <Icon icon="mdi:image-plus" class="drop-ico" />
                  <span>Натисніть, щоб обрати фото профілю (оригінал без стиснення)</span>
                  <small>Формати: JPG, PNG • Портретне фото на світлому фоні</small>
                </div>
                <div v-else class="drop-preview-row">
                  <img :src="profilePhoto.dataUrl" alt="Preview" class="thumb-img" />
                  <div class="thumb-meta">
                    <strong>{{ profilePhoto.fileName }}</strong>
                    <span>Роздільна здатність: {{ profilePhoto.resolution }}</span>
                    <small class="change-link">Натисніть, щоб замінити файл</small>
                  </div>
                </div>
              </label>
            </div>
          </template>

          <!-- ПОЛЯ ДЛЯ МЕТИ: ПЕРВИННА РЕЄСТРАЦІЯ FIDE ID -->
          <template v-else>
            <div class="form-row-2">
              <div class="field-group">
                <label>ПІБ латиницею (за закордонним паспортом / транслітерацією) <span class="req">*</span></label>
                <input
                  v-model="fullNameLat"
                  type="text"
                  placeholder="Напр.: Kovalenko Oleksandr"
                />
              </div>

              <div class="field-group">
                <label>ПІБ українською (за бажанням)</label>
                <input
                  v-model="fullNameUa"
                  type="text"
                  placeholder="Напр.: Коваленко Олександр Петрович"
                />
              </div>
            </div>

            <div class="form-row-3">
              <div class="field-group">
                <label>Дата народження <span class="req">*</span></label>
                <input v-model="birthDate" type="date" />
              </div>

              <div class="field-group">
                <label>Стать <span class="req">*</span></label>
                <select v-model="gender">
                  <option value="M">Чоловіча (M)</option>
                  <option value="F">Жіноча (F)</option>
                </select>
              </div>

              <div class="field-group">
                <label>Країна / федерація <span class="req">*</span></label>
                <input v-model="federation" type="text" maxlength="3" placeholder="UKR" />
              </div>
            </div>

            <div class="form-row-2">
              <div class="field-group">
                <label>Регіон / місто</label>
                <input
                  v-model="regionCity"
                  type="text"
                  placeholder="Напр.: м. Львів"
                />
              </div>

              <div class="field-group">
                <label>Контактні дані (Телефон / Telegram / Email) <span class="req">*</span></label>
                <input
                  v-model="contactInfo"
                  type="text"
                  placeholder="Напр.: @username або +380..."
                />
              </div>
            </div>

            <!-- ДОКУМЕНТ ЩО ПОСВІДЧУЄ ОСОБУ -->
            <div class="field-group">
              <label>
                Копія або фото документа, що посвідчує особу та вік (паспорт або свідоцтво про народження) <span class="req">*</span>
              </label>
              <label class="upload-dropzone">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  @change="handleFileUpload($event, 'document')"
                />
                <div v-if="!idDocumentPhoto" class="drop-placeholder">
                  <Icon icon="mdi:card-account-details-outline" class="drop-ico" />
                  <span>Завантажте чітке фото паспорта або свідоцтва про народження</span>
                  <small>Дані документа бачить виключно Головний розробник</small>
                </div>
                <div v-else class="drop-preview-row">
                  <img :src="idDocumentPhoto.dataUrl" alt="Document" class="thumb-img" />
                  <div class="thumb-meta">
                    <strong>{{ idDocumentPhoto.fileName }}</strong>
                    <span>Роздільна здатність: {{ idDocumentPhoto.resolution }}</span>
                    <small class="change-link">Натисніть, щоб замінити документ</small>
                  </div>
                </div>
              </label>
            </div>

            <!-- ОПЦІОНАЛЬНЕ ФОТО ПРОФІЛЮ -->
            <div class="field-group">
              <label>Фотографія для профілю FIDE (необов’язково — можна подати разом із пакетом документів)</label>
              <label class="upload-dropzone optional">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  @change="handleFileUpload($event, 'profile')"
                />
                <div v-if="!profilePhoto" class="drop-placeholder">
                  <Icon icon="mdi:camera-plus-outline" class="drop-ico" />
                  <span>Додати фото профілю (JPG / PNG, за бажанням)</span>
                </div>
                <div v-else class="drop-preview-row">
                  <img :src="profilePhoto.dataUrl" alt="Profile" class="thumb-img" />
                  <div class="thumb-meta">
                    <strong>{{ profilePhoto.fileName }}</strong>
                    <span>Роздільна здатність: {{ profilePhoto.resolution }}</span>
                    <small class="change-link">Натисніть, щоб замінити фото</small>
                  </div>
                </div>
              </label>
            </div>
          </template>

          <div v-if="formError" class="alert-error">
            <div>⚠️ {{ formError }}</div>
            <button
              v-if="notEnoughKrb || (currentUser && !hasEnoughKarbovantsi)"
              type="button"
              class="btn-go-donate-inline"
              @click="$emit('open-donate')"
            >
              💚 Перейти на сторінку донату та поповнити Карбованці
            </button>
          </div>
          <div v-if="formSuccess" class="alert-success">✅ {{ formSuccess }}</div>

          <button
            v-if="currentUser && !hasEnoughKarbovantsi"
            type="button"
            class="btn-submit-donate"
            @click="$emit('open-donate')"
          >
            <span>💚 Недостатньо Карбованців ({{ userKarbovantsi }} / 50 К) — Задонатити</span>
          </button>

          <button v-else type="submit" class="btn-submit-fide" :disabled="isSubmitting">
            <Icon icon="mdi:send-check" />
            <span>
              {{
                isSubmitting
                  ? 'Списуємо 50 К та надсилаємо...'
                  : `Надіслати заявку (${FIDE_REQUEST_COST} К)`
              }}
            </span>
          </button>
        </form>

        <!-- ПРАВА КОЛОНКА: ВИМОГИ ТА ПАМ'ЯТКА -->
        <aside class="fide-info-sidebar">
          <div class="info-box">
            <h4>📋 Вимоги до оформлення</h4>
            <template v-if="goalType === 'photo'">
              <ul>
                <li><strong>Вартість подання:</strong> 50 Карбованців (списуються автоматично при відправці анкети).</li>
                <li><strong>Цифрове фото:</strong> JPG або PNG у високій якості, без стиснення месенджерами (Telegram/Viber).</li>
                <li><strong>Документ:</strong> фото паспорта або свідоцтва про народження для підтвердження особи власника профілю.</li>
                <li><strong>ПІБ гравця:</strong> українською та латиницею точно так, як записано в документах і базі FIDE.</li>
                <li><strong>FIDE ID:</strong> вкажіть чинний код, якщо він уже присвоєний.</li>
                <li><strong>Ідентифікація:</strong> дата народження та регіон / місто для швидкого пошуку в реєстрі.</li>
              </ul>
            </template>
            <template v-else>
              <ul>
                <li><strong>Вартість подання:</strong> 50 Карбованців (списуються автоматично при відправці анкети).</li>
                <li><strong>Документ:</strong> фото або скан паспорта чи свідоцтва про народження, що підтверджує особу та вік.</li>
                <li><strong>ПІБ латиницею:</strong> за закордонним паспортом або чинними правилами транслітерації.</li>
                <li><strong>Обов’язкові дані:</strong> дата народження, стать, федерація (<strong>UKR</strong>) та контакти.</li>
                <li><strong>Фотографія:</strong> не є обов’язковою для створення FIDE ID, але її можна додати одразу разом із документами.</li>
              </ul>
            </template>
          </div>

          <div class="info-box privacy-note">
            <h4>🛡️ Конфіденційність даних</h4>
            <p>
              Усі завантажені фотографії та копії документів передаються закритим каналом виключно <strong>Головному розробнику</strong> для опрацювання заявки.
            </p>
          </div>
        </aside>
      </div>

      <!-- МОЇ ПОДАНІ ЗАЯВКИ -->
      <div v-if="currentUser && myRequests.length" class="my-requests-section">
        <h3>Мої подані заявки ({{ myRequests.length }})</h3>
        <div class="my-requests-list">
          <div v-for="req in myRequests" :key="req.id" class="my-req-card">
            <div class="my-req-top">
              <span class="req-type-tag">
                {{ req.goalType === 'photo' ? '📸 Фото профілю FIDE' : '🪪 Реєстрація FIDE ID' }}
              </span>
              <span class="req-status-badge" :class="statusMeta(req.status).cls">
                {{ statusMeta(req.status).label }}
              </span>
            </div>

            <div class="my-req-body">
              <strong>{{ req.fullNameLat }}</strong>
              <span v-if="req.fullNameUa"> ({{ req.fullNameUa }})</span>
              <div class="my-req-sub">
                Дата нар.: {{ req.birthDate }} • Федерація: {{ req.federation || 'UKR' }}
                <span v-if="req.assignedFideId || req.fideId">
                  • FIDE ID: <strong>{{ req.assignedFideId || req.fideId }}</strong>
                </span>
              </div>
              <div v-if="req.adminNote" class="admin-reply-note">
                💬 Коментар розробника: <strong>{{ req.adminNote }}</strong>
              </div>
            </div>

            <div class="my-req-date">{{ formatDate(req.createdAt) }}</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
<style scoped>
.fide-page-wrap {
  padding: 36px 0 64px;
  min-height: 80vh;
}

.fide-hero-header {
  text-align: center;
  max-width: 720px;
  margin: 0 auto 30px;
}

.fide-badge-pill {
  display: inline-block;
  background: rgba(129, 182, 76, 0.14);
  border: 1px solid rgba(129, 182, 76, 0.45);
  color: #a3e635;
  font-size: 12px;
  font-weight: 800;
  padding: 5px 14px;
  border-radius: 999px;
  margin-bottom: 12px;
}

.fide-hero-header h1 {
  font-size: 34px;
  font-weight: 900;
  margin-bottom: 10px;
}

.accent-green {
  color: #81b64c;
}

.fide-hero-header p {
  color: #b8b6b3;
  font-size: 14.5px;
  line-height: 1.55;
}

.goal-tabs-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
  max-width: 960px;
  margin: 0 auto 26px;
}

.goal-tab-card {
  display: flex;
  align-items: center;
  gap: 14px;
  background: #262421;
  border: 2px solid #35322e;
  border-radius: 12px;
  padding: 16px 18px;
  text-align: left;
  color: #ffffff;
  cursor: pointer;
  transition: all 0.15s ease;
}

.goal-tab-card:hover {
  border-color: #57534e;
}

.goal-tab-card.active {
  background: #2a2d24;
  border-color: #81b64c;
  box-shadow: 0 8px 24px rgba(129, 182, 76, 0.16);
}

.goal-icon {
  font-size: 28px;
  flex-shrink: 0;
}

.goal-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.goal-text strong {
  font-size: 15.5px;
  font-weight: 900;
}

.goal-text span {
  font-size: 12.5px;
  color: #a8a6a3;
}

.fide-main-grid {
  display: grid;
  grid-template-columns: 1fr 310px;
  gap: 24px;
  max-width: 960px;
  margin: 0 auto;
  align-items: start;
}

.fide-form-card {
  background: #262421;
  border: 1px solid #36332f;
  border-radius: 14px;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.fide-form-card h3 {
  font-size: 19px;
  font-weight: 900;
  border-bottom: 1px solid #35322e;
  padding-bottom: 12px;
}

.auth-warning-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid #f59e0b;
  color: #fde68a;
  padding: 10px 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 700;
}

.btn-mini-login {
  background: #81b64c;
  color: #ffffff;
  border: none;
  border-radius: 6px;
  padding: 6px 14px;
  font-weight: 800;
  cursor: pointer;
}

.form-row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}

.form-row-3 {
  display: grid;
  grid-template-columns: 1.2fr 1fr 0.8fr;
  gap: 14px;
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-group label {
  font-size: 12.5px;
  font-weight: 800;
  color: #d6d3d1;
}

.req {
  color: #ef4444;
}

.field-group input,
.field-group select {
  background: #1a1917;
  border: 1px solid #3d3a36;
  border-radius: 8px;
  padding: 10px 12px;
  color: #ffffff;
  font-size: 13.5px;
  outline: none;
}

.field-group input:focus,
.field-group select:focus {
  border-color: #81b64c;
}

.upload-dropzone {
  display: block;
  background: #1a1917;
  border: 2px dashed #4a4640;
  border-radius: 10px;
  padding: 16px;
  cursor: pointer;
  transition: border-color 0.15s ease;
}

.upload-dropzone:hover {
  border-color: #81b64c;
}

.upload-dropzone.optional {
  border-style: dotted;
}

.drop-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 5px;
  color: #cfcdc9;
  font-size: 13.5px;
  font-weight: 700;
}

.drop-ico {
  font-size: 28px;
  color: #81b64c;
}

.drop-placeholder small {
  color: #8c8a87;
  font-size: 11.5px;
  font-weight: 500;
}

.drop-preview-row {
  display: flex;
  align-items: center;
  gap: 14px;
}

.thumb-img {
  width: 68px;
  height: 68px;
  object-fit: cover;
  border-radius: 8px;
  border: 1px solid #81b64c;
}

.thumb-meta {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12.5px;
}

.thumb-meta strong {
  color: #ffffff;
}

.thumb-meta span {
  color: #a3e635;
}

.change-link {
  color: #989795;
  text-decoration: underline;
}

.alert-error {
  background: rgba(239, 68, 68, 0.15);
  border: 1px solid #ef4444;
  color: #fca5a5;
  padding: 10px 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 700;
}

.alert-success {
  background: rgba(129, 182, 76, 0.16);
  border: 1px solid #81b64c;
  color: #d9f99d;
  padding: 10px 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 700;
}

.btn-submit-fide {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background: #81b64c;
  color: #ffffff;
  border: none;
  border-radius: 8px;
  padding: 13px 20px;
  font-size: 15px;
  font-weight: 900;
  cursor: pointer;
  box-shadow: 0 4px 0 #5d8734;
}

.btn-submit-fide:hover:not(:disabled) {
  background: #95bb4a;
}

.btn-submit-fide:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.fide-info-sidebar {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.info-box {
  background: #262421;
  border: 1px solid #36332f;
  border-radius: 12px;
  padding: 18px;
}

.info-box h4 {
  font-size: 15px;
  font-weight: 900;
  margin-bottom: 10px;
  color: #ffffff;
}

.info-box ul {
  display: flex;
  flex-direction: column;
  gap: 9px;
  font-size: 12.5px;
  color: #c7c5c1;
  line-height: 1.45;
  padding-left: 16px;
  list-style: disc;
}

.info-box.privacy-note p {
  font-size: 12.5px;
  color: #a8a6a3;
  line-height: 1.5;
}

.my-requests-section {
  max-width: 960px;
  margin: 34px auto 0;
}

.my-requests-section h3 {
  font-size: 18px;
  font-weight: 900;
  margin-bottom: 14px;
}

.my-requests-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.my-req-card {
  background: #262421;
  border: 1px solid #36332f;
  border-radius: 10px;
  padding: 14px 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.my-req-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.req-type-tag {
  font-size: 12.5px;
  font-weight: 800;
  color: #e5e7eb;
}

.req-status-badge {
  font-size: 11.5px;
  font-weight: 800;
  padding: 3px 10px;
  border-radius: 999px;
}

.st-pending {
  background: rgba(245, 158, 11, 0.16);
  color: #fbbf24;
}

.st-approved {
  background: rgba(129, 182, 76, 0.2);
  color: #a3e635;
}

.st-clarify {
  background: rgba(56, 189, 248, 0.18);
  color: #7dd3fc;
}

.st-rejected {
  background: rgba(239, 68, 68, 0.18);
  color: #fca5a5;
}

.my-req-sub {
  font-size: 12.5px;
  color: #989795;
  margin-top: 2px;
}

.admin-reply-note {
  margin-top: 6px;
  background: #1a1917;
  border-left: 3px solid #81b64c;
  padding: 6px 10px;
  font-size: 12.5px;
  color: #d6d3d1;
}

.my-req-date {
  font-size: 11px;
  color: #787673;
}

@media (max-width: 820px) {
  .goal-tabs-grid,
  .fide-main-grid,
  .form-row-2,
  .form-row-3 {
    grid-template-columns: 1fr;
  }
}

.krb-cost-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: rgba(250, 204, 21, 0.12);
  border: 1px solid rgba(250, 204, 21, 0.4);
  border-radius: 10px;
  padding: 12px 14px;
}

.krb-cost-banner.insufficient {
  background: rgba(239, 68, 68, 0.14);
  border-color: rgba(239, 68, 68, 0.55);
}

.krb-cost-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 13.5px;
  color: #fef08a;
}

.krb-cost-banner.insufficient .krb-cost-info {
  color: #fecaca;
}

.krb-cost-info small {
  font-size: 12px;
  opacity: 0.9;
}

.btn-go-donate,
.btn-go-donate-inline {
  background: #81b64c;
  color: #ffffff;
  border: none;
  border-radius: 7px;
  padding: 8px 14px;
  font-size: 12.5px;
  font-weight: 800;
  cursor: pointer;
  white-space: nowrap;
}

.btn-go-donate-inline {
  margin-top: 8px;
  display: inline-block;
}

.btn-submit-donate {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background: linear-gradient(135deg, #f59e0b, #d97706);
  color: #ffffff;
  border: none;
  border-radius: 8px;
  padding: 13px 20px;
  font-size: 14.5px;
  font-weight: 900;
  cursor: pointer;
  box-shadow: 0 4px 0 #92400e;
}

.btn-submit-donate:hover {
  filter: brightness(1.07);
}
</style>