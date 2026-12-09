<template>
  <section class="min-w-0 space-y-5">
    <header v-if="section === 'all'">
      <h2 class="text-lg font-semibold text-slate-900">Payment receipts</h2>
      <p class="mt-1 max-w-3xl text-sm leading-6 text-slate-500">
        Choose who receives a saved receipt when a new payment is confirmed. Automatic SMS is a separate switch and uses the saved guardian contacts.
      </p>
    </header>

    <div v-if="error" class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{{ error }}</div>
    <div v-if="notice" class="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800" role="status">{{ notice }}</div>
    <p v-if="loading && section === 'settings'" role="status" class="text-sm text-slate-500">Loading communication settings…</p>

    <section v-if="section !== 'history'" :aria-busy="loading" class="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5" aria-labelledby="automatic-messages-heading">
      <h2 id="automatic-messages-heading" class="text-base font-semibold text-slate-900">Automatic messages</h2>
      <h3 class="mt-5 text-xs font-semibold uppercase tracking-wide text-slate-500">Finance</h3>
      <div class="mt-3 flex items-start justify-between gap-4">
        <div>
          <label for="payment-automatic-sms" class="text-sm font-medium text-slate-800">Payment received</label>
          <p class="mt-1 text-xs leading-5 text-slate-500">Send SMS receipts for new confirmed payments.</p>
        </div>
        <label class="relative mt-0.5 inline-flex shrink-0 cursor-pointer items-center">
          <input id="payment-automatic-sms" v-model="draft.automatic_sms_enabled" type="checkbox" role="switch" aria-label="Send automatic SMS receipts" :disabled="!draft.recipient_policy || loading || saving" class="peer sr-only" />
          <span class="h-5 w-9 rounded-full bg-slate-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-blue-600 peer-checked:after:translate-x-4 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600 peer-disabled:opacity-50" aria-hidden="true"></span>
        </label>
      </div>
      <label class="mt-4 block">
        <span class="text-sm font-medium text-slate-700">Receipt recipients</span>
        <select id="payment-receipt-policy" v-model="draft.recipient_policy" :disabled="loading || saving" class="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 disabled:opacity-50">
          <option value="">Select a policy</option>
          <option value="all_linked_guardians">All active guardians linked to the student</option>
        </select>
      </label>
      <p class="mt-2 text-xs leading-5 text-slate-500">The recipient policy applies to saved inbox receipts and eligible SMS recipients. The switch controls SMS only.</p>
      <p v-if="!draft.recipient_policy" class="mt-2 text-xs text-amber-800">Select a recipient policy before enabling SMS.</p>
      <div class="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" :disabled="saving || loading" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50" @click="saveSettings">{{ saving ? 'Saving…' : 'Save settings' }}</button>
        <span class="text-xs text-slate-500">SMS {{ draft.automatic_sms_enabled ? 'enabled for future payments' : 'disabled' }}</span>
      </div>
      <BusinessMessageSettings />
    </section>

    <section v-if="section !== 'settings'" id="payment-receipts" class="space-y-3">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 class="text-base font-semibold text-slate-900">Recent confirmed payments</h3>
          <p class="mt-1 text-sm text-slate-500">Inbox and SMS dispositions for newly recorded payments.</p>
        </div>
        <button type="button" class="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50" @click="loadSettings">Refresh</button>
      </div>

      <div v-if="loading" role="status" class="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading payment communication history…</div>
      <div v-else-if="!events.length" class="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">No new payment communication events yet.</div>
      <div v-else class="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
        <article v-for="event in events" :key="event.id" class="min-w-0 p-4 sm:p-5">
          <header class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0 flex-1">
              <h4 class="break-words text-sm font-semibold text-slate-900">Payment {{ event.reference || `#${event.payment_id}` }}</h4>
              <p class="mt-1 text-xs tabular-nums text-slate-500">{{ formatDate(event.created_at) }} · KES {{ formatAmount(event.amount) }}</p>
            </div>
            <div class="flex flex-wrap gap-2 text-xs">
              <span class="rounded bg-slate-100 px-2 py-1 font-medium text-slate-700">Inbox: {{ event.recipient_status.replaceAll('_', ' ') }} · {{ event.inbox_recipient_count }} account(s)</span>
              <span class="rounded px-2 py-1 font-medium" :class="smsBadge(event.sms_disposition)">SMS: {{ label(event.sms_disposition) }}</span>
            </div>
          </header>
          <div v-if="event.contexts.length" class="mt-4 divide-y divide-slate-100 border-t border-slate-200">
            <div v-for="context in event.contexts" :key="context.id" class="flex flex-wrap items-center justify-between gap-3 py-3">
              <div class="min-w-0 flex-1">
                <p class="break-words text-sm font-medium tabular-nums text-slate-800">{{ context.student_name }} · KES {{ formatAmount(context.amount) }}</p>
                <p class="mt-1 break-words text-xs text-slate-500">SMS: {{ label(context.sms_disposition) }}<span v-if="context.sms_reason"> · {{ context.sms_reason }}</span></p>
              </div>
              <button v-if="context.can_retry" type="button" :disabled="retrying === context.id" class="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 disabled:opacity-50" @click="retry(context)">
                {{ retrying === context.id ? 'Queueing…' : 'Retry after top-up' }}
              </button>
            </div>
          </div>
          <p v-else class="mt-4 text-sm text-slate-500">No active linked guardian matched the selected recipient policy when this payment was confirmed.</p>
        </article>
      </div>
    </section>
  </section>
</template>

<script setup>
import { onMounted, reactive, ref, watch } from 'vue'
import api from '@/api/axios'
import BusinessMessageSettings from '@/communication/BusinessMessageSettings.vue'
import { useCommunicationScope } from '@/communication/useScope.js'

defineProps({ section: { type: String, default: 'all' } })
const current = useCommunicationScope('principal')

const loading = ref(false)
const saving = ref(false)
const retrying = ref(null)
const error = ref('')
const notice = ref('')
const events = ref([])
const draft = reactive({ recipient_policy: '', automatic_sms_enabled: false })

function readError(err) {
  const data = err?.response?.data
  if (typeof data?.detail === 'string') return data.detail
  const field = data && Object.values(data).find(value => typeof value === 'string' || Array.isArray(value))
  return Array.isArray(field) ? field[0] : (field || 'The request could not be completed.')
}

async function loadSettings() {
  if (!current()) return
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get('payment-communications/')
    if (!current()) return
    draft.recipient_policy = data.settings?.recipient_policy || ''
    draft.automatic_sms_enabled = !!data.settings?.automatic_sms_enabled
    events.value = data.events || []
  } catch (err) {
    error.value = readError(err)
  } finally {
    loading.value = false
  }
}

async function saveSettings() {
  if (!current()) return
  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    await api.patch('payment-communications/', {
      recipient_policy: draft.recipient_policy,
      automatic_sms_enabled: draft.automatic_sms_enabled,
    })
    if (!current()) return
    notice.value = 'Payment communication settings saved.'
    await loadSettings()
  } catch (err) {
    error.value = readError(err)
  } finally {
    saving.value = false
  }
}

async function retry(context) {
  if (!current()) return
  retrying.value = context.id
  error.value = ''
  notice.value = ''
  try {
    await api.post(`payment-communications/contexts/${context.id}/retry/`)
    if (!current()) return
    notice.value = 'The SMS retry is queued. Check SMS outcomes for confirmation.'
    await loadSettings()
  } catch (err) {
    error.value = readError(err)
  } finally {
    retrying.value = null
  }
}

function formatDate(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}
function formatAmount(value) {
  return Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function label(value) {
  return String(value || 'not requested').replaceAll('_', ' ')
}
function smsBadge(value) {
  if (['submitted', 'delivered'].includes(value)) return 'bg-emerald-100 text-emerald-800'
  if (['blocked_credits', 'blocked_configuration', 'blocked_limit', 'blocked_conflict', 'failed', 'uncertain', 'suppressed'].includes(value)) return 'bg-amber-100 text-amber-900'
  return 'bg-sky-100 text-sky-800'
}

watch(() => draft.recipient_policy, policy => { if (!policy) draft.automatic_sms_enabled = false })
onMounted(loadSettings)
</script>
