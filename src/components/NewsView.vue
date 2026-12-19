<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp
} from 'firebase/firestore'
import { db } from '../firebase.js'
import { currentUser } from '../utils/storage.js'
import { normalizeUserRoles, getRoleLevel } from '../rolesConfig.js'

const emit = defineEmits(['open-profile'])

const newsList = ref([])
const isLoading = ref(true)
const activeCategory = ref('all')
const searchQuery = ref('')

// Модальне вікно читання повної статті
const readingArticle = ref(null)

// Модальне вікно публікації новини (лише для Редактора новин / ГР)
const showCreateModal = ref(false)
const isPublishing = ref(false)
const publishError = ref('')
const formTitle = ref('')
const formCategory = ref('Новини')
const formSummary = ref('')
const formContent = ref('')
const formImageUrl = ref('')
const formPinned = ref(false)

const categories = ['all', 'Новини', 'Турніри', 'Статті', 'Оновлення']

// Перевірка прав: лише «Редактор новин» (extraBadges: 'news_editor') або «Головний розробник» (lead_dev / level 20)
const canManageNews = computed(() => {
  const user = currentUser.value
  if (!user) return false
  const roles = normalizeUserRoles(user)
  const badges = Array.isArray(user.extraBadges) ? user.extraBadges : []
  const isLeadDev = roles.includes('lead_dev') || getRoleLevel(user) >= 20
  const isNewsEditor = badges.includes('news_editor')
  return isLeadDev || isNewsEditor
})

let unsubNews = null

onMounted(() => {
  const q = query(collection(db, 'chess_news'), orderBy('createdAtMs', 'desc'))
  unsubNews = onSnapshot(
    q,
    (snap) => {
      newsList.value = snap.docs.map((d) => ({
        id: d.id,
        ...d.data()
      }))
      isLoading.value = false
    },
    (err) => {
      console.error('Помилка завантаження новин:', err)
      isLoading.value = false
    }
  )
})

onUnmounted(() => {
  if (unsubNews) unsubNews()
})

const filteredNews = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return [...newsList.value]
    .filter((item) => {
      const matchCat =
        activeCategory.value === 'all' || item.category === activeCategory.value
      const matchQuery =
        !q ||
        item.title?.toLowerCase().includes(q) ||
        item.summary?.toLowerCase().includes(q) ||
        item.content?.toLowerCase().includes(q)
      return matchCat && matchQuery
    })
    .sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) {
        return a.pinned ? -1 : 1
      }
      return (b.createdAtMs || 0) - (a.createdAtMs || 0)
    })
})

const openCreateModal = () => {
  publishError.value = ''
  formTitle.value = ''
  formCategory.value = 'Новини'
  formSummary.value = ''
  formContent.value = ''
  formImageUrl.value = ''
  formPinned.value = false
  showCreateModal.value = true
}

const handlePublish = async () => {
  if (!canManageNews.value || isPublishing.value) return
  if (!formTitle.value.trim() || !formContent.value.trim()) {
    publishError.value = 'Заповніть заголовок та текст публікації.'
    return
  }

  isPublishing.value = true
  publishError.value = ''
  try {
    await addDoc(collection(db, 'chess_news'), {
      title: formTitle.value.trim(),
      category: formCategory.value,
      summary:
        formSummary.value.trim() ||
        formContent.value.trim().slice(0, 160) + (formContent.value.trim().length > 160 ? '...' : ''),
      content: formContent.value.trim(),
      imageUrl: formImageUrl.value.trim(),
      pinned: formPinned.value,
      authorNickname: currentUser.value?.nickname || 'Редакція Chess.ua',
      authorAvatar: currentUser.value?.avatarUrl || '',
      createdAtMs: Date.now(),
      createdAt: serverTimestamp()
    })
    showCreateModal.value = false
  } catch (err) {
    publishError.value = err?.message || 'Не вдалося опублікувати новину.'
  } finally {
    isPublishing.value = false
  }
}

const handleDelete = async (article) => {
  if (!canManageNews.value) return
  if (!confirm(`Видалити публікацію «${article.title}»?`)) return
  try {
    await deleteDoc(doc(db, 'chess_news', article.id))
    if (readingArticle.value?.id === article.id) {
      readingArticle.value = null
    }
  } catch (err) {
    alert(err?.message || 'Помилка під час видалення.')
  }
}

const formatDate = (ms) => {
  if (!ms) return ''
  return new Date(ms).toLocaleDateString('uk-UA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}
</script>

<template>
  <div class="news-page">
    <!-- Шапка розділу -->
    <div class="news-hero">
      <div class="hero-left">
        <div class="hero-pill">📰 Спільнота Chess.ua</div>
        <h1>Новини та статті</h1>
        <p>
          Офіційні оголошення платформи, анонси турнірів, оновлення та авторські матеріали від
          редакції Chess.ua.
        </p>
      </div>

      <button
        v-if="canManageNews"
        type="button"
        class="btn-publish-news"
        @click="openCreateModal"
      >
        ✍️ + Опублікувати новину
      </button>
    </div>

    <!-- Фільтри та пошук -->
    <div class="news-toolbar">
      <div class="category-chips">
        <button
          v-for="cat in categories"
          :key="cat"
          type="button"
          class="cat-chip"
          :class="{ active: activeCategory === cat }"
          @click="activeCategory = cat"
        >
          {{ cat === 'all' ? 'Усі матеріали' : cat }}
        </button>
      </div>

      <input
        v-model="searchQuery"
        type="text"
        class="news-search-input"
        placeholder="🔍 Пошук новин..."
      />
    </div>

    <!-- Стани завантаження / порожньо -->
    <div v-if="isLoading" class="news-state-box">
      Завантаження новин...
    </div>

    <div v-else-if="filteredNews.length === 0" class="news-state-box">
      <p>Публікацій поки що немає.</p>
      <button
        v-if="canManageNews"
        type="button"
        class="btn-publish-news mt-10"
        @click="openCreateModal"
      >
        Створити першу новину
      </button>
    </div>

    <!-- Сітка новин -->
    <div v-else class="news-grid">
      <article
        v-for="item in filteredNews"
        :key="item.id"
        class="news-card"
        :class="{ pinned: item.pinned }"
        @click="readingArticle = item"
      >
        <div v-if="item.imageUrl" class="card-cover">
          <img :src="item.imageUrl" :alt="item.title" loading="lazy" />
        </div>

        <div class="card-body">
          <div class="card-tags-row">
            <span class="cat-badge">{{ item.category || 'Новини' }}</span>
            <span v-if="item.pinned" class="pin-badge">📌 Закріплено</span>
          </div>

          <h2 class="card-title">{{ item.title }}</h2>
          <p class="card-summary">{{ item.summary }}</p>

          <div class="card-footer">
            <div
              class="author-info"
              @click.stop="emit('open-profile', item.authorNickname)"
            >
              <div class="author-ava">
                <img v-if="item.authorAvatar" :src="item.authorAvatar" alt="Avatar" />
                <span v-else>{{ item.authorNickname?.charAt(0).toUpperCase() || 'R' }}</span>
              </div>
              <div>
                <div class="author-nick">{{ item.authorNickname }}</div>
                <div class="pub-date">{{ formatDate(item.createdAtMs) }}</div>
              </div>
            </div>

            <button
              v-if="canManageNews"
              type="button"
              class="btn-del-small"
              title="Видалити"
              @click.stop="handleDelete(item)"
            >
              🗑️
            </button>
          </div>
        </div>
      </article>
    </div>

    <!-- Модальне вікно читання повної статті -->
    <div
      v-if="readingArticle"
      class="news-modal-backdrop"
      @click.self="readingArticle = null"
    >
      <div class="news-read-modal">
        <button type="button" class="modal-close-x" @click="readingArticle = null">✕</button>

        <div v-if="readingArticle.imageUrl" class="read-cover">
          <img :src="readingArticle.imageUrl" :alt="readingArticle.title" />
        </div>

        <div class="read-inner">
          <div class="card-tags-row">
            <span class="cat-badge">{{ readingArticle.category || 'Новини' }}</span>
            <span v-if="readingArticle.pinned" class="pin-badge">📌 Закріплено</span>
          </div>

          <h2>{{ readingArticle.title }}</h2>

          <div class="read-meta">
            <button
              type="button"
              class="read-author-link"
              @click="
                emit('open-profile', readingArticle.authorNickname);
                readingArticle = null
              "
            >
              ✍️ {{ readingArticle.authorNickname }}
            </button>
            <span>• {{ formatDate(readingArticle.createdAtMs) }}</span>
          </div>

          <div class="read-content">{{ readingArticle.content }}</div>

          <div v-if="canManageNews" class="read-admin-actions">
            <button
              type="button"
              class="btn-del-article"
              @click="handleDelete(readingArticle)"
            >
              🗑️ Видалити публікацію
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Модальне вікно створення новини (лише для Редактора новин та Головного розробника) -->
    <div
      v-if="showCreateModal && canManageNews"
      class="news-modal-backdrop"
      @click.self="showCreateModal = false"
    >
      <div class="news-create-modal">
        <div class="create-head">
          <h3>✍️ Нова публікація</h3>
          <button type="button" class="modal-close-x inline" @click="showCreateModal = false">✕</button>
        </div>

        <form class="create-form" @submit.prevent="handlePublish">
          <label>
            Заголовок *
            <input
              v-model="formTitle"
              type="text"
              placeholder="Наприклад: Стартує зимовий чемпіонат Chess.ua!"
              required
            />
          </label>

          <div class="form-row-2">
            <label>
              Категорія
              <select v-model="formCategory">
                <option value="Новини">Новини</option>
                <option value="Турніри">Турніри</option>
                <option value="Статті">Статті</option>
                <option value="Оновлення">Оновлення</option>
              </select>
            </label>

            <label>
              Обкладинка (URL зображення, необов'язково)
              <input
                v-model="formImageUrl"
                type="url"
                placeholder="https://i.ibb.co/..."
              />
            </label>
          </div>

          <label>
            Короткий опис (для картки в списку)
            <input
              v-model="formSummary"
              type="text"
              placeholder="1–2 речення про суть новини..."
            />
          </label>

          <label>
            Повний текст новини / статті *
            <textarea
              v-model="formContent"
              rows="8"
              placeholder="Напишіть текст публікації..."
              required
            ></textarea>
          </label>

          <label class="pin-checkbox">
            <input v-model="formPinned" type="checkbox" />
            <span>📌 Закріпити цю новину зверху списку</span>
          </label>

          <div v-if="publishError" class="publish-error">{{ publishError }}</div>

          <div class="create-actions">
            <button
              type="button"
              class="btn-cancel"
              @click="showCreateModal = false"
            >
              Скасувати
            </button>
            <button
              type="submit"
              class="btn-publish-news"
              :disabled="isPublishing"
            >
              {{ isPublishing ? 'Публікація...' : 'Опублікувати' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.news-page {
  max-width: 1100px;
  margin: 0 auto;
  padding: 24px 18px 48px;
  color: #f3f4f6;
}

.news-hero {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
  background: linear-gradient(135deg, #211f1c 0%, #2a2722 65%, #1d2918 100%);
  border: 1px solid #3c3a37;
  border-radius: 16px;
  padding: 26px 28px;
  margin-bottom: 20px;
}

.hero-pill {
  display: inline-block;
  font-size: 12px;
  font-weight: 800;
  color: #a3e635;
  background: rgba(129, 182, 76, 0.16);
  border: 1px solid rgba(129, 182, 76, 0.35);
  padding: 4px 10px;
  border-radius: 999px;
  margin-bottom: 10px;
}

.hero-left h1 {
  margin: 0 0 6px;
  font-size: 26px;
  font-weight: 900;
}

.hero-left p {
  margin: 0;
  color: #a8a29e;
  font-size: 14px;
  max-width: 580px;
}

.btn-publish-news {
  background: #81b64c;
  color: #1a1917;
  border: none;
  border-radius: 8px;
  padding: 10px 18px;
  font-size: 13.5px;
  font-weight: 900;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s ease;
}

.btn-publish-news:hover:not(:disabled) {
  background: #93cc59;
}

.btn-publish-news:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.news-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 18px;
}

.category-chips {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.cat-chip {
  background: #211f1c;
  border: 1px solid #3c3a37;
  color: #cfcdc9;
  padding: 7px 13px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.cat-chip.active {
  background: #81b64c;
  border-color: #81b64c;
  color: #1a1917;
}

.news-search-input {
  background: #211f1c;
  border: 1px solid #3c3a37;
  border-radius: 8px;
  padding: 8px 12px;
  color: #ffffff;
  font-size: 13px;
  min-width: 220px;
}

.news-state-box {
  background: #211f1c;
  border: 1px dashed #3c3a37;
  border-radius: 12px;
  padding: 40px 20px;
  text-align: center;
  color: #989795;
}

.mt-10 {
  margin-top: 10px;
}

.news-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
  gap: 16px;
}

.news-card {
  background: #211f1c;
  border: 1px solid #35322e;
  border-radius: 14px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  cursor: pointer;
  transition: transform 0.15s ease, border-color 0.15s ease;
}

.news-card:hover {
  transform: translateY(-3px);
  border-color: #81b64c;
}

.news-card.pinned {
  border-color: rgba(245, 158, 11, 0.55);
}

.card-cover {
  width: 100%;
  height: 170px;
  overflow: hidden;
  background: #141312;
}

.card-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.card-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  flex: 1;
}

.card-tags-row {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 10px;
  flex-wrap: wrap;
}

.cat-badge {
  background: rgba(129, 182, 76, 0.18);
  color: #a3e635;
  font-size: 11px;
  font-weight: 800;
  padding: 3px 8px;
  border-radius: 5px;
}

.pin-badge {
  background: rgba(245, 158, 11, 0.2);
  color: #fbbf24;
  font-size: 11px;
  font-weight: 800;
  padding: 3px 8px;
  border-radius: 5px;
}

.card-title {
  margin: 0 0 8px;
  font-size: 17px;
  font-weight: 800;
  line-height: 1.3;
  color: #ffffff;
}

.card-summary {
  margin: 0 0 16px;
  font-size: 13.5px;
  color: #a8a29e;
  line-height: 1.45;
  flex: 1;
}

.card-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-top: 1px solid #2e2b27;
  padding-top: 12px;
}

.author-info {
  display: flex;
  align-items: center;
  gap: 9px;
}

.author-ava {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: #312e2b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  font-size: 13px;
  color: #81b64c;
  overflow: hidden;
}

.author-ava img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.author-nick {
  font-size: 12.5px;
  font-weight: 700;
  color: #e5e7eb;
}

.pub-date {
  font-size: 11px;
  color: #989795;
}

.btn-del-small {
  background: transparent;
  border: 1px solid #3c3a37;
  border-radius: 6px;
  padding: 5px 8px;
  cursor: pointer;
}

.btn-del-small:hover {
  border-color: #ef4444;
  background: rgba(239, 68, 68, 0.16);
}

/* Модальні вікна */
.news-modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.84);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 4200;
  padding: 16px;
}

.news-read-modal,
.news-create-modal {
  background: #211f1c;
  border: 1px solid #3c3a37;
  border-radius: 14px;
  width: 100%;
  max-width: 760px;
  max-height: 90vh;
  overflow-y: auto;
  position: relative;
  color: #ffffff;
}

.modal-close-x {
  position: absolute;
  top: 12px;
  right: 12px;
  background: rgba(20, 19, 18, 0.8);
  border: 1px solid #45423e;
  color: #ffffff;
  width: 34px;
  height: 34px;
  border-radius: 8px;
  cursor: pointer;
  z-index: 2;
}

.modal-close-x.inline {
  position: static;
}

.read-cover img {
  width: 100%;
  max-height: 320px;
  object-fit: cover;
  display: block;
}

.read-inner {
  padding: 22px 26px 28px;
}

.read-inner h2 {
  margin: 0 0 10px;
  font-size: 24px;
  font-weight: 900;
}

.read-meta {
  display: flex;
  gap: 8px;
  align-items: center;
  color: #989795;
  font-size: 13px;
  margin-bottom: 18px;
}

.read-author-link {
  background: transparent;
  border: none;
  color: #a3e635;
  font-weight: 800;
  cursor: pointer;
  padding: 0;
}

.read-content {
  font-size: 15px;
  line-height: 1.7;
  color: #e5e7eb;
  white-space: pre-wrap;
}

.read-admin-actions {
  margin-top: 24px;
  padding-top: 16px;
  border-top: 1px solid #35322e;
}

.btn-del-article {
  background: rgba(220, 38, 38, 0.2);
  border: 1px solid #ef4444;
  color: #fca5a5;
  padding: 8px 14px;
  border-radius: 8px;
  font-weight: 800;
  cursor: pointer;
}

/* Форма створення */
.create-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 22px;
  border-bottom: 1px solid #312e2b;
}

.create-head h3 {
  margin: 0;
  font-size: 18px;
}

.create-form {
  padding: 18px 22px 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.create-form label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
  color: #d6d3d1;
}

.create-form input[type='text'],
.create-form input[type='url'],
.create-form select,
.create-form textarea {
  background: #1a1917;
  border: 1px solid #3c3a37;
  border-radius: 8px;
  padding: 10px 12px;
  color: #ffffff;
  font-size: 13.5px;
  font-family: inherit;
}

.form-row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.pin-checkbox {
  flex-direction: row !important;
  align-items: center;
  gap: 8px !important;
  cursor: pointer;
}

.publish-error {
  background: rgba(239, 68, 68, 0.18);
  border: 1px solid #ef4444;
  color: #fca5a5;
  padding: 9px 12px;
  border-radius: 8px;
  font-size: 13px;
}

.create-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.btn-cancel {
  background: #312e2b;
  border: 1px solid #45423e;
  color: #ffffff;
  border-radius: 8px;
  padding: 10px 16px;
  font-weight: 700;
  cursor: pointer;
}

@media (max-width: 680px) {
  .news-hero {
    flex-direction: column;
    align-items: flex-start;
  }
  .form-row-2 {
    grid-template-columns: 1fr;
  }
}
</style>