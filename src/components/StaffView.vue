<script setup>
import { computed, onMounted } from 'vue'
import { allUsersList, initForumListeners } from '../forumStore.js'
import { normalizeUserRoles, getUserRolesList } from '../rolesConfig.js'

const emit = defineEmits(['open-profile'])

onMounted(() => {
  initForumListeners()
})

// Ієрархія керівництва (від ГА до ІП)
const STAFF_TIERS = [
  {
    id: 'ga',
    short: 'ГА',
    title: 'Головний адміністратор',
    desc: 'Керівництво платформою, стратегія та ключові рішення Chess.ua',
    icon: '👑',
    accent: '#ef4444'
  },
  {
    id: 'deputy_ga',
    short: 'ЗГА',
    title: 'Заступник головного адміністратора',
    desc: 'Координація команди адміністрації та контроль порядку',
    icon: '⚜️',
    accent: '#f97316'
  },
  {
    id: 'sr_admin',
    short: 'Ст. А',
    title: 'Старший адміністратор',
    desc: 'Розгляд складних скарг, контроль логів та нагляд за адмін-складом',
    icon: '🛡️',
    accent: '#f59e0b'
  },
  {
    id: 'admin',
    short: 'А',
    title: 'Адміністратор',
    desc: 'Проведення турнірів, масові розсилки та підтримка спільноти',
    icon: '⚔️',
    accent: '#eab308'
  },
  {
    id: 'jr_admin',
    short: 'Мл. А',
    title: 'Молодший адміністратор',
    desc: 'Допомога в адмініструванні, робота зі зверненнями гравців',
    icon: '🔰',
    accent: '#84cc16'
  },
  {
    id: 'sr_mod',
    short: 'Ст. М',
    title: 'Старший модератор',
    desc: 'Нагляд за форумом, чатами та роботою команди модерації',
    icon: '🔷',
    accent: '#06b6d4'
  },
  {
    id: 'mod',
    short: 'М',
    title: 'Модератор',
    desc: 'Підтримання порядку, розгляд скарг та видача покарань',
    icon: '⚖️',
    accent: '#3b82f6'
  },
  {
    id: 'jr_mod',
    short: 'Мл. М',
    title: 'Молодший модератор',
    desc: 'Базова модерація обговорень та допомога на форумі',
    icon: '🔹',
    accent: '#8b5cf6'
  },
  {
    id: 'game_helper',
    short: 'ІП',
    title: 'Ігровий помічник',
    desc: 'Допомога новачкам та відповіді на запитання щодо гри',
    icon: '💡',
    accent: '#10b981'
  }
]

// Для кожного гравця визначаємо його найвищу посаду зі списку вище
const groupedStaff = computed(() => {
  const tierIds = STAFF_TIERS.map((t) => t.id)
  const buckets = {}
  tierIds.forEach((id) => {
    buckets[id] = []
  })

  for (const user of allUsersList.value) {
    const userRoleIds = normalizeUserRoles(user)
    // Шукаємо найвищу роль із переліку STAFF_TIERS (оскільки масив уже відсортовано зверху вниз)
    const primaryTier = tierIds.find((tid) => userRoleIds.includes(tid))
    if (primaryTier) {
      buckets[primaryTier].push(user)
    }
  }

  return STAFF_TIERS.map((tier) => ({
    ...tier,
    members: buckets[tier.id].sort((a, b) =>
      (a.nickname || '').localeCompare(b.nickname || '')
    )
  }))
})

const totalStaffCount = computed(() =>
  groupedStaff.value.reduce((acc, g) => acc + g.members.length, 0)
)

const getInitial = (nick) => (nick ? nick.charAt(0).toUpperCase() : '?')

const getChessRankLabel = (user) => {
  const roles = getUserRolesList(user)
  const rank = roles.find((r) => r.level <= 10)
  return rank ? rank.label : ''
}
</script>

<template>
  <div class="staff-page">
    <div class="staff-hero">
      <div class="hero-content">
        <div class="hero-pill">🏛️ Спільнота Chess.ua</div>
        <h1>Керівництво та команда проєкту</h1>
        <p>
          Актуальний склад адміністрації, модерації та ігрових помічників. Список оновлюється
          автоматично відповідно до призначених ролей.
        </p>
      </div>
      <div class="hero-stat-box">
        <span class="stat-num">{{ totalStaffCount }}</span>
        <span class="stat-lbl">учасників команди</span>
      </div>
    </div>

    <div class="tiers-stack">
      <section
        v-for="tier in groupedStaff"
        :key="tier.id"
        class="tier-card"
        :style="{ '--tier-accent': tier.accent }"
      >
        <div class="tier-header">
          <div class="tier-icon-wrap">{{ tier.icon }}</div>
          <div class="tier-titles">
            <div class="tier-title-row">
              <h2>{{ tier.title }}</h2>
              <span class="tier-short-badge">{{ tier.short }}</span>
            </div>
            <p>{{ tier.desc }}</p>
          </div>
          <div class="tier-count-pill">
            {{ tier.members.length }}
          </div>
        </div>

        <div v-if="tier.members.length === 0" class="tier-empty">
          Посада наразі вакантна
        </div>

        <div v-else class="members-grid">
          <button
            v-for="member in tier.members"
            :key="member.id"
            type="button"
            class="member-card"
            @click="emit('open-profile', member.nickname)"
          >
            <div class="member-avatar">
              <img v-if="member.avatarUrl" :src="member.avatarUrl" :alt="member.nickname" />
              <span v-else>{{ getInitial(member.nickname) }}</span>
            </div>

            <div class="member-info">
              <div class="member-nick">{{ member.nickname }}</div>
              <div class="member-meta">
                <span class="meta-elo">♔ {{ member.elo ?? 1200 }}</span>
                <span v-if="getChessRankLabel(member)" class="meta-dot">•</span>
                <span v-if="getChessRankLabel(member)" class="meta-rank">
                  {{ getChessRankLabel(member) }}
                </span>
              </div>
            </div>

            <span class="member-role-chip">{{ tier.short }}</span>
          </button>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.staff-page {
  max-width: 1080px;
  margin: 0 auto;
  padding: 24px 18px 48px;
  color: #f3f4f6;
}

.staff-hero {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
  background: linear-gradient(135deg, #211f1c 0%, #2a2722 60%, #1e2918 100%);
  border: 1px solid #3c3a37;
  border-radius: 16px;
  padding: 26px 28px;
  margin-bottom: 24px;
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

.hero-content h1 {
  margin: 0 0 8px;
  font-size: 26px;
  font-weight: 900;
  letter-spacing: -0.02em;
}

.hero-content p {
  margin: 0;
  color: #a8a29e;
  font-size: 14px;
  max-width: 620px;
  line-height: 1.5;
}

.hero-stat-box {
  background: rgba(0, 0, 0, 0.28);
  border: 1px solid #3c3a37;
  border-radius: 12px;
  padding: 14px 20px;
  text-align: center;
  min-width: 130px;
}

.stat-num {
  display: block;
  font-size: 28px;
  font-weight: 900;
  color: #81b64c;
  line-height: 1.1;
}

.stat-lbl {
  font-size: 12px;
  color: #9ca3af;
}

.tiers-stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.tier-card {
  background: #211f1c;
  border: 1px solid #33302c;
  border-left: 4px solid var(--tier-accent);
  border-radius: 14px;
  padding: 18px 20px;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.18);
}

.tier-header {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 14px;
}

.tier-icon-wrap {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid color-mix(in srgb, var(--tier-accent) 45%, transparent);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
  flex-shrink: 0;
}

.tier-titles {
  flex: 1;
}

.tier-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.tier-title-row h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 800;
  color: #ffffff;
}

.tier-short-badge {
  font-size: 11px;
  font-weight: 900;
  padding: 2px 8px;
  border-radius: 6px;
  color: #111110;
  background: var(--tier-accent);
}

.tier-titles p {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: #9ca3af;
}

.tier-count-pill {
  background: #2c2925;
  border: 1px solid #413d38;
  color: #e5e7eb;
  font-size: 13px;
  font-weight: 800;
  min-width: 32px;
  height: 32px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.tier-empty {
  padding: 12px 14px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.025);
  border: 1px dashed #3c3a37;
  color: #78716c;
  font-size: 13px;
  font-style: italic;
}

.members-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(255px, 1fr));
  gap: 10px;
}

.member-card {
  display: flex;
  align-items: center;
  gap: 12px;
  background: #282521;
  border: 1px solid #3a3631;
  border-radius: 10px;
  padding: 10px 12px;
  text-align: left;
  color: #ffffff;
  cursor: pointer;
  transition: transform 0.15s ease, border-color 0.15s ease, background 0.15s ease;
}

.member-card:hover {
  transform: translateY(-2px);
  border-color: var(--tier-accent);
  background: #302c27;
}

.member-avatar {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  background: #1a1917;
  border: 1px solid color-mix(in srgb, var(--tier-accent) 60%, transparent);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  font-weight: 900;
  color: var(--tier-accent);
  overflow: hidden;
  flex-shrink: 0;
}

.member-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.member-info {
  flex: 1;
  min-width: 0;
}

.member-nick {
  font-size: 14px;
  font-weight: 800;
  color: #ffffff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.member-meta {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 2px;
  font-size: 12px;
  color: #a8a29e;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.meta-elo {
  color: #a3e635;
  font-weight: 700;
}

.member-role-chip {
  font-size: 10.5px;
  font-weight: 900;
  padding: 3px 7px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.06);
  color: var(--tier-accent);
  border: 1px solid color-mix(in srgb, var(--tier-accent) 40%, transparent);
  flex-shrink: 0;
}

@media (max-width: 680px) {
  .staff-hero {
    flex-direction: column;
    align-items: flex-start;
  }
  .hero-stat-box {
    width: 100%;
  }
}
</style>