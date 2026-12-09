<template>
  <section class="retained-messages" aria-label="Retained messages">
    <h2>Retained messages</h2>
    <p>Messages from deleted accounts are kept as individual records.</p>
    <p v-if="chat.retainedError" role="alert">{{ chat.retainedError }}</p>
    <p v-if="chat.retainedLoading">Loading retained messages…</p>
    <p v-else-if="!chat.retainedMessages.length">No retained messages.</p>
    <article v-for="message in chat.retainedMessages" :key="message.id">
      <button type="button" :aria-expanded="selectedId === message.id" @click="selectedId = message.id">
        <span class="retained-messages__identity">Deleted account</span>
        <time :datetime="message.sent_at">{{ formatDate(message.sent_at) }}</time>
        <span v-if="!message.is_read" class="retained-messages__unread">Unread</span>
      </button>
      <div v-if="selectedId === message.id" :data-retained-message-id="message.id">
        <h3 v-if="message.subject">{{ message.subject }}</h3>
        <p class="retained-messages__body">{{ message.body }}</p>
        <button v-if="!message.is_read" type="button" class="retained-messages__read" :disabled="saving" @click="markRead(message.id)">Mark read</button>
        <small v-else>Read</small>
      </div>
    </article>
    <footer v-if="chat.retainedPrevious || chat.retainedNext">
      <button type="button" :disabled="!chat.retainedPrevious || chat.retainedLoading" @click="loadPage(chat.retainedPrevious)">Previous</button>
      <span>{{ chat.retainedCount }} records</span>
      <button type="button" :disabled="!chat.retainedNext || chat.retainedLoading" @click="loadPage(chat.retainedNext)">Next</button>
    </footer>
  </section>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { loadRetainedChatMessages, markRetainedChatMessageRead, privateChat as chat } from '@/api/privateChat'

const selectedId = ref(null)
const saving = ref(false)
function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}
async function loadPage(url) {
  const page = Number(new URL(url, window.location.origin).searchParams.get('page')) || 1
  selectedId.value = null
  try { await loadRetainedChatMessages(page) } catch { /* displayed inline */ }
}
async function markRead(id) {
  saving.value = true
  try { await markRetainedChatMessageRead(id) } catch { /* displayed inline */ }
  finally { saving.value = false }
}
onMounted(() => { loadRetainedChatMessages().catch(() => {}) })
</script>

<style scoped>
.retained-messages { box-sizing: border-box; height: 100%; overflow-y: auto; padding: 16px; color: #334155; font-size: .875rem; }
h2 { margin: 0 0 6px; color: #0f172a; font-size: 1rem; font-weight: 600; }
.retained-messages > p { margin: 0 0 16px; color: #64748b; line-height: 1.6; }
.retained-messages > p[role="alert"] { color: #b91c1c; }
article { border-top: 1px solid #e2e8f0; padding: 12px 0; }
article > button { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; width: 100%; padding: 8px; }
article > button[aria-expanded="true"] { background: #f8fafc; }
.retained-messages__identity { font-weight: 600; color: #0f172a; }
time { color: #64748b; font-size: .75rem; }
.retained-messages__unread { border-radius: 4px; padding: 1px 6px; color: #1e40af; background: #dbeafe; font-size: .6875rem; }
.retained-messages__read { border: 1px solid #cbd5e1; padding: 6px 10px; }
button { border: 0; border-radius: 4px; padding: 6px 8px; color: #1d4ed8; background: transparent; cursor: pointer; text-align: left; font-size: .8125rem; line-height: 1.6; }
button:hover { text-decoration: underline; }
button:disabled { opacity: .5; cursor: default; }
h3 { margin: 8px 0 0; font-weight: 600; }
.retained-messages__body { white-space: pre-wrap; overflow-wrap: anywhere; padding: 8px 0; line-height: 1.7; }
footer { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; border-top: 1px solid #e2e8f0; padding-top: 12px; font-size: .75rem; }
footer button { border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 10px; color: #475569; }
</style>
