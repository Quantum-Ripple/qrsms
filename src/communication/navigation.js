import { operationalSchoolId, operationalRole } from '../schoolContext/transport.js'
export const communicationRoles = ['principal', 'parent', 'teacher', 'finance']

export const communicationNames = {
  principal: { area: 'PrincipalCommunication', announcements: 'PrincipalEvents', detail: 'PrincipalEventDetail', chat: 'PrincipalPrivateChat', notifications: 'PrincipalNotifications', sms: 'PrincipalSmsCampaigns', settings: 'PrincipalPaymentCommunications', compose: 'EventCreate' },
  parent: { area: 'ParentCommunication', announcements: 'ParentAnnouncements', detail: 'ParentEventDetail', chat: 'ParentPrivateChat', notifications: 'ParentNotifications' },
  teacher: { area: 'TeacherCommunication', announcements: 'TeachersAnnouncementsPage', detail: 'TeacherEventDetail', chat: 'TeacherPrivateChat', notifications: 'TeacherNotifications' },
  finance: { area: 'FinanceCommunication', announcements: 'FinanceAnnouncements', detail: 'FinanceEventDetail', chat: 'FinancePrivateChat', notifications: 'FinanceNotifications' },
}

export function communicationIdentity(user) {
  if (!user?.id) return ''
  // Keep the established account namespace. Parent accounts without a school
  // continue to use the API's canonical parent-profile school resolution.
  return `${user.id}:${operationalSchoolId(user) ?? ''}:${user.role || ''}`
}

export function communicationTabs(role) {
  const names = communicationNames[role]
  if (!names) return []
  return ['announcements', 'chat', 'notifications', 'sms', 'settings']
    .filter(key => names[key])
    .map(key => ({ key, label: key === 'sms' ? 'SMS' : key[0].toUpperCase() + key.slice(1), name: names[key] }))
}

export function communicationSidebar(role) {
  return { label: 'Communication', route: { name: communicationNames[role].area } }
}

// Run in the global guard, before lazy components resolve or fetch data.
export function communicationAccess(to, user) {
  if (to.meta.legacyAnnouncementTarget) {
    if (user?.role === 'admin') return true
    if (operationalRole(user) === 'principal') return { name: to.meta.legacyAnnouncementTarget, params: to.params, query: to.query, hash: to.hash }
  }
  if (!to.meta.communicationRole || to.meta.communicationRole === operationalRole(user)) return true
  const paths = { principal: '/principal', director: '/director', parent: '/parent', teacher: '/teachers', finance: '/finance', student: '/student', admin: '/principal' }
  return paths[user?.role] || '/login'
}
