<template>
  <section class="min-w-0 space-y-4">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="sr-only">Notifications</h2>
        <p class="text-sm text-slate-600">Saved updates for your account.</p>
      </div>
      <div class="flex items-center gap-2" aria-label="Filter notifications">
        <button
          type="button"
          class="rounded-lg border px-3 py-2 text-sm font-medium"
          :aria-pressed="filter === null"
          :class="filter === null ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-slate-300 bg-white text-slate-600'"
          @click="setFilter(null)"
        >All <span class="ml-1 opacity-70">{{ inbox.count }}</span></button>
        <button
          type="button"
          class="rounded-lg border px-3 py-2 text-sm font-medium"
          :aria-pressed="filter === false"
          :class="filter === false ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-slate-300 bg-white text-slate-600'"
          @click="setFilter(false)"
        >Unread <span class="ml-1 opacity-70">{{ inbox.unreadCount }}</span></button>
      </div>
    </header>

    <div v-if="inbox.error" class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
      {{ inbox.error }}
      <button type="button" class="ml-2 font-bold underline" @click="refresh">Try again</button>
    </div>
    <div v-if="actionError" class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
      {{ actionError }}
    </div>

    <div v-if="inbox.listLoading" role="status" class="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">
      Loading notifications…
    </div>
    <div v-else-if="!inbox.rows.length" class="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">
      No notifications in this view.
    </div>
    <div v-else class="min-w-0 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
      <article
        v-for="item in inbox.rows"
        :key="item.id"
        class="flex min-w-0 flex-col gap-3 p-4 sm:flex-row sm:items-start sm:gap-4"
        :class="{ 'bg-blue-50/40': !item.is_read }"
      >
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="font-semibold text-slate-900">{{ item.title }}</h3>
            <span v-if="!item.is_read" class="rounded bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">Unread</span>
          </div>
          <p class="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">{{ item.message }}</p>
          <time class="mt-2 block text-xs text-slate-500" :datetime="item.created_at">{{ formatDate(item.created_at) }}</time>
          <p v-if="!item.source_available" class="mt-2 text-xs font-medium text-slate-500">The linked item is no longer available.</p>
          <button
            v-else-if="destinationFor(item)"
            type="button"
            class="mt-2 rounded py-1 text-sm font-medium text-blue-700 hover:underline"
            @click="openItem(item)"
          >{{ item.navigation === 'payment_receipt' ? 'Open payment receipts' : 'Open payment proof' }} →</button>
        </div>
        <button
          type="button"
          class="shrink-0 self-start rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          @click="toggleRead(item)"
        >{{ item.is_read ? 'Mark unread' : 'Mark read' }}</button>
      </article>
    </div>

    <footer v-if="inbox.count > 20" class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-xs text-slate-500">Page {{ inbox.page }} · {{ inbox.count }} notifications</p>
      <div class="flex gap-2">
        <button type="button" class="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-40" :disabled="!inbox.previous || inbox.listLoading" @click="changePage(inbox.page - 1)">Previous</button>
        <button type="button" class="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-40" :disabled="!inbox.next || inbox.listLoading" @click="changePage(inbox.page + 1)">Next</button>
      </div>
    </footer>
  </section>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { communicationIdentity } from '@/communication/navigation.js'
import { useCommunicationScope } from '@/communication/useScope.js'
import {
  loadNotifications,
  notificationInbox as inbox,
  refreshUnreadNotifications,
  setNotificationRead,
  syncNotificationIdentity,
} from '@/api/notificationInbox'

const auth = useAuthStore()
const router = useRouter()
const filter = ref(null)
const actionError = ref('')
const current = useCommunicationScope()

function formatDate(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function destinationFor(item) {
  if (!item?.source_available || auth.user?.role !== 'parent') return null
  if (item.navigation === 'payment_receipt') return { name: 'ParentReceipts' }
  if (item.navigation === 'payment_proof' && /^\d+$/.test(String(item.source_id || ''))) {
    return { name: 'ParentPaymentProofDetail', params: { id: Number(item.source_id) } }
  }
  return null
}

async function refresh() {
  if (!current()) return
  await Promise.all([
    loadNotifications(auth.user, { page: inbox.page || 1, isRead: filter.value }),
    refreshUnreadNotifications(auth.user),
  ])
}

async function setFilter(value) {
  filter.value = value
  await loadNotifications(auth.user, { page: 1, isRead: value })
}

async function changePage(page) {
  await loadNotifications(auth.user, { page, isRead: filter.value })
}

async function toggleRead(item) {
  if (!current()) return
  actionError.value = ''
  const nextRead = !item.is_read
  try {
    await setNotificationRead(auth.user, item, nextRead)
    if (!current()) return
    if (filter.value === false && nextRead) {
      await loadNotifications(auth.user, { page: inbox.page, isRead: filter.value })
    }
  } catch {
    actionError.value = inbox.error || 'Read state could not be saved. Your inbox has been refreshed.'
  }
}

async function openItem(item) {
  const destination = destinationFor(item)
  if (!destination) return
  if (!item.is_read) await toggleRead(item)
  if (!current()) return
  await router.push(destination)
}

function onFocus() {
  if (document.visibilityState === 'visible') refresh()
}

watch(
  () => communicationIdentity(auth.user),
  () => {
    syncNotificationIdentity(auth.user)
    filter.value = null
    if (auth.user) refresh()
  },
  { immediate: true },
)

onMounted(() => {
  document.addEventListener('visibilitychange', onFocus)
  window.addEventListener('focus', onFocus)
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onFocus)
  window.removeEventListener('focus', onFocus)
})
</script>
