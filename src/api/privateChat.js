import { reactive } from 'vue'
import api from '@/api/axios'
import { communicationIdentity } from '@/communication/navigation.js'

const STORAGE_PREFIX = 'private-chat-pending:'
const REQUEST_TIMEOUT_MS = 25000

export const privateChat = reactive({
  identity: '',
  generation: 0,
  conversations: [],
  conversationCount: 0,
  conversationPage: 1,
  conversationNext: null,
  conversationPrevious: null,
  contacts: [],
  retainedMessages: [],
  retainedCount: 0,
  retainedNext: null,
  retainedPrevious: null,
  retainedLoading: false,
  retainedError: '',
  contactCount: 0,
  contactPage: 1,
  contactNext: null,
  contactPrevious: null,
  contactSearch: '',
  peer: null,
  peerId: null,
  canSend: false,
  messages: [],
  historyCount: 0,
  historyNext: null,
  catchupPending: false,
  unreadCount: 0,
  listLoading: false,
  contactsLoading: false,
  historyLoading: false,
  olderLoading: false,
  sending: false,
  listError: '',
  contactError: '',
  threadError: '',
  sendError: '',
  pendingIntent: null,
  reconcileRequiredPeerId: null,
})

const activeRequests = new Set()
let contactRequestVersion = 0
let reconcileSweep = null

function identityFor(user) {
  return communicationIdentity(user)
}

function storageKey(identity) {
  return `${STORAGE_PREFIX}${encodeURIComponent(identity)}`
}

function readPending(identity) {
  if (!identity || typeof sessionStorage === 'undefined') return null
  try {
    const parsed = JSON.parse(sessionStorage.getItem(storageKey(identity)) || 'null')
    if (!parsed?.request_id || !parsed?.peer_id || typeof parsed?.body !== 'string') return null
    // A tab can close after the server saved the message but before its response
    // arrived. Restored intents therefore always need safe same-ID reconciliation.
    if (parsed.status === 'sending') parsed.status = 'uncertain'
    return parsed
  } catch {
    return null
  }
}

function persistPending() {
  if (typeof sessionStorage === 'undefined' || !privateChat.identity) return
  const pending = privateChat.pendingIntent
  try {
    if (pending) sessionStorage.setItem(storageKey(privateChat.identity), JSON.stringify(pending))
    else sessionStorage.removeItem(storageKey(privateChat.identity))
  } catch {
    // The send remains available in memory when browser storage is disabled.
  }
}

export function cancelPrivateChatRequests() {
  for (const controller of activeRequests) controller.abort()
  activeRequests.clear()
}

export function suspendPrivateChat() {
  // Route departure invalidates callbacks even when an adapter ignores abort.
  // Keep the selected history, reconciliation progress and scoped send intent.
  privateChat.generation += 1
  cancelPrivateChatRequests()
  if (privateChat.pendingIntent?.status === 'sending') {
    privateChat.pendingIntent = { ...privateChat.pendingIntent, status: 'uncertain' }
    persistPending()
    addPendingBubble()
  }
  privateChat.sending = false
  privateChat.historyLoading = false
  privateChat.olderLoading = false
  privateChat.listLoading = false
  privateChat.contactsLoading = false
  privateChat.retainedLoading = false
}

export function resetPrivateChat(user = null, { logout = false } = {}) {
  const identity = logout ? '' : identityFor(user)
  if (identity === privateChat.identity && !logout) return identity

  cancelPrivateChatRequests()
  contactRequestVersion += 1
  reconcileSweep = null
  const previousIdentity = privateChat.identity
  privateChat.generation += 1
  privateChat.identity = identity
  privateChat.conversations = []
  privateChat.conversationCount = 0
  privateChat.conversationPage = 1
  privateChat.conversationNext = null
  privateChat.conversationPrevious = null
  privateChat.contacts = []
  privateChat.retainedMessages = []
  privateChat.retainedCount = 0
  privateChat.retainedNext = null
  privateChat.retainedPrevious = null
  privateChat.retainedLoading = false
  privateChat.retainedError = ''
  privateChat.contactCount = 0
  privateChat.contactPage = 1
  privateChat.contactNext = null
  privateChat.contactPrevious = null
  privateChat.contactSearch = ''
  privateChat.peer = null
  privateChat.peerId = null
  privateChat.canSend = false
  privateChat.messages = []
  privateChat.historyCount = 0
  privateChat.historyNext = null
  privateChat.catchupPending = false
  privateChat.unreadCount = 0
  privateChat.listLoading = false
  privateChat.contactsLoading = false
  privateChat.historyLoading = false
  privateChat.olderLoading = false
  privateChat.sending = false
  privateChat.listError = ''
  privateChat.contactError = ''
  privateChat.threadError = ''
  privateChat.sendError = ''
  privateChat.pendingIntent = logout ? null : readPending(identity)
  privateChat.reconcileRequiredPeerId = null

  if (logout && typeof sessionStorage !== 'undefined') {
    try {
      for (let index = sessionStorage.length - 1; index >= 0; index -= 1) {
        const key = sessionStorage.key(index)
        if (key?.startsWith(STORAGE_PREFIX)) sessionStorage.removeItem(key)
      }
    } catch {
      // Logout still clears the in-memory chat state.
    }
  } else if (previousIdentity && previousIdentity !== identity) {
    // Pending send data stays keyed to its own account; no message history is persisted.
  }
  return identity
}

async function trackedRequest(method, url, data, config = {}) {
  const controller = new AbortController()
  activeRequests.add(controller)
  try {
    const requestConfig = {
      ...(method === 'get' ? (data || config) : config),
      signal: controller.signal,
      timeout: REQUEST_TIMEOUT_MS,
    }
    return method === 'get'
      ? await api.get(url, requestConfig)
      : await api[method](url, data, requestConfig)
  } finally {
    activeRequests.delete(controller)
  }
}

function current(identity, generation) {
  return privateChat.identity === identity && privateChat.generation === generation
}

function rowsOf(data) {
  return Array.isArray(data) ? data : (Array.isArray(data?.results) ? data.results : [])
}

function normalizeMessage(message) {
  // The established mobile/legacy serializer uses sender and receiver.
  return { ...message, sender_id: message.sender_id ?? message.sender ?? null,
    receiver_id: message.receiver_id ?? message.receiver ?? null }
}

function mergeMessages(incoming) {
  incoming = incoming.map(normalizeMessage)
  const requestIds = new Set(incoming.map(message => message.client_request_id).filter(Boolean))
  const retained = privateChat.messages.filter(message => (
    !message.optimistic || !requestIds.has(message.client_request_id)
  ))
  const byId = new Map(retained.map(message => [String(message.id), message]))
  for (const message of incoming) {
    const key = String(message.id)
    byId.set(key, { ...byId.get(key), ...message, optimistic: false })
    if (message.client_request_id && privateChat.pendingIntent?.request_id === message.client_request_id) {
      clearPendingIntent()
    }
  }
  privateChat.messages = [...byId.values()].sort((first, second) => {
    const timeOrder = new Date(first.sent_at || 0).getTime() - new Date(second.sent_at || 0).getTime()
    return timeOrder || Number(first.id) - Number(second.id)
  })
  addPendingBubble()
}

function addPendingBubble() {
  const pending = privateChat.pendingIntent
  if (!pending || Number(pending.peer_id) !== Number(privateChat.peerId)) return
  if (privateChat.messages.some(message => !message.optimistic && message.client_request_id === pending.request_id)) return
  const optimistic = {
    id: `pending:${pending.request_id}`,
    client_request_id: pending.request_id,
    sender_id: pending.sender_id,
    receiver_id: pending.peer_id,
    sender_username: '',
    receiver_username: '',
    body: pending.body,
    subject: '',
    sent_at: pending.created_at,
    is_read: false,
    optimistic: true,
    send_status: pending.status,
  }
  const filtered = privateChat.messages.filter(message => message.id !== optimistic.id)
  privateChat.messages = [...filtered, optimistic].sort((first, second) => {
    return new Date(first.sent_at || 0).getTime() - new Date(second.sent_at || 0).getTime()
  })
}

function clearPendingIntent() {
  privateChat.pendingIntent = null
  persistPending()
  if (privateChat.reconcileRequiredPeerId === null) privateChat.sendError = ''
}

function errorMessage(error, fallback) {
  const detail = error?.response?.data?.detail
  if (typeof detail === 'string') return detail
  const bodyError = error?.response?.data?.body
  if (typeof bodyError === 'string') return bodyError
  const receiverError = error?.response?.data?.receiver
  if (typeof receiverError === 'string') return receiverError
  return fallback
}

export async function loadChatConversations({ page = 1, quiet = false } = {}) {
  const identity = privateChat.identity
  const generation = privateChat.generation
  if (!identity) return
  if (!quiet) privateChat.listLoading = true
  privateChat.listError = ''
  try {
    const { data } = await trackedRequest('get', 'chat/conversations/', null, { params: { page, page_size: 40 } })
    if (!current(identity, generation)) return
    privateChat.conversations = rowsOf(data)
    privateChat.conversationCount = Number(data?.count || 0)
    privateChat.conversationPage = page
    privateChat.conversationNext = data?.next || null
    privateChat.conversationPrevious = data?.previous || null
  } catch (error) {
    if (current(identity, generation) && error?.name !== 'CanceledError') {
      privateChat.listError = errorMessage(error, 'Conversations could not be loaded.')
    }
    throw error
  } finally {
    if (current(identity, generation) && !quiet) privateChat.listLoading = false
  }
}

export async function loadChatContacts({ search = '', page = 1 } = {}) {
  const identity = privateChat.identity
  const generation = privateChat.generation
  const version = ++contactRequestVersion
  if (!identity) return
  privateChat.contactsLoading = true
  privateChat.contactError = ''
  privateChat.contactSearch = search
  try {
    const { data } = await trackedRequest('get', 'chat/contacts/', null, {
      params: { search, page, page_size: 40 },
    })
    if (!current(identity, generation) || version !== contactRequestVersion) return
    privateChat.contacts = rowsOf(data)
    privateChat.contactCount = Number(data?.count || 0)
    privateChat.contactPage = page
    privateChat.contactNext = data?.next || null
    privateChat.contactPrevious = data?.previous || null
  } catch (error) {
    if (current(identity, generation) && version === contactRequestVersion && error?.name !== 'CanceledError') {
      privateChat.contactError = errorMessage(error, 'Eligible contacts could not be loaded.')
    }
    throw error
  } finally {
    if (current(identity, generation) && version === contactRequestVersion) privateChat.contactsLoading = false
  }
}

export async function refreshChatUnreadCount() {
  const identity = privateChat.identity
  const generation = privateChat.generation
  if (!identity) return
  try {
    const { data } = await trackedRequest('get', 'chat/unread-count/')
    if (current(identity, generation)) privateChat.unreadCount = Number(data?.unread_count || 0)
  } catch (error) {
    if (error?.name !== 'CanceledError') throw error
  }
}

export async function loadRetainedChatMessages(page = 1) {
  const { identity, generation } = privateChat
  if (!identity) return
  privateChat.retainedLoading = true
  privateChat.retainedError = ''
  try {
    const { data } = await trackedRequest('get', 'messages/', null, { params: { retained: true, page } })
    if (!current(identity, generation)) return
    privateChat.retainedMessages = rowsOf(data).map(normalizeMessage)
    privateChat.retainedCount = Number(data?.count ?? rowsOf(data).length)
    privateChat.retainedNext = data?.next || null
    privateChat.retainedPrevious = data?.previous || null
  } catch (error) {
    if (current(identity, generation) && error?.name !== 'CanceledError') {
      privateChat.retainedError = 'Retained messages could not be loaded.'
    }
    throw error
  } finally {
    if (current(identity, generation)) privateChat.retainedLoading = false
  }
}

export async function markRetainedChatMessageRead(messageId) {
  const { identity, generation } = privateChat
  if (!identity) return
  try {
    await trackedRequest('patch', `messages/${Number(messageId)}/`, { is_read: true })
    if (!current(identity, generation)) return
    privateChat.retainedMessages = privateChat.retainedMessages.map(message => (
      Number(message.id) === Number(messageId) ? { ...message, is_read: true } : message
    ))
    await refreshChatUnreadCount()
  } catch (error) {
    if (current(identity, generation) && error?.name !== 'CanceledError') {
      privateChat.retainedError = 'Read state could not be saved.'
    }
    throw error
  }
}

function setPeer(peerId) {
  const changed = Number(peerId) !== Number(privateChat.peerId)
  if (changed) {
    reconcileSweep = null
    privateChat.peerId = Number(peerId)
    privateChat.peer = null
    privateChat.messages = []
    privateChat.historyCount = 0
    privateChat.historyNext = null
  }
  privateChat.threadError = ''
  privateChat.sendError = ''
  privateChat.canSend = false
}

export async function loadChatThread(peerId, { older = false, quiet = false } = {}) {
  const identity = privateChat.identity
  const generation = privateChat.generation
  if (!identity) return
  const numericPeerId = Number(peerId)
  if (!older) setPeer(numericPeerId)
  if (older && !privateChat.historyNext) return
  if (older) privateChat.olderLoading = true
  else if (!quiet) privateChat.historyLoading = true
  try {
    const response = older
      ? await trackedRequest('get', privateChat.historyNext)
      : await trackedRequest('get', `chat/threads/${numericPeerId}/messages/`, null, { params: { page: 1, page_size: 50 } })
    if (!current(identity, generation) || Number(privateChat.peerId) !== numericPeerId) return
    const { data } = response
    privateChat.peer = data?.peer || privateChat.peer
    privateChat.canSend = Boolean(data?.can_send)
    privateChat.historyCount = Number(data?.count || 0)
    privateChat.historyNext = data?.next || null
    mergeMessages(rowsOf(data))
    privateChat.reconcileRequiredPeerId = null
    const pending = privateChat.pendingIntent
    if (!older && pending && Number(pending.peer_id) === numericPeerId) {
      const { data: reconciliation } = await trackedRequest(
        'get', `chat/threads/${numericPeerId}/messages/`, null,
        { params: { client_request_id: pending.request_id } },
      )
      if (!current(identity, generation) || Number(privateChat.peerId) !== numericPeerId) return
      privateChat.canSend = Boolean(reconciliation?.can_send)
      if (reconciliation?.message) mergeMessages([reconciliation.message])
    }
  } catch (error) {
    if (current(identity, generation) && Number(privateChat.peerId) === numericPeerId && error?.name !== 'CanceledError') {
      privateChat.threadError = errorMessage(error, 'Messages could not be loaded.')
    }
    throw error
  } finally {
    if (current(identity, generation)) {
      privateChat.historyLoading = false
      privateChat.olderLoading = false
    }
  }
}

export async function catchUpChatThread() {
  const identity = privateChat.identity
  const generation = privateChat.generation
  const peerId = Number(privateChat.peerId)
  if (!identity || !peerId || privateChat.historyLoading) return
  // Repeat finite history sweeps. A largest-seen ID cannot certify that lower
  // allocated IDs have committed. Keyset pagination plus a fixed upper bound
  // makes progress; the following sweep recovers late lower-ID commits.
  if (!reconcileSweep) reconcileSweep = { after: 0, through: null }
  const sweep = reconcileSweep
  privateChat.catchupPending = false
  try {
    let pages = 0
    while (pages < 10) {
      const params = { reconcile_after_id: sweep.after }
      if (sweep.through !== null) params.reconcile_through_id = sweep.through
      const { data } = await trackedRequest('get', `chat/threads/${peerId}/messages/`, null, { params })
      if (!current(identity, generation) || Number(privateChat.peerId) !== peerId || sweep !== reconcileSweep) return
      mergeMessages(rowsOf(data))
      privateChat.canSend = Boolean(data?.can_send)
      sweep.through = data.reconcile_through_id
      pages += 1
      if (data.reconcile_next_after_id == null) {
        reconcileSweep = null
        break
      }
      sweep.after = data.reconcile_next_after_id
    }
    if (current(identity, generation)) privateChat.catchupPending = reconcileSweep !== null
  } catch (error) {
    if (current(identity, generation) && error?.name !== 'CanceledError') {
      privateChat.threadError = errorMessage(error, 'New messages could not be checked.')
    }
    throw error
  }
}

export async function markChatMessagesRead(peerId, messageIds) {
  const identity = privateChat.identity
  const generation = privateChat.generation
  const ids = [...new Set(messageIds.map(Number).filter(id => Number.isInteger(id) && id > 0))]
  if (!identity || !ids.length) return
  try {
    for (let offset = 0; offset < ids.length; offset += 100) {
      const batch = ids.slice(offset, offset + 100)
      const { data } = await trackedRequest(
        'post', `chat/threads/${Number(peerId)}/read/`, { message_ids: batch },
      )
      if (!current(identity, generation)) return
      if (Number(privateChat.peerId) === Number(peerId)) {
        privateChat.messages = privateChat.messages.map(message => (
          batch.includes(Number(message.id)) ? { ...message, is_read: true } : message
        ))
      }
      privateChat.unreadCount = Number(data?.unread_count || 0)
    }
  } catch (error) {
    if (current(identity, generation) && error?.name !== 'CanceledError') privateChat.threadError = errorMessage(error, 'Read state could not be saved.')
    throw error
  }
  try {
    await loadChatConversations({ page: privateChat.conversationPage, quiet: true })
  } catch {
    // The read response is authoritative even if the conversation preview refresh fails.
  }
}

function makeRequestId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  if (!globalThis.crypto?.getRandomValues) throw new Error('A secure UUID generator is unavailable.')
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map(value => value.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

async function submitIntent(intent) {
  const identity = privateChat.identity
  const generation = privateChat.generation
  let savedMessage = null
  privateChat.sending = true
  privateChat.sendError = ''
  intent.status = 'sending'
  privateChat.pendingIntent = { ...intent }
  persistPending()
  addPendingBubble()
  try {
    const { data } = await trackedRequest(
      'post', `chat/threads/${intent.peer_id}/messages/`,
      { body: intent.body, client_request_id: intent.request_id },
    )
    if (!current(identity, generation)) return
    if (Number(privateChat.peerId) === Number(intent.peer_id)) mergeMessages([data])
    clearPendingIntent()
    privateChat.reconcileRequiredPeerId = null
    savedMessage = data
  } catch (error) {
    if (current(identity, generation)) {
      const status = Number(error?.response?.status || 0)
      const uncertain = !error?.response || status === 408 || status >= 500
      intent.status = uncertain ? 'uncertain' : 'failed'
      privateChat.pendingIntent = { ...intent }
      persistPending()
      privateChat.sendError = uncertain
        ? 'The send outcome is uncertain. Retry with the saved send ID to reconcile it safely.'
        : errorMessage(error, 'The message was rejected. Discard this failed send before composing another.')
      addPendingBubble()
    }
    throw error
  } finally {
    if (current(identity, generation)) privateChat.sending = false
  }
  if (!savedMessage || !current(identity, generation)) return savedMessage
  try { await loadChatConversations({ page: privateChat.conversationPage, quiet: true }) } catch { /* message is already acknowledged */ }
  if (!current(identity, generation)) return savedMessage
  try { await refreshChatUnreadCount() } catch { /* nav will refresh on its next focus/poll */ }
  return savedMessage
}

export async function sendChatMessage(peerId, text) {
  const body = String(text || '').trim()
  if (!body) throw new Error('Write a message before sending.')
  if (body.length > 4000) throw new Error('Messages are limited to 4,000 characters.')
  if (!privateChat.canSend) throw new Error('New messages are unavailable for this conversation.')
  if (privateChat.reconcileRequiredPeerId) throw new Error('Refresh the conversation before sending again.')
  if (privateChat.pendingIntent) throw new Error('Resolve the saved send before starting another one.')
  const intent = {
    request_id: makeRequestId(),
    peer_id: Number(peerId),
    sender_id: Number(privateChat.identity.split(':')[0]),
    body,
    status: 'sending',
    created_at: new Date().toISOString(),
  }
  privateChat.pendingIntent = intent
  persistPending()
  return submitIntent(intent)
}

export async function retryUncertainChatSend() {
  const intent = privateChat.pendingIntent
  if (!intent || intent.status !== 'uncertain') return
  return submitIntent({ ...intent })
}

export async function discardPendingChatSend() {
  const pending = privateChat.pendingIntent
  if (!pending) return
  const identity = privateChat.identity
  const generation = privateChat.generation
  const peerId = pending.peer_id
  const requestId = pending.request_id
  privateChat.reconcileRequiredPeerId = Number(peerId)
  try {
    const { data } = await trackedRequest(
      'get', `chat/threads/${Number(peerId)}/messages/`, null,
      { params: { client_request_id: requestId } },
    )
    if (!current(identity, generation) || Number(privateChat.peerId) !== Number(peerId)) return
    if (!data?.message && pending.status === 'uncertain') {
      // Absence from one snapshot cannot rule out a still-committing send.
      // Keep its UUID until replay or a positive acknowledgement resolves it.
      privateChat.sendError = 'No saved outcome confirmed yet. Retry the saved send ID before composing another message.'
      return
    }
    privateChat.messages = privateChat.messages.filter(message => (
      !message.optimistic || message.client_request_id !== requestId
    ))
    if (data?.message) mergeMessages([data.message])
    clearPendingIntent()
    privateChat.canSend = Boolean(data?.can_send && privateChat.peer)
    privateChat.reconcileRequiredPeerId = null
  } catch {
    if (!current(identity, generation)) return
    privateChat.sendError = 'The saved outcome could not be checked. Your original retry ID is still available.'
  }
}
