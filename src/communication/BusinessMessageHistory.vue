<template>
  <section class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h3 class="text-base font-semibold text-slate-900">Results and absence notifications</h3>
      <button type="button" class="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600" @click="load">Refresh notifications</button>
    </div>
    <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>
    <p v-if="loading" role="status" class="text-sm text-slate-500">Loading notification outcomes…</p>
    <p v-else-if="!events.length" class="text-sm text-slate-500">No results or confirmed-absence events yet.</p>
    <div v-else class="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
      <article v-for="event in events" :key="event.id" class="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
        <div><strong class="font-medium text-slate-800">{{ event.message_type === 'results_published' ? 'Results published' : 'Student absence' }}</strong><p class="mt-1 text-xs text-slate-500">{{ new Date(event.created_at).toLocaleString() }} · Inbox: {{ event.inbox_recipient_count }} · SMS: {{ event.sms_state.replaceAll('_', ' ') }}</p><p v-if="event.sms_reason" class="mt-1 text-xs text-slate-500">{{ event.sms_reason }}</p></div>
        <div class="flex flex-wrap gap-3">
          <RouterLink v-if="event.campaign_id" :to="{ name: 'PrincipalSmsCampaignDetail', params: { id: event.campaign_id } }" class="text-blue-700 hover:underline">View outcomes</RouterLink>
          <button v-if="event.can_retry" type="button" :disabled="retrying === event.id" class="text-amber-800 underline" @click="retry(event.id)">Retry notification after top-up</button>
        </div>
      </article>
    </div>
  </section>
</template>
<script setup>
import { onMounted, ref } from 'vue'
import api from '@/api/axios'
import { useCommunicationScope } from './useScope.js'
const current = useCommunicationScope('principal')
const events = ref([]), loading = ref(true), error = ref(''), retrying = ref(null)
async function load() {
  if (!current()) return
  loading.value = true
  try { const { data } = await api.get('business-communications/'); if (current()) events.value = data.events || [] }
  catch { if (current()) error.value = 'Notification outcomes could not be loaded.' }
  finally { if (current()) loading.value = false }
}
async function retry(id) {
  if (!current()) return
  retrying.value = id; error.value = ''
  try { await api.post(`business-communications/${id}/retry/`, {}); if (current()) await load() }
  catch (err) { if (current()) error.value = err?.response?.data?.detail || 'This notification cannot be retried.' }
  finally { if (current()) retrying.value = null }
}
onMounted(load)
</script>
