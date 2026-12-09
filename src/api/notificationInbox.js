import { reactive } from 'vue'
import api from '@/api/axios'
import { communicationIdentity } from '@/communication/navigation.js'

export const notificationInbox = reactive({
  identity: '',
  generation: 0,
  rows: [],
  count: 0,
  unreadCount: 0,
  page: 1,
  next: null,
  previous: null,
  filter: null,
  listLoading: false,
  countLoading: false,
  error: '',
})

function identityFor(user) {
  return communicationIdentity(user)
}

let countFlight = null
let countVersion = 0
let listVersion = 0
const current = (identity, generation) => notificationInbox.identity === identity && notificationInbox.generation === generation

export function syncNotificationIdentity(user) {
  const identity = identityFor(user)
  if (identity === notificationInbox.identity) return identity
  resetNotificationInbox(identity)
  return identity
}

export function resetNotificationInbox(identity = '') {
  notificationInbox.generation += 1
  countVersion += 1
  listVersion += 1
  notificationInbox.identity = identity
  notificationInbox.rows = []
  notificationInbox.count = 0
  notificationInbox.unreadCount = 0
  notificationInbox.page = 1
  notificationInbox.next = null
  notificationInbox.previous = null
  notificationInbox.filter = null
  notificationInbox.listLoading = false
  notificationInbox.countLoading = false
  notificationInbox.error = ''
}

function responseRows(data) {
  return Array.isArray(data) ? data : (Array.isArray(data?.results) ? data.results : [])
}

export async function refreshUnreadNotifications(user) {
  const identity = syncNotificationIdentity(user)
  if (!identity) return
  const generation = notificationInbox.generation
  if (countFlight?.identity === identity && countFlight.generation === generation) return countFlight.promise
  const flight = { identity, generation }
  countFlight = flight
  flight.promise = fetchUnread(identity, generation, ++countVersion).finally(() => { if (countFlight === flight) countFlight = null })
  return flight.promise
}

async function fetchUnread(identity, generation, version) {
  notificationInbox.countLoading = true
  try {
    const { data } = await api.get('notifications/', { params: { is_read: false, page: 1 } })
    if (!current(identity, generation) || version !== countVersion) return
    notificationInbox.unreadCount = Number.isFinite(data?.count)
      ? data.count
      : responseRows(data).length
  } catch (error) {
    if (current(identity, generation) && version === countVersion) {
      notificationInbox.error = error?.response?.data?.detail || 'Unread count is unavailable.'
    }
  } finally {
    if (current(identity, generation) && version === countVersion) notificationInbox.countLoading = false
  }
}

export async function loadNotifications(user, { page = 1, isRead = null } = {}) {
  const identity = syncNotificationIdentity(user)
  if (!identity) return
  const generation = notificationInbox.generation
  const version = ++listVersion
  notificationInbox.listLoading = true
  notificationInbox.error = ''
  notificationInbox.filter = isRead
  try {
    const params = { page }
    if (isRead !== null) params.is_read = isRead
    const { data } = await api.get('notifications/', { params })
    if (!current(identity, generation) || version !== listVersion) return
    notificationInbox.rows = responseRows(data)
    notificationInbox.count = Number.isFinite(data?.count) ? data.count : notificationInbox.rows.length
    notificationInbox.page = page
    notificationInbox.next = data?.next || null
    notificationInbox.previous = data?.previous || null
  } catch (error) {
    if (current(identity, generation) && version === listVersion) {
      notificationInbox.error = error?.response?.data?.detail || 'Notifications could not be loaded.'
    }
  } finally {
    if (current(identity, generation) && version === listVersion) notificationInbox.listLoading = false
  }
}

export async function setNotificationRead(user, row, nextRead) {
  const identity = syncNotificationIdentity(user)
  if (!identity || !row) return
  const generation = notificationInbox.generation
  const previous = row.is_read
  if (previous === nextRead) return
  row.is_read = nextRead
  notificationInbox.unreadCount = Math.max(0, notificationInbox.unreadCount + (nextRead ? -1 : 1))
  notificationInbox.error = ''
  try {
    const { data } = await api.patch(`notifications/${row.id}/`, { is_read: nextRead })
    if (!current(identity, generation)) return
    const saved = data?.data
    if (saved) Object.assign(row, saved)
    countFlight = null // A pre-read count snapshot cannot acknowledge this transition.
    await refreshUnreadNotifications(user)
  } catch (error) {
    if (current(identity, generation)) {
      row.is_read = previous
      notificationInbox.unreadCount = Math.max(0, notificationInbox.unreadCount + (nextRead ? 1 : -1))
      notificationInbox.error = error?.response?.data?.detail || 'Read state could not be saved.'
      await refreshUnreadNotifications(user)
    }
    throw error
  }
}
