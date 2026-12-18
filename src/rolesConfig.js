// 1. ШАХОВІ ЗВАННЯ (1–10)
export const CHESS_RANKS = [
  { id: 'unranked', order: 1, level: 1, label: 'Без розряду', cssClass: 'role-unranked' },
  { id: '1y', order: 2, level: 2, label: 'Юнацький розряд', cssClass: 'role-1y' },
  { id: '3_rank', order: 3, level: 3, label: 'Третій розряд', cssClass: 'role-3' },
  { id: '2_rank', order: 4, level: 4, label: 'Другий розряд', cssClass: 'role-2' },
  { id: '1_rank', order: 5, level: 5, label: 'Перший розряд', cssClass: 'role-1' },
  { id: 'kms', order: 6, level: 6, label: 'Кандидат в майстри спорту', cssClass: 'role-kms' },
  { id: 'ms', order: 7, level: 7, label: 'Майстер спорту', cssClass: 'role-ms' },
  { id: 'mkms', order: 8, level: 8, label: 'Міжнародний КМС', cssClass: 'role-mkms' },
  { id: 'mm', order: 9, level: 9, label: 'Міжнародний майстер', cssClass: 'role-mm' },
  { id: 'gm', order: 10, level: 10, label: 'Гросмейстр', cssClass: 'role-gm' }
]

// 2. ОСНОВНІ РОЛІ (1–10, рівні доступу 11–20)
export const STAFF_ROLES = [
  { id: 'game_helper', order: 1, level: 11, label: 'Ігровий помічник', cssClass: 'role-game-helper' },
  { id: 'jr_mod', order: 2, level: 12, label: 'Молодший модератор', cssClass: 'role-jr-mod' },
  { id: 'mod', order: 3, level: 13, label: 'Модератор', cssClass: 'role-mod' },
  { id: 'sr_mod', order: 4, level: 14, label: 'Старший модератор', cssClass: 'role-sr-mod' },
  { id: 'jr_admin', order: 5, level: 15, label: 'Молодший адміністратор', cssClass: 'role-jr-admin' },
  { id: 'admin', order: 6, level: 16, label: 'Адміністратор', cssClass: 'role-admin' },
  { id: 'sr_admin', order: 7, level: 17, label: 'Старший адміністратор', cssClass: 'role-sr-admin' },
  { id: 'deputy_ga', order: 8, level: 18, label: 'Заступник головного адміністратора', cssClass: 'role-deputy-ga' },
  { id: 'ga', order: 9, level: 19, label: 'Головний адміністратор', cssClass: 'role-ga' },
  { id: 'lead_dev', order: 10, level: 20, label: 'Головний розробник', cssClass: 'role-lead-dev' }
]

export const ROLES_HIERARCHY = [...CHESS_RANKS, ...STAFF_ROLES]

// 3. ДОДАТКОВІ РОЛІ (1–3)
export const EXTRA_BADGES = [
  { id: 'blogger', order: 1, label: 'Блогер', cssClass: 'badge-blogger' },
  { id: 'donater', order: 2, label: 'Донатер', cssClass: 'badge-donater' },
  { id: 'news_editor', order: 3, label: 'Редактор новин', cssClass: 'badge-news-editor' }
]

const LEGACY_MAP = {
  player: 'unranked',
  user: 'unranked',
  moderator: 'mod',
  dev: 'lead_dev',
  developer: 'lead_dev',
  owner: 'lead_dev'
}

export function normalizeUserRoles(userOrRole) {
  if (!userOrRole) return ['unranked']
  if (typeof userOrRole === 'string') {
    return [LEGACY_MAP[userOrRole] || userOrRole]
  }
  const rawList =
    Array.isArray(userOrRole.roles) && userOrRole.roles.length > 0
      ? userOrRole.roles
      : userOrRole.role
        ? [userOrRole.role]
        : ['unranked']

  const mapped = rawList.map((r) => LEGACY_MAP[r] || r)
  return [...new Set(mapped)]
}

export function getRoleInfo(roleId) {
  const normalized = LEGACY_MAP[roleId] || roleId || 'unranked'
  return ROLES_HIERARCHY.find((r) => r.id === normalized) || ROLES_HIERARCHY[0]
}

export function getUserRolesList(userOrRole) {
  const ids = normalizeUserRoles(userOrRole)
  return ids
    .map((id) => getRoleInfo(id))
    .sort((a, b) => b.level - a.level)
}

export function getRoleLevel(userOrRole) {
  const roles = getUserRolesList(userOrRole)
  return roles.length ? roles[0].level : 1
}

export function canAccessModeration(userOrRole) {
  return getRoleLevel(userOrRole) >= 11
}

export function getExtraBadgeInfo(badgeId) {
  return EXTRA_BADGES.find((b) => b.id === badgeId) || null
}

export function canViewAdminLogs(userOrRole) {
  return getRoleLevel(userOrRole) >= 17
}