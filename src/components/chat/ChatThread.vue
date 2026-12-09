<template>
  <section class="chat-thread" :aria-label="peer ? `Conversation with ${peer.name}` : 'Private conversation'">
    <header class="chat-thread__header">
      <div>
        <strong>{{ peer?.name || 'Conversation' }}</strong>
        <span v-if="peer">{{ roleLabel(peer.role) }} · Private messages</span>
      </div>
      <span v-if="!canSend && peer" class="chat-thread__read-only">Read only</span>
    </header>

    <p v-if="error" class="chat-thread__error" role="alert">{{ error }}</p>
    <p v-if="!canSend && peer" class="chat-thread__notice">
      Read-only history. This contact is no longer available for new messages.
    </p>
    <p v-if="pendingElsewhere" class="chat-thread__notice">
      Resolve the saved send in its original conversation before composing another message.
    </p>

    <div ref="viewport" class="chat-thread__viewport" aria-live="polite" aria-relevant="additions text">
      <button
        v-if="historyNext"
        type="button"
        class="chat-thread__older"
        :disabled="olderLoading"
        @click="$emit('load-older')"
      >{{ olderLoading ? 'Loading earlier messages…' : 'Load earlier messages' }}</button>
      <p v-if="loading && !messages.length" class="chat-thread__state">Loading messages…</p>
      <p v-else-if="!loading && !messages.length" class="chat-thread__state">No messages yet. Start the conversation below.</p>

      <article
        v-for="message in messages"
        :key="message.id"
        class="chat-message"
        :class="{
          'chat-message--outgoing': Number(message.sender_id) === Number(currentUserId),
          'chat-message--incoming': Number(message.sender_id) !== Number(currentUserId),
          'chat-message--pending': message.optimistic,
        }"
        :data-message-id="message.id"
        :data-receiver="message.receiver_id"
        :data-unread="!message.is_read && !message.optimistic"
      >
        <p class="chat-message__body">{{ message.body }}</p>
        <footer>
          <time v-if="message.sent_at" :datetime="message.sent_at">{{ formatDate(message.sent_at) }}</time>
          <span v-if="message.optimistic" class="chat-message__status">
            {{ pendingLabel(message.send_status) }}
          </span>
          <span v-else-if="Number(message.sender_id) === Number(currentUserId) && message.is_read" class="chat-message__status">Read</span>
        </footer>
      </article>
    </div>

    <div v-if="pendingIntent" class="chat-thread__pending" role="status">
      <p v-if="pendingIntent.status === 'uncertain'">The send may have been saved. Retry uses the same send ID.</p>
      <p v-else-if="pendingIntent.status === 'failed'">The server rejected this send. Discard it before composing another.</p>
      <div class="chat-thread__pending-actions">
        <button
          v-if="pendingIntent.status === 'uncertain'"
          type="button"
          :disabled="sending"
          @click="$emit('retry')"
        >{{ sending ? 'Checking…' : 'Retry saved send' }}</button>
        <button type="button" :disabled="sending" @click="$emit('discard')">{{ pendingIntent.status === 'uncertain' ? 'Check saved outcome' : 'Discard local retry state' }}</button>
      </div>
      <small>Discarding does not cancel a message that may already have been saved.</small>
    </div>

    <form class="chat-thread__composer" @submit.prevent="submit">
      <label class="sr-only" for="private-chat-message">Message text</label>
      <textarea
        id="private-chat-message"
        v-model="draft"
        rows="2"
        maxlength="4000"
        placeholder="Write a private message…"
        :disabled="!canSend || sending || Boolean(pendingIntent) || pendingElsewhere || Boolean(reconcileRequired)"
      />
      <div class="chat-thread__composer-footer">
        <small>{{ draft.length }}/4000</small>
        <button
          type="submit"
          :disabled="!canSend || sending || Boolean(pendingIntent) || pendingElsewhere || Boolean(reconcileRequired) || !draft.trim()"
        >{{ sending ? 'Sending…' : 'Send' }}</button>
      </div>
      <small v-if="reconcileRequired" class="chat-thread__reconcile">Refresh the conversation before sending again.</small>
      <small v-else-if="canSend" class="chat-thread__privacy">Private text only. Sending does not send SMS or push notifications.</small>
    </form>
  </section>
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { markChatMessagesRead } from '@/api/privateChat'

const props = defineProps({
  peer: { type: Object, default: null },
  currentUserId: { type: [String, Number], default: null },
  messages: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
  olderLoading: { type: Boolean, default: false },
  historyNext: { type: String, default: null },
  canSend: { type: Boolean, default: false },
  sending: { type: Boolean, default: false },
  pendingIntent: { type: Object, default: null },
  pendingElsewhere: { type: Boolean, default: false },
  reconcileRequired: { type: [Number, String], default: null },
  error: { type: String, default: '' },
})

const emit = defineEmits(['send', 'retry', 'discard', 'load-older'])
const draft = ref('')
const viewport = ref(null)
let observer = null
const markedIds = new Set()
let batchedReadIds = new Set()
let batchScheduled = false
let readRetryTimer = null
let active = true

function roleLabel(role = '') {
  return role ? role.charAt(0).toUpperCase() + role.slice(1) : ''
}

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function pendingLabel(status) {
  if (status === 'uncertain') return 'Outcome uncertain'
  if (status === 'failed') return 'Rejected'
  return 'Sending'
}

function submit() {
  const text = draft.value.trim()
  if (!text) return
  emit('send', text)
  draft.value = ''
}

function observeMessages() {
  if (!observer || !viewport.value) return
  for (const element of viewport.value.querySelectorAll('[data-message-id]')) {
    const id = Number(element.dataset.messageId)
    const isIncomingUnread = Number(element.dataset.receiver) === Number(props.currentUserId)
      && element.dataset.unread === 'true'
    if (isIncomingUnread && Number.isFinite(id) && !markedIds.has(id)) observer.observe(element)
  }
}

function scheduleRead(id) {
  if (!id || markedIds.has(id)) return
  markedIds.add(id)
  batchedReadIds.add(id)
  if (batchScheduled) return
  batchScheduled = true
  queueMicrotask(() => {
    batchScheduled = false
    const ids = [...batchedReadIds]
    batchedReadIds = new Set()
    if (!active || document.visibilityState !== 'visible' || !props.peer?.id) {
      ids.forEach(id => markedIds.delete(id))
      return
    }
    if (ids.length) {
      markChatMessagesRead(props.peer.id, ids).catch(() => {
        if (!active) return
        ids.forEach(id => markedIds.delete(id))
        clearTimeout(readRetryTimer)
        readRetryTimer = setTimeout(() => nextTick(observeMessages), 4000)
      })
    }
  })
}

function visibilityChanged() {
  if (document.visibilityState === 'visible') observeMessages()
}

onMounted(() => {
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(entries => {
      if (document.visibilityState !== 'visible') return
      for (const entry of entries) {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
          scheduleRead(Number(entry.target.dataset.messageId))
          observer.unobserve(entry.target)
        }
      }
    }, { root: viewport.value, threshold: [0.55] })
    observeMessages()
  }
  document.addEventListener('visibilitychange', visibilityChanged)
})

watch(() => props.messages.map(message => `${message.id}:${message.is_read}`).join('|'), async () => {
  await nextTick()
  observeMessages()
})

watch(() => props.peer?.id, () => {
  markedIds.clear()
  batchedReadIds = new Set()
  draft.value = ''
  nextTick(observeMessages)
})

onBeforeUnmount(() => {
  active = false
  observer?.disconnect()
  clearTimeout(readRetryTimer)
  document.removeEventListener('visibilitychange', visibilityChanged)
})
</script>

<style scoped>
.chat-thread { display: flex; height: 100%; min-height: 0; min-width: 0; flex-direction: column; overflow-y: auto; background: #fff; }
.chat-thread__header { display: flex; flex-shrink: 0; align-items: center; justify-content: space-between; gap: 12px; border-bottom: 1px solid #e2e8f0; padding: 12px 16px; }
.chat-thread__header > div { min-width: 0; overflow-wrap: anywhere; }
.chat-thread__header strong, .chat-thread__header span { display: block; }
.chat-thread__header strong { color: #0f172a; font-size: .875rem; font-weight: 600; }
.chat-thread__header div > span { margin-top: 3px; color: #64748b; font-size: .75rem; }
.chat-thread__read-only { flex-shrink: 0; border-radius: 4px; padding: 4px 8px; color: #475569; background: #f1f5f9; font-size: .75rem; }
.chat-thread__notice { flex-shrink: 0; margin: 0; border-bottom: 1px solid #fde68a; padding: 8px 16px; color: #854d0e; background: #fffbeb; font-size: .75rem; line-height: 1.5; }
.chat-thread__error { flex-shrink: 0; margin: 0; padding: 8px 16px; color: #b91c1c; background: #fef2f2; font-size: .8125rem; }
.chat-thread__viewport { display: flex; min-height: 5rem; flex: 1; flex-direction: column; gap: 12px; overflow-y: auto; overscroll-behavior: contain; padding: 16px; background: #f8fafc; }
.chat-thread__older { align-self: center; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 12px; color: #1d4ed8; background: white; font-size: .75rem; cursor: pointer; }
.chat-thread__older:disabled { opacity: .5; cursor: wait; }
.chat-thread__state { margin: 0; color: #64748b; font-size: .875rem; line-height: 1.5; }
.chat-message { max-width: min(82%, 36rem); border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px 8px; color: #0f172a; overflow-wrap: anywhere; }
.chat-message--incoming { align-self: flex-start; background: white; }
.chat-message--outgoing { align-self: flex-end; border-color: #bfdbfe; background: #eff6ff; }
.chat-message--pending { border-style: dashed; }
.chat-message__body { margin: 0; white-space: pre-wrap; line-height: 1.6; font-size: .875rem; }
.chat-message footer { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; margin-top: 5px; color: #64748b; font-size: .6875rem; }
.chat-message__status { font-weight: 500; }
.chat-thread__pending { flex-shrink: 0; border-top: 1px solid #fde68a; padding: 10px 16px; color: #854d0e; background: #fffbeb; font-size: .8125rem; }
.chat-thread__pending p { margin: 0 0 8px; }
.chat-thread__pending small { display: block; margin-top: 8px; font-size: .75rem; }
.chat-thread__pending-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.chat-thread__pending-actions button { border: 1px solid #fcd34d; border-radius: 6px; padding: 6px 10px; color: #854d0e; background: white; cursor: pointer; font-size: .75rem; }
.chat-thread__pending-actions button:disabled { opacity: .5; }
.chat-thread__composer { flex-shrink: 0; border-top: 1px solid #e2e8f0; padding: 12px 16px; background: white; }
.chat-thread__composer textarea { box-sizing: border-box; display: block; width: 100%; resize: vertical; min-height: 4rem; max-height: 8rem; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 12px; color: #0f172a; font: inherit; font-size: .875rem; }
.chat-thread__composer textarea:focus { border-color: #2563eb; }
.chat-thread__composer textarea:disabled { background: #f8fafc; }
.chat-thread__composer-footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 8px; color: #64748b; font-size: .75rem; }
.chat-thread__composer-footer button { border: 0; border-radius: 8px; padding: 8px 16px; color: #fff; background: #2563eb; font-size: .875rem; font-weight: 500; cursor: pointer; }
.chat-thread__composer-footer button:disabled { opacity: .5; cursor: not-allowed; }
.chat-thread__privacy, .chat-thread__reconcile { display: block; margin-top: 8px; color: #64748b; font-size: .75rem; line-height: 1.4; }
.chat-thread__reconcile { color: #92400e; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
@media (max-width: 640px) {
  .chat-message { max-width: 92%; }
  .chat-thread__header, .chat-thread__composer { padding: 12px; }
  .chat-thread__viewport { padding: 12px; }
}
</style>
