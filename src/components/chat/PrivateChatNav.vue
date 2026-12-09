<template>
  <router-link
    v-if="destination"
    :to="{ name: destination }"
    class="private-chat-nav"
    active-class="private-chat-nav--active"
    aria-label="Private messages"
    title="Private messages"
  >
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
      <path stroke-linecap="round" stroke-linejoin="round" d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5h-6l-4.8 4v-4H6.5A2.5 2.5 0 0 1 4 13.5z" />
      <path stroke-linecap="round" d="M8 8h8M8 11h5" />
    </svg>
    <span>Messages</span>
    <span v-if="chat.unreadCount" class="private-chat-nav__badge">{{ chat.unreadCount > 99 ? '99+' : chat.unreadCount }}</span>
  </router-link>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { useAuthStore } from '@/stores/authStore'
import { privateChat as chat, refreshChatUnreadCount, resetPrivateChat } from '@/api/privateChat'

const auth = useAuthStore()
const destinations = {
  principal: 'PrincipalPrivateChat',
  parent: 'ParentPrivateChat',
  teacher: 'TeacherPrivateChat',
  finance: 'FinancePrivateChat',
}
const destination = computed(() => destinations[auth.user?.role] || null)
let timer = null
let busy = false
let failureDelay = 60000

function clearTimer() {
  clearTimeout(timer)
  timer = null
}

function schedule(delay = failureDelay) {
  clearTimer()
  if (document.visibilityState !== 'visible' || !navigator.onLine || !auth.user?.id) return
  timer = setTimeout(refresh, delay)
}

async function refresh() {
  if (busy || document.visibilityState !== 'visible' || !navigator.onLine || !auth.user?.id) return
  busy = true
  try {
    await refreshChatUnreadCount()
    failureDelay = 60000
  } catch {
    failureDelay = Math.min(180000, failureDelay * 2)
  } finally {
    busy = false
    schedule()
  }
}

function resume() {
  if (document.visibilityState !== 'visible' || !navigator.onLine) clearTimer()
  else refresh()
}

watch(
  () => [auth.user?.id, auth.user?.school_id, auth.user?.school?.id, auth.user?.school, auth.user?.role],
  () => {
    resetPrivateChat(auth.user)
    clearTimer()
    if (auth.user?.id) refresh()
  },
  { immediate: true },
)

onMounted(() => {
  document.addEventListener('visibilitychange', resume)
  window.addEventListener('focus', resume)
  window.addEventListener('online', resume)
  schedule()
})

onBeforeUnmount(() => {
  clearTimer()
  document.removeEventListener('visibilitychange', resume)
  window.removeEventListener('focus', resume)
  window.removeEventListener('online', resume)
})
</script>

<style scoped>
.private-chat-nav { position: relative; display: inline-flex; align-items: center; gap: 7px; border-radius: 8px; padding: 8px 10px; color: #475569; text-decoration: none; font-size: .8rem; font-weight: 600; white-space: nowrap; }
.private-chat-nav:hover, .private-chat-nav--active { color: #1d4ed8; background: #eff6ff; }
.private-chat-nav svg { width: 19px; height: 19px; flex: none; }
.private-chat-nav__badge { display: inline-grid; min-width: 18px; height: 18px; place-items: center; border-radius: 999px; padding: 0 4px; color: #fff; background: #dc2626; font-size: .65rem; font-weight: 700; }
@media (max-width: 900px) { .private-chat-nav span:not(.private-chat-nav__badge) { display: none; } }
</style>
