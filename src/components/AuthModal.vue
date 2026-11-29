<template>
  <div v-if="isOpen" class="modal-overlay" @click.self="close">
    <div class="modal-card">
      <button class="close-btn" @click="close">✕</button>

      <div v-if="currentUser" class="profile-view">
        <h2>Кабінет шахіста</h2>
        <div class="profile-info">
          <span class="profile-label">Нікнейм:</span>
          <span class="profile-nick">{{ currentUser.nickname }}</span>
        </div>
        <div class="profile-info">
          <span class="profile-label">Рейтинг Elo:</span>
          <span class="profile-nick">{{ currentUser.elo }}</span>
        </div>
        <button type="button" class="logout-btn" @click="handleLogout">
          Вийти з акаунта
        </button>
      </div>

      <template v-else>
        <h2>{{ isSignUp ? 'Створити акаунт' : 'Увійти в Chess.ua' }}</h2>

        <form @submit.prevent="handleSubmit" class="auth-form">
          <div class="form-group">
            <label>Ігровий нікнейм</label>
            <input
              v-model="nickname"
              type="text"
              placeholder="Наприклад: Yurii_Kondratskyi"
              required
              minlength="3"
            />
          </div>

          <div class="form-group">
            <label>Пароль</label>
            <input
              v-model="password"
              type="password"
              placeholder="••••••••"
              required
              minlength="6"
            />
          </div>

          <p v-if="errorMessage" class="error-msg">{{ errorMessage }}</p>

          <button type="submit" class="submit-btn" :disabled="loading">
            {{ loading ? 'Зачекайте...' : (isSignUp ? 'Зареєструватися' : 'Увійти') }}
          </button>
        </form>

        <div class="toggle-mode">
          <span v-if="isSignUp">Вже є акаунт? </span>
          <span v-else>Немає акаунта? </span>
          <button type="button" @click="switchMode" class="toggle-btn">
            {{ isSignUp ? 'Увійти' : 'Зареєструватися' }}
          </button>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { currentUser, registerUser, loginUser, logoutUser } from '../utils/storage.js'

defineProps({
  isOpen: Boolean
})

const emit = defineEmits(['close', 'success'])

const nickname = ref('')
const password = ref('')
const isSignUp = ref(true)
const errorMessage = ref('')
const loading = ref(false)

const switchMode = () => {
  errorMessage.value = ''
  isSignUp.value = !isSignUp.value
}

const close = () => {
  errorMessage.value = ''
  emit('close')
}

const handleSubmit = async () => {
  errorMessage.value = ''
  loading.value = true

  try {
    if (isSignUp.value) {
      await registerUser(nickname.value, password.value)
    } else {
      await loginUser(nickname.value, password.value)
    }

    nickname.value = ''
    password.value = ''
    emit('success')
    close()
  } catch (error) {
    errorMessage.value = error.message
  } finally {
    loading.value = false
  }
}

const handleLogout = () => {
  logoutUser()
  close()
}
</script>

<style scoped>
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 3000;
  backdrop-filter: blur(4px);
}

.modal-card {
  background: #262421;
  border: 1px solid #3c3a37;
  border-radius: 12px;
  padding: 32px;
  width: 100%;
  max-width: 400px;
  position: relative;
  color: #fff;
}

.close-btn {
  position: absolute;
  top: 14px;
  right: 16px;
  background: none;
  border: none;
  color: #989795;
  font-size: 20px;
  cursor: pointer;
}

.close-btn:hover {
  color: #fff;
}

h2 {
  font-size: 22px;
  margin-bottom: 22px;
  text-align: center;
  font-weight: 700;
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-group label {
  font-size: 13px;
  color: #bababa;
}

.form-group input {
  background: #1a1917;
  border: 1px solid #3c3a37;
  border-radius: 8px;
  padding: 12px 14px;
  color: #fff;
  font-size: 15px;
  outline: none;
}

.form-group input:focus {
  border-color: #81b64c;
}

.submit-btn {
  background: #81b64c;
  color: #fff;
  border: none;
  padding: 14px;
  border-radius: 8px;
  font-weight: 700;
  font-size: 15px;
  cursor: pointer;
  margin-top: 6px;
}

.submit-btn:hover:not(:disabled) {
  background: #95bb4a;
}

.submit-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.error-msg {
  color: #e05252;
  font-size: 13px;
  margin: 0;
  text-align: center;
}

.toggle-mode {
  margin-top: 18px;
  text-align: center;
  font-size: 14px;
  color: #989795;
}

.toggle-btn {
  background: none;
  border: none;
  color: #81b64c;
  font-weight: 700;
  cursor: pointer;
  padding: 0;
  margin-left: 4px;
}

.toggle-btn:hover {
  text-decoration: underline;
}

.profile-view {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.profile-info {
  background: #1a1917;
  border: 1px solid #3c3a37;
  border-radius: 8px;
  padding: 14px 18px;
  display: flex;
  justify-content: space-between;
}

.profile-label {
  color: #989795;
  font-size: 14px;
}

.profile-nick {
  font-weight: 700;
  color: #fff;
}

.logout-btn {
  width: 100%;
  background: #312e2b;
  color: #e05252;
  border: 1px solid #e05252;
  padding: 12px;
  border-radius: 8px;
  font-weight: 700;
  cursor: pointer;
  margin-top: 6px;
}
</style>