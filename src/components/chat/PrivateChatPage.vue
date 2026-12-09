<template>
  <section class="private-chat-page">
    <header v-if="!embedded" class="private-chat-page__heading">
      <div>
        <p>School communications</p>
        <h1>Private messages</h1>
      </div>
      <span v-if="chat.unreadCount" class="private-chat-page__unread">{{ chat.unreadCount }} unread</span>
    </header>
    <p v-if="embedded && chat.unreadCount" class="private-chat-page__unread mb-3 inline-block" aria-live="polite">{{ chat.unreadCount }} unread</p>

    <div class="private-chat-page__layout" :class="{ 'private-chat-page__layout--retained': activeTab === 'retained' }">
      <aside class="private-chat-page__sidebar">
        <div class="private-chat-page__tabs" role="tablist" aria-label="Messages">
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'conversations'"
            :class="{ active: activeTab === 'conversations' }"
            @click="showConversations"
          >Conversations</button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'contacts'"
            :class="{ active: activeTab === 'contacts' }"
            @click="showContacts"
          >New chat</button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'retained'"
            :class="{ active: activeTab === 'retained' }"
            @click="activeTab = 'retained'"
          >Retained messages</button>
        </div>

        <ChatConversationList
          v-if="activeTab === 'conversations'"
          :items="chat.conversations"
          :active-peer-id="chat.peerId"
          :count="chat.conversationCount"
          :loading="chat.listLoading"
          :error="chat.listError"
          :previous="chat.conversationPrevious"
          :next="chat.conversationNext"
          @select="openThread"
          @page="changeConversationPage"
        />
        <ChatContactPicker
          v-else-if="activeTab === 'contacts'"
          :contacts="chat.contacts"
          :count="chat.contactCount"
          :loading="chat.contactsLoading"
          :error="chat.contactError"
          :search-value="chat.contactSearch"
          :previous="chat.contactPrevious"
          :next="chat.contactNext"
          @search="searchContacts"
          @search-input="debounceContactSearch"
          @select="openThread"
          @page="changeContactPage"
        />
      </aside>

      <main class="private-chat-page__thread">
        <RetainedMessages v-if="activeTab === 'retained'" :key="`${chat.identity}:${chat.generation}`" />
        <div v-else-if="!chat.peerId" class="private-chat-page__welcome">
          <p>Select a conversation to read messages, or choose New chat.</p>
        </div>
        <ChatThread
          v-else
          :key="`${chat.identity}:${chat.generation}:${chat.peerId}`"
          :peer="chat.peer"
          :current-user-id="auth.user?.id"
          :messages="chat.messages"
          :loading="chat.historyLoading"
          :older-loading="chat.olderLoading"
          :history-next="chat.historyNext"
          :can-send="chat.canSend"
          :sending="chat.sending"
          :pending-intent="Number(chat.pendingIntent?.peer_id) === Number(chat.peerId) ? chat.pendingIntent : null"
          :pending-elsewhere="Boolean(chat.pendingIntent && Number(chat.pendingIntent.peer_id) !== Number(chat.peerId))"
          :reconcile-required="chat.reconcileRequiredPeerId"
          :error="chat.threadError || chat.sendError"
          @send="sendMessage"
          @retry="retrySend"
          @discard="discardSend"
          @load-older="loadOlder"
        />
      </main>
    </div>
  </section>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/authStore'
import ChatContactPicker from './ChatContactPicker.vue'
import ChatConversationList from './ChatConversationList.vue'
import ChatThread from './ChatThread.vue'
import RetainedMessages from './RetainedMessages.vue'
import {
  suspendPrivateChat,
  catchUpChatThread,
  discardPendingChatSend,
  loadChatContacts,
  loadChatConversations,
  loadChatThread,
  privateChat as chat,
  refreshChatUnreadCount,
  resetPrivateChat,
  retryUncertainChatSend,
  sendChatMessage,
} from '@/api/privateChat'

const auth = useAuthStore()
defineProps({ embedded: { type: Boolean, default: false } })
const activeTab = ref('conversations')
let pollTimer = null
let searchTimer = null
let pollBusy = false
let pollDelay = 20000
let mounted = false

async function openThread(peerId) {
  activeTab.value = 'conversations'
  try {
    await loadChatThread(peerId)
  } catch {
    // The thread error is shown inline; navigation remains available.
  }
}

async function showConversations() {
  activeTab.value = 'conversations'
  try { await loadChatConversations({ page: chat.conversationPage }) } catch { /* visible inline */ }
}

async function showContacts() {
  activeTab.value = 'contacts'
  if (!chat.contacts.length) {
    try { await loadChatContacts({ search: '', page: 1 }) } catch { /* visible inline */ }
  }
}

async function searchContacts(search, page = 1) {
  try { await loadChatContacts({ search, page }) } catch { /* visible inline */ }
}

function debounceContactSearch(search) {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => searchContacts(search, 1), 300)
}

function pageNumber(nextUrl, currentPage) {
  if (!nextUrl) return currentPage
  const value = Number(new URL(nextUrl, window.location.origin).searchParams.get('page'))
  return value || currentPage
}

async function changeConversationPage(direction) {
  const url = direction === 'next' ? chat.conversationNext : chat.conversationPrevious
  if (!url) return
  const page = pageNumber(url, chat.conversationPage)
  try { await loadChatConversations({ page }) } catch { /* visible inline */ }
}

async function changeContactPage(direction) {
  const url = direction === 'next' ? chat.contactNext : chat.contactPrevious
  if (!url) return
  const page = pageNumber(url, chat.contactPage)
  try { await loadChatContacts({ search: chat.contactSearch, page }) } catch { /* visible inline */ }
}

async function loadOlder() {
  try { await loadChatThread(chat.peerId, { older: true }) } catch { /* visible inline */ }
}

async function sendMessage(text) {
  try { await sendChatMessage(chat.peerId, text) } catch { /* send state is shown inline */ }
}

async function retrySend() {
  try { await retryUncertainChatSend() } catch { /* send state is shown inline */ }
}

async function discardSend() {
  await discardPendingChatSend()
}

function clearPoll() {
  clearTimeout(pollTimer)
  pollTimer = null
}

function shouldPoll() {
  return mounted && document.visibilityState === 'visible' && navigator.onLine
}

function schedulePoll(delay = pollDelay) {
  clearPoll()
  if (!shouldPoll()) return
  pollTimer = setTimeout(runPoll, delay)
}

async function runPoll() {
  if (!shouldPoll() || pollBusy) return
  pollBusy = true
  try {
    await loadChatConversations({ page: chat.conversationPage, quiet: true })
    if (chat.peerId) await catchUpChatThread()
    pollDelay = chat.catchupPending ? 500 : 20000
  } catch {
    pollDelay = Math.min(120000, Math.max(20000, pollDelay * 2))
  } finally {
    pollBusy = false
    schedulePoll(pollDelay)
  }
}

function resumeVisiblePage() {
  if (!shouldPoll()) {
    clearPoll()
    return
  }
  pollDelay = 20000
  runPoll()
}

watch(
  () => [auth.user?.id, auth.user?.school_id, auth.user?.school?.id, auth.user?.school, auth.user?.role],
  async () => {
    clearTimeout(searchTimer)
    clearPoll()
    resetPrivateChat(auth.user)
    if (!auth.user?.id || !mounted) return
    const generation = chat.generation
    try {
      await Promise.all([
        loadChatConversations({ page: 1 }),
        refreshChatUnreadCount(),
      ])
      if (!mounted || chat.generation !== generation) return
      const pendingPeerId = chat.pendingIntent?.peer_id
      if (pendingPeerId) await openThread(pendingPeerId)
    } catch {
      // Individual panels own and display their loading errors.
    } finally {
      if (mounted && chat.generation === generation) schedulePoll()
    }
  },
  { immediate: true },
)

onMounted(() => {
  mounted = true
  if (auth.user?.id) {
    resetPrivateChat(auth.user)
    const generation = chat.generation
    Promise.all([
      loadChatConversations({ page: 1 }),
      refreshChatUnreadCount(),
    ]).then(async () => {
      if (!mounted || chat.generation !== generation) return
      if (chat.pendingIntent?.peer_id) await openThread(chat.pendingIntent.peer_id)
      else if (chat.peerId) await catchUpChatThread()
    }).catch(() => {})
  }
  document.addEventListener('visibilitychange', resumeVisiblePage)
  window.addEventListener('online', resumeVisiblePage)
  window.addEventListener('focus', resumeVisiblePage)
  schedulePoll()
})

onBeforeUnmount(() => {
  mounted = false
  clearPoll()
  clearTimeout(searchTimer)
  document.removeEventListener('visibilitychange', resumeVisiblePage)
  window.removeEventListener('online', resumeVisiblePage)
  window.removeEventListener('focus', resumeVisiblePage)
  suspendPrivateChat()
})
</script>

<style scoped>
.private-chat-page { min-width: 0; container-type: inline-size; }
.private-chat-page__heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 16px; }
.private-chat-page__heading p { display: none; }
.private-chat-page__heading h1 { margin: 0; color: #0f172a; font-size: 1.25rem; font-weight: 600; }
.private-chat-page__unread { margin-top: 0; border-radius: 4px; padding: 4px 8px; color: #1e40af; background: #dbeafe; font-size: .75rem; font-weight: 600; }
.private-chat-page__layout { display: grid; height: clamp(30rem, 70dvh, 48rem); grid-template-columns: minmax(16rem, 20rem) minmax(0, 1fr); overflow: hidden; border: 1px solid #e2e8f0; border-radius: 8px; background: white; }
.private-chat-page__sidebar { display: flex; min-width: 0; min-height: 0; flex-direction: column; overflow: hidden; border-right: 1px solid #e2e8f0; }
.private-chat-page__tabs { display: flex; flex-shrink: 0; gap: 4px; overflow-x: auto; scrollbar-width: thin; border-bottom: 1px solid #e2e8f0; padding: 8px; }
.private-chat-page__tabs button { flex-shrink: 0; border: 0; border-radius: 6px; padding: 8px 6px; color: #475569; background: transparent; cursor: pointer; font-size: .75rem; font-weight: 500; white-space: nowrap; }
.private-chat-page__tabs button.active { color: #1d4ed8; background: #eff6ff; }
.private-chat-page__thread { min-width: 0; min-height: 0; overflow: hidden; }
.private-chat-page__welcome { padding: 24px; color: #64748b; font-size: .875rem; line-height: 1.6; }
.private-chat-page__welcome p { margin: 0; }
.private-chat-page__layout--retained { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
.private-chat-page__layout--retained > .private-chat-page__sidebar { border-right: 0; border-bottom: 1px solid #e2e8f0; }
@container (max-width: 44rem) {
  .private-chat-page__layout { height: auto; grid-template-columns: minmax(0, 1fr); }
  .private-chat-page__sidebar { max-height: 15rem; border-right: 0; border-bottom: 1px solid #e2e8f0; }
  .private-chat-page__thread { height: clamp(22rem, 62dvh, 38rem); }
}
@media (max-width: 760px) {
  .private-chat-page__layout { height: auto; grid-template-columns: minmax(0, 1fr); }
  .private-chat-page__sidebar { max-height: 15rem; border-right: 0; border-bottom: 1px solid #e2e8f0; }
  .private-chat-page__thread { height: clamp(22rem, 62dvh, 38rem); }
}
</style>
