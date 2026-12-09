import { communicationNames } from './navigation.js'

const forward = name => to => ({ name, params: to.params, query: to.query, hash: to.hash })

export function communicationRoutes(role) {
  const names = communicationNames[role]
  const principal = role === 'principal'
  const children = [
    { path: 'announcements', name: names.announcements, component: () => import('../portals/principals/components/events/EventList.vue'), props: { detailRoute: names.detail }, meta: { communicationTab: 'announcements' } },
    { path: 'announcements/:id', name: names.detail, component: () => import('../portals/principals/components/events/EventDetail.vue'), props: to => ({ id: to.params.id, listRoute: names.announcements }), meta: { communicationTab: 'announcements' } },
    { path: 'chat', name: names.chat, component: () => import('../components/chat/PrivateChatPage.vue'), props: { embedded: true }, meta: { communicationTab: 'chat' } },
    { path: 'notifications', name: names.notifications, component: () => import('../components/NotificationsPage.vue'), meta: { communicationTab: 'notifications' } },
  ]
  if (principal) children.push(
    { path: 'compose', name: names.compose, component: () => import('../portals/principals/components/events/EventCreate.vue'), meta: { communicationTab: 'compose' } },
    { path: 'sms', name: names.sms, component: () => import('./SmsPage.vue'), meta: { communicationTab: 'sms' } },
    { path: 'sms/:id', name: 'PrincipalSmsCampaignDetail', component: () => import('../portals/principals/components/events/Smscampaigndetail.vue'), meta: { communicationTab: 'sms' } },
    { path: 'settings', name: names.settings, component: () => import('./CommunicationSettings.vue'), meta: { communicationTab: 'settings' } },
  )
  const legacy = principal ? [
    ['pr/events', names.announcements], ['pr/events/create', names.compose], ['pr/events/:id', names.detail],
    ['pr/communications', names.announcements, 'PrincipalCommunications'],
    ['pr/payment-communications', names.settings], ['pr/notifications', names.notifications], ['pr/private-messages', names.chat],
    ['sms', names.sms], ['sms/:id', 'PrincipalSmsCampaignDetail'],
  ] : [
    ['announcements', names.announcements],
    [role === 'teacher' ? 'announcements/:id' : 'event-details/:id', names.detail],
    ['notifications', names.notifications], ['private-messages', names.chat],
  ]
  return [
    { path: 'communication', name: names.area, redirect: forward(names.announcements), component: () => import('./CommunicationLayout.vue'), meta: { communicationRole: role }, children },
    ...legacy.map(([path, name, legacyName]) => {
      // Admins previously read announcements in the principal portal. Keep
      // those URLs read-only, without enrolling admins in Communication.
      if (principal && [names.announcements, names.detail].includes(name)) return {
        path, name: legacyName || (name === names.detail ? 'AdminAnnouncementDetail' : 'AdminAnnouncements'),
        component: children.find(child => child.name === name).component,
        props: name === names.detail ? to => ({ id: to.params.id, listRoute: 'AdminAnnouncements' }) : { detailRoute: 'AdminAnnouncementDetail' },
        meta: { legacyAnnouncementTarget: name, communicationRole: 'principal' },
      }
      return { path, ...(legacyName ? { name: legacyName } : {}), redirect: forward(name) }
    }),
  ]
}
