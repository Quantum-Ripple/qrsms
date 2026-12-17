<template>
  <div class="min-w-0 space-y-4">
    <button class="rounded py-1 text-sm font-medium text-blue-700 hover:underline" @click="router.push({ name: 'PrincipalSmsCampaigns' })">
      ← All SMS campaigns
    </button>

    <div v-if="loading && !stats" role="status" class="text-sm text-slate-500">Loading campaign…</div>
    <div v-else-if="error" role="alert" class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{{ error }}</div>

    <div v-else-if="stats" class="min-w-0 space-y-5">
      <section class="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <h2 class="mb-3 text-base font-semibold text-slate-900">SMS campaign</h2>
        <p class="whitespace-pre-line break-words text-sm leading-6 text-slate-800">{{ stats.campaign.body }}</p>
        <p class="text-sm text-gray-500 mt-3">
          Created {{ formatDate(stats.campaign.created_at) }} for
          <span>{{ audienceLabel(stats.campaign) }}</span>
          as {{ stats.campaign.sender_name }} · {{ campaignStatus(stats.campaign.status) }}
        </p>
        <p v-if="stats.campaign.status === 'completed'" class="text-sm text-amber-700 mt-2">
          Processing is complete. This does not mean every recipient received the message; check the outcomes below.
        </p>
        <p v-if="stats.campaign.pause_reason" class="text-sm text-red-700 mt-2">Paused: {{ stats.campaign.pause_reason }}</p>
      </section>

      <dl class="grid grid-cols-2 gap-px overflow-hidden break-words rounded-lg border border-slate-200 bg-slate-200 lg:grid-cols-4">
        <div class="bg-white p-3 sm:p-4"><dt class="text-xs text-slate-500">Recipients</dt><dd class="mt-1 text-base font-semibold tabular-nums text-slate-900">{{ stats.total }}</dd></div>
        <div class="bg-white p-3 sm:p-4"><dt class="text-xs text-slate-500">Queued</dt><dd class="mt-1 text-base font-semibold tabular-nums text-slate-900">{{ stats.queued }}</dd></div>
        <div class="bg-white p-3 sm:p-4"><dt class="text-xs text-slate-500">Submission in progress</dt><dd class="mt-1 text-base font-semibold tabular-nums text-slate-900">{{ stats.processing }}</dd></div>
        <div class="bg-white p-3 sm:p-4"><dt class="text-xs text-slate-500">Accepted; delivery unconfirmed</dt><dd class="mt-1 text-base font-semibold tabular-nums text-slate-900">{{ stats.sent }}</dd></div>
        <div class="bg-white p-3 sm:p-4"><dt class="text-xs text-slate-500">Delivered</dt><dd class="mt-1 text-base font-semibold tabular-nums text-green-700">{{ stats.delivered }}</dd></div>
        <div class="bg-white p-3 sm:p-4"><dt class="text-xs text-slate-500">Failed/rejected/expired/unreachable</dt><dd class="mt-1 text-base font-semibold tabular-nums text-red-700">{{ stats.failed }}</dd></div>
        <div class="bg-white p-3 sm:p-4"><dt class="text-xs text-slate-500">Skipped before submission</dt><dd class="mt-1 text-base font-semibold tabular-nums text-amber-800">{{ stats.skipped }}</dd></div>
        <div class="bg-white p-3 sm:p-4"><dt class="text-xs text-slate-500">Unknown; awaiting confirmation</dt><dd class="mt-1 text-base font-semibold tabular-nums text-amber-800">{{ stats.unknown }}</dd></div>
      </dl>

      <section class="text-sm leading-6 text-slate-700">
        <p>
          Delivered: <strong>{{ stats.delivered }} of {{ stats.total }}</strong>
          recipients ({{ stats.delivery_rate }}%).
        </p>
        <p class="mt-2">
          Credits reserved: <strong>{{ stats.campaign.credits_reserved }}</strong>
          · Released: <strong>{{ stats.campaign.credits_released }}</strong>
          · Used: <strong>{{ stats.campaign.credits_used }}</strong>
          <span class="text-gray-500">(SMS parts, not KES)</span>
        </p>
        <ul v-if="stats.failure_reasons?.length" class="mt-3 list-disc pl-5">
          <li v-for="reason in stats.failure_reasons" :key="reason.failure_reason">
            {{ reason.failure_reason }}: {{ reason.count }}
          </li>
        </ul>
        <p v-if="stats.skipped_before_acceptance && Object.keys(stats.skipped_before_acceptance).length" class="mt-3 text-xs text-slate-500">
          Excluded before acceptance: {{ stats.skipped_before_acceptance.invalid_numbers || 0 }} invalid contacts,
          {{ stats.skipped_before_acceptance.duplicate_numbers || 0 }} duplicates,
          {{ stats.skipped_before_acceptance.opted_out_numbers || 0 }} opted out.
        </p>
      </section>

      <section class="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <h2 class="text-base font-semibold text-slate-900">Recipient outcomes</h2>
          <select v-model="statusFilter" class="max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" aria-label="Filter recipient status">
            <option value="">All statuses</option>
            <option value="queued">Queued</option>
            <option value="processing">Processing</option>
            <option value="sent">Accepted</option>
            <option value="delivered">Delivered</option>
            <option value="failed">Failed</option>
            <option value="rejected">Rejected</option>
            <option value="skipped">Skipped before submission</option>
            <option value="expired">Expired</option>
            <option value="unreachable">Unreachable</option>
            <option value="unknown">Unknown</option>
          </select>
        </div>
        <p v-if="!recipients.length && !loading" class="p-4 text-sm text-slate-500">No recipients match this status.</p>
        <div v-else class="portal-table-scroll max-w-full overflow-x-auto" role="region" aria-label="Recipient delivery and attempt details" tabindex="0">
          <table class="w-full min-w-[44rem] text-sm">
            <thead class="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
              <tr><th class="p-3">Phone</th><th class="p-3">Outcome</th><th class="p-3 text-right">Attempts</th><th class="p-3">Attempt details</th><th class="p-3">Note</th><th v-if="stats.campaign.is_personalized" class="p-3">Personalized message</th></tr>
            </thead>
            <tbody>
              <tr v-for="recipient in recipients" :key="recipient.id" class="border-t border-slate-100 align-top text-slate-700 hover:bg-slate-50">
                <td class="whitespace-nowrap p-3 tabular-nums">{{ recipient.phone }}</td>
                <td class="p-3">{{ recipientStatus(recipient.status) }}</td>
                <td class="p-3 text-right tabular-nums">{{ recipient.attempt_count }}</td>
                <td class="p-3 text-xs leading-6 text-slate-600">
                  <div v-for="attempt in recipient.attempts" :key="attempt.number">
                    #{{ attempt.number }} {{ attempt.outcome }}<span v-if="attempt.code"> · {{ attempt.code }}</span>
                    <span v-if="attempt.started_at"> · Started {{ formatDate(attempt.started_at) }}</span>
                    <span v-if="attempt.finished_at"> · Finished {{ formatDate(attempt.finished_at) }}</span>
                  </div>
                  <p v-if="recipient.attempt_count > (recipient.attempts?.length || 0)" class="text-slate-500">Showing the latest {{ recipient.attempts?.length || 0 }} attempts.</p>
                  <span v-if="!recipient.attempts?.length">No provider submission</span>
                </td>
                <td class="p-3 text-xs leading-6 text-slate-500">{{ recipient.failure_reason || '—' }}</td>
                <td v-if="stats.campaign.is_personalized" class="max-w-sm p-3 text-xs leading-6 text-slate-600"><details><summary class="cursor-pointer text-blue-700">View saved message</summary><p class="mt-2 whitespace-pre-wrap break-words">{{ recipient.body }}</p></details></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="recipientPagination && recipientPagination.count > 20" class="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 p-4 text-sm">
          <button class="rounded-lg border border-slate-300 px-3 py-2 disabled:opacity-40" :disabled="!recipientPagination.previous || loading" @click="loadRecipientPage(recipientPage - 1)">Previous</button>
          <span class="text-sm text-gray-600">Page {{ recipientPage }} of {{ recipientTotalPages }}</span>
          <button class="rounded-lg border border-slate-300 px-3 py-2 disabled:opacity-40" :disabled="!recipientPagination.next || loading" @click="loadRecipientPage(recipientPage + 1)">Next</button>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import * as smsApi from '../../api/sms.js'
import { useCommunicationScope } from '@/communication/useScope.js'

const current = useCommunicationScope('principal')

const route = useRoute()
const router = useRouter()
const stats = ref(null)
const recipients = ref([])
const recipientPagination = ref(null)
const recipientPage = ref(1)
const statusFilter = ref('')
const loading = ref(true)
const error = ref('')
const recipientTotalPages = computed(() => Math.max(1, Math.ceil((recipientPagination.value?.count || 0) / 20)))
let timer = null
let loadSequence = 0

async function load() {
  if (!current()) return
  const sequence = ++loadSequence
  loading.value = true
  error.value = ''
  try {
    const [summary, recipientResponse] = await Promise.all([
      smsApi.getCampaignStats(route.params.id),
      smsApi.getCampaignRecipients(route.params.id, statusFilter.value, recipientPage.value),
    ])
    if (!current() || sequence !== loadSequence) return
    stats.value = summary
    recipients.value = smsApi.rows(recipientResponse)
    recipientPagination.value = Array.isArray(recipientResponse) ? null : recipientResponse
  } catch (err) {
    if (sequence === loadSequence) error.value = smsApi.errorText(err)
  } finally {
    if (sequence === loadSequence) loading.value = false
  }
}

function loadRecipientPage(page) {
  recipientPage.value = page
  load()
}

function campaignStatus(status) {
  return ({ queued: 'Queued', sending: 'Processing', completed: 'Processing complete', paused: 'Paused' })[status] || status
}

function recipientStatus(status) {
  return ({ queued: 'Queued', processing: 'Submission in progress', sent: 'Accepted; delivery unconfirmed', skipped: 'Skipped before submission', unknown: 'Unknown; awaiting confirmation' })[status] || status
}

function audienceLabel(campaign) {
  const filters = campaign.filters || {}
  const selected = []
  if (filters.class_level) selected.push(`class ${filters.class_level}`)
  if (filters.stream) selected.push(`stream ${filters.stream}`)
  if (filters.fees_unpaid) selected.push(filters.term ? `unpaid invoices, term ${filters.term}` : 'unpaid invoices')
  return selected.length ? `${campaign.target_audience} · ${selected.join(', ')}` : campaign.target_audience
}

function formatDate(value) {
  return new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
}

watch(statusFilter, () => {
  recipientPage.value = 1
  load()
})

onMounted(() => {
  load()
  timer = setInterval(() => {
    if (stats.value && ['completed', 'paused'].includes(stats.value.campaign.status)) return
    load()
  }, 5000)
})

onBeforeUnmount(() => { loadSequence += 1; clearInterval(timer) })
</script>
