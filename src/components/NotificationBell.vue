<template>
  <div ref="root" class="notification-bell">
    <button
      type="button"
      class="notification-bell__trigger"
      aria-label="Notifications"
      aria-haspopup="dialog"
      :aria-expanded="open"
      @click="toggle"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
        <path stroke-linecap="round" stroke-linejoin="round" d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
      </svg>
      <span v-if="inbox.unreadCount" class="notification-bell__badge">
        {{ inbox.unreadCount > 99 ? '99+' : inbox.unreadCount }}
      </span>
    </button>

    <transition name="notification-popover">
      <section v-if="open" class="notification-bell__popover" role="dialog" aria-label="Recent notifications">
        <header class="notification-bell__header">
          <div>
            <strong>Notifications</strong>
            <span v-if="inbox.unreadCount">{{ inbox.unreadCount }} unread</span>
          </div>
          <button type="button" aria-label="Close notifications" @click="open = false">&times;</button>
        </header>

        <p v-if="inbox.error" class="notification-bell__error" role="alert">{{ inbox.error }}</p>
        <p v-if="inbox.listLoading" class="notification-bell__empty">Loading notifications…</p>
        <p v-else-if="!inbox.rows.length" class="notification-bell__empty">You’re all caught up.</p>

        <div v-else class="notification-bell__list">
          <button
            v-for="item in inbox.rows.slice(0, 5)"
            :key="item.id"
            type="button"
            class="notification-bell__item"
            :class="{ 'notification-bell__item--unread': !item.is_read }"
            @click="activate(item)"
          >
            <span class="notification-bell__item-title">{{ item.title }}</span>
            <span class="notification-bell__item-message">{{ item.message }}</span>
            <time :datetime="item.created_at">{{ formatDate(item.created_at) }}</time>
          </button>
        </div>

        <button type="button" class="notification-bell__all" @click="openInbox">
          View inbox <span aria-hidden="true">→</span>
        </button>
      </section>
    </transition>
  </div>
</template>

<script setup>
import { operationalRole } from '@/schoolContext/transport.js'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { communicationIdentity } from '@/communication/navigation.js'
import { resetPrivateChat } from '@/api/privateChat'
import {
  loadNotifications,
  notificationInbox as inbox,
  refreshUnreadNotifications,
  setNotificationRead,
  syncNotificationIdentity,
} from '@/api/notificationInbox'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const open = ref(false)
const root = ref(null)
let pollId

const inboxRoutes = {
  principal: 'PrincipalNotifications',
  parent: 'ParentNotifications',
  teacher: 'TeacherNotifications',
  finance: 'FinanceNotifications',
}

function formatDate(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function safeDestination(item) {
  if (!item?.source_available || auth.user?.role !== 'parent') return null
  if (item.navigation === 'payment_receipt') return { name: 'ParentReceipts' }
  if (item.navigation === 'payment_proof' && /^\d+$/.test(String(item.source_id || ''))) {
    return { name: 'ParentPaymentProofDetail', params: { id: Number(item.source_id) } }
  }
  return null
}

async function activate(item) {
  const generation = inbox.generation
  if (!item.is_read) {
    try { await setNotificationRead(auth.user, item, true) } catch { /* The inbox shows the reconciled state. */ }
  }
  if (generation !== inbox.generation) return
  const destination = safeDestination(item)
  open.value = false
  if (destination) await router.push(destination)
}

async function toggle() {
  open.value = !open.value
  if (open.value) {
    await Promise.all([
      loadNotifications(auth.user, { page: 1 }),
      refreshUnreadNotifications(auth.user),
    ])
  }
}

async function openInbox() {
  const name = inboxRoutes[operationalRole(auth.user)]
  open.value = false
  if (name) await router.push({ name })
}

function onFocus() {
  if (document.visibilityState === 'visible') refreshUnreadNotifications(auth.user)
}

function onDocumentClick(event) {
  if (root.value && !root.value.contains(event.target)) open.value = false
}

watch(
  () => communicationIdentity(auth.user),
  () => {
    syncNotificationIdentity(auth.user)
    resetPrivateChat(auth.user)
    if (auth.user) refreshUnreadNotifications(auth.user)
    else open.value = false
  },
  { immediate: true, flush: 'sync' },
)
watch(() => route.fullPath, () => {
  open.value = false
  if (auth.user) refreshUnreadNotifications(auth.user)
})

onMounted(() => {
  window.addEventListener('focus', onFocus)
  document.addEventListener('visibilitychange', onFocus)
  document.addEventListener('pointerdown', onDocumentClick)
  pollId = window.setInterval(onFocus, 90000)
})
onBeforeUnmount(() => {
  window.removeEventListener('focus', onFocus)
  document.removeEventListener('visibilitychange', onFocus)
  document.removeEventListener('pointerdown', onDocumentClick)
  window.clearInterval(pollId)
})
</script>

<style scoped>
.notification-bell { position: relative; flex: 0 0 auto; }
.notification-bell__trigger { position: relative; display: grid; width: 42px; height: 42px; place-items: center; border: 1px solid #e2e8f0; border-radius: 14px; background: #fff; color: #334155; cursor: pointer; }
.notification-bell__trigger:hover { background: #f8fafc; }
.notification-bell__trigger svg { width: 21px; height: 21px; }
.notification-bell__badge { position: absolute; top: -5px; right: -5px; display: grid; min-width: 19px; height: 19px; place-items: center; padding: 0 5px; border: 2px solid white; border-radius: 999px; background: #e11d48; color: white; font-size: 10px; font-weight: 800; line-height: 1; }
.notification-bell__popover { position: absolute; z-index: 80; top: calc(100% + 12px); right: 0; width: min(360px, calc(100vw - 24px)); overflow: hidden; border: 1px solid #e2e8f0; border-radius: 18px; background: #fff; box-shadow: 0 20px 55px rgb(15 23 42 / 18%); color: #0f172a; }
.notification-bell__header { display: flex; align-items: flex-start; justify-content: space-between; padding: 16px 18px 12px; border-bottom: 1px solid #f1f5f9; }
.notification-bell__header div { display: grid; gap: 2px; }
.notification-bell__header strong { font-size: 14px; }
.notification-bell__header span { color: #64748b; font-size: 11px; }
.notification-bell__header button { width: 28px; height: 28px; border: 0; border-radius: 8px; background: #f1f5f9; color: #475569; font-size: 22px; line-height: 1; cursor: pointer; }
.notification-bell__list { max-height: 360px; overflow: auto; }
.notification-bell__item { display: grid; width: 100%; gap: 5px; padding: 13px 18px; border: 0; border-bottom: 1px solid #f1f5f9; background: white; color: inherit; text-align: left; cursor: pointer; }
.notification-bell__item:hover { background: #f8fafc; }
.notification-bell__item--unread { background: #fff7ed; }
.notification-bell__item-title { font-size: 12px; font-weight: 750; }
.notification-bell__item-message { display: -webkit-box; overflow: hidden; color: #475569; font-size: 12px; line-height: 1.45; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.notification-bell__item time { color: #94a3b8; font-size: 10px; }
.notification-bell__empty { margin: 0; padding: 23px 18px; color: #64748b; font-size: 12px; text-align: center; }
.notification-bell__error { margin: 0; padding: 10px 18px; color: #b91c1c; font-size: 12px; }
.notification-bell__all { display: flex; width: 100%; align-items: center; justify-content: space-between; padding: 13px 18px; border: 0; background: #f8fafc; color: #0369a1; font-size: 12px; font-weight: 700; text-align: left; cursor: pointer; }
.notification-popover-enter-active, .notification-popover-leave-active { transition: opacity .12s ease, transform .12s ease; }
.notification-popover-enter-from, .notification-popover-leave-to { opacity: 0; transform: translateY(-4px); }
@media (max-width: 640px) { .notification-bell__popover { position: fixed; top: 72px; right: 12px; } }
</style>
