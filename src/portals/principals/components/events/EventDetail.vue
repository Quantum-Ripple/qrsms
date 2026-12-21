<template>
  <div class="min-w-0 max-w-3xl space-y-4">
    <button class="rounded py-1 text-sm font-medium text-blue-700 hover:underline" @click="router.push({ name: listRoute })">
      ← Back to announcements
    </button>
    <div v-if="loading" role="status" class="text-sm text-slate-500">Loading announcement…</div>
    <div v-else-if="error" role="alert" class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{{ error }}</div>
    <article v-else-if="announcement" class="rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
        <span class="rounded bg-slate-100 px-2 py-1 text-xs font-medium capitalize text-slate-700">{{ announcement.target_audience }}</span>
        <time class="text-xs text-slate-500" :datetime="announcement.created_at">{{ formatDate(announcement.created_at) }}</time>
      </div>
      <h2 class="mb-4 break-words text-xl font-semibold text-slate-900">{{ announcement.title }}</h2>
      <p class="whitespace-pre-line break-words text-sm leading-7 text-slate-700">{{ announcement.message }}</p>
      <div v-if="operationalRole(auth.user) === 'principal' && announcement.fcm_status && announcement.fcm_status !== 'not_requested'" class="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-500">
        <p>Mobile push: {{ pushLabel(announcement.fcm_status) }}. Provider acceptance does not confirm handset delivery.</p>
        <p v-if="announcement.fcm_result?.error" class="mt-2">{{ announcement.fcm_result.error }}</p>
        <button v-if="['pending', 'not_submitted'].includes(announcement.fcm_status)" type="button" :disabled="retrying" class="mt-3 text-sm text-blue-700 underline disabled:opacity-50" @click="retryPush">Retry mobile push</button>
      </div>
      <p v-if="announcement.created_by_name" class="mt-6 break-words border-t border-slate-100 pt-4 text-xs text-slate-500">Created by {{ announcement.created_by_name }}</p>
    </article>
    <div v-else class="text-gray-500">Announcement not found.</div>
  </div>
</template>

<script setup>
import { operationalRole } from '@/schoolContext/transport.js'
import { onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { useCommunicationScope } from '@/communication/useScope.js'
import * as eventApi from '../../api/events.js'

const props = defineProps({ id: { type: [String, Number], required: true }, listRoute: { type: String, default: 'PrincipalEvents' } })
const router = useRouter()
const auth = useAuthStore()
const current = useCommunicationScope()
const announcement = ref(null)
const loading = ref(false)
const error = ref('')
const retrying = ref(false)
let sequence = 0

async function load() {
  const request = ++sequence
  loading.value = true
  error.value = ''
  announcement.value = null
  try {
    const data = await eventApi.viewEvent(props.id)
    if (current() && request === sequence) announcement.value = data
  } catch (err) {
    if (current() && request === sequence) error.value = err?.response?.data?.detail || 'Failed to load announcement.'
  } finally {
    if (current() && request === sequence) loading.value = false
  }
}

function pushLabel(value) {
  return ({ pending: 'not started', not_submitted: 'not submitted', submitting: 'submission in progress; outcome may be uncertain',
    complete: 'provider accepted', partial: 'partially accepted', failed: 'provider rejected', uncertain: 'uncertain; do not resend', no_devices: 'no eligible mobile devices' })[value] || value
}

async function retryPush() {
  if (!current() || operationalRole(auth.user) !== 'principal' || retrying.value || !['pending', 'not_submitted'].includes(announcement.value?.fcm_status)) return
  retrying.value = true
  try { await eventApi.retryAnnouncementPush(props.id); if (current()) await load() }
  catch (err) { if (current()) error.value = err?.response?.data?.detail || 'Mobile push cannot be retried.' }
  finally { if (current()) retrying.value = false }
}

function formatDate(value) {
  return new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
}

onMounted(load)
watch(() => props.id, load)
</script>
