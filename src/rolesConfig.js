export const ROLES_HIERARCHY = [
  { id: 'unranked', level: 1, label: 'Без розряду', cssClass: 'role-unranked' },
  { id: '1y', level: 2, label: '1ю розряд', cssClass: 'role-1y' },
  { id: '3_rank', level: 3, label: 'III розряд', cssClass: 'role-3' },
  { id: '2_rank', level: 4, label: 'II розряд', cssClass: 'role-2' },
  { id: '1_rank', level: 5, label: 'I розряд', cssClass: 'role-1' },
  { id: 'kms', level: 6, label: 'КМС', cssClass: 'role-kms' },
  { id: 'ms', level: 7, label: 'МС', cssClass: 'role-ms' },
  { id: 'mm', level: 8, label: 'ММ', cssClass: 'role-mm' },
  { id: 'gm', level: 9, label: 'ГМ', cssClass: 'role-gm' },
  { id: 'admin', level: 10, label: 'Адміністратор', cssClass: 'role-admin' },
  { id: 'deputy_ga', level: 11, label: 'Заступник головного адміністратора', cssClass: 'role-deputy-ga' },
  { id: 'ga', level: 12, label: 'Головний адміністратор', cssClass: 'role-ga' },
  { id: 'dev', level: 13, label: 'Розробник', cssClass: 'role-dev' },
  { id: 'lead_dev', level: 14, label: 'Головний розробник', cssClass: 'role-lead-dev' }
]

export const EXTRA_BADGES = [
  { id: 'blogger', label: 'Блогер', cssClass: 'badge-blogger' },
  { id: 'donater', label: 'Донатер', cssClass: 'badge-donater' }
]

const LEGACY_MAP = {
  player: 'unranked',
  user: 'unranked',
  moderator: 'admin',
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
  return getRoleLevel(userOrRole) >= 10
}

export function getExtraBadgeInfo(badgeId) {
  return EXTRA_BADGES.find((b) => b.id === badgeId) || null
}