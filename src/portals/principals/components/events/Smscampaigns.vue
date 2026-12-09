<template>
  <div class="min-w-0 space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-base font-semibold text-slate-900">SMS history</h2>
      <div class="flex flex-wrap items-center gap-3">
        <p v-if="wallet" class="text-sm text-slate-600">School wallet: <strong class="tabular-nums text-slate-900">{{ wallet.balance }}</strong> credits</p>
        <button type="button" class="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" @click="showTopUp = true">
          Top up
        </button>
      </div>
    </div>
    <p class="text-xs text-slate-500">School credits count SMS parts, not the provider's live balance.</p>

    <div v-if="loading" role="status" class="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading SMS history…</div>
    <div v-else-if="error" role="alert" class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{{ error }}</div>
    <div v-else-if="!campaigns.length" class="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">No SMS campaigns yet.</div>

    <div v-else class="max-w-full overflow-x-auto rounded-lg border border-slate-200 bg-white" role="region" aria-label="SMS campaign history" tabindex="0">
      <table class="w-full min-w-[48rem] text-sm">
        <thead class="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
          <tr>
            <th class="p-3">Date</th><th class="p-3">Message</th><th class="p-3">Audience</th>
            <th class="p-3 text-right">Recipients</th><th class="p-3 text-right">Credits used</th><th class="p-3">Status</th><th class="p-3"><span class="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="campaign in campaigns" :key="campaign.id" class="border-t border-slate-100 text-slate-700 hover:bg-slate-50">
            <td class="whitespace-nowrap p-3 text-xs text-slate-500">{{ formatDate(campaign.created_at) }}</td>
            <td class="max-w-xs truncate p-3" :title="campaign.body">{{ campaign.body }}</td>
            <td class="p-3">{{ audienceLabel(campaign) }}</td>
            <td class="p-3 text-right tabular-nums">{{ campaign.recipient_count }}</td>
            <td class="whitespace-nowrap p-3 text-right tabular-nums">{{ campaign.credits_used }} credits</td>
            <td class="p-3"><span class="whitespace-nowrap rounded bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">{{ campaignStatus(campaign.status) }}</span></td>
            <td class="p-3 text-right">
              <button class="text-blue-600 hover:underline" @click="router.push({ name: 'PrincipalSmsCampaignDetail', params: { id: campaign.id } })">
                View →
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="pagination && pagination.count > 20" class="flex flex-wrap items-center justify-end gap-3 text-sm">
      <button class="rounded-lg border border-slate-300 bg-white px-3 py-2 disabled:opacity-40" :disabled="!pagination.previous || loading" @click="load(page - 1)">Previous</button>
      <span class="text-slate-600">Page {{ page }} of {{ totalPages }}</span>
      <button class="rounded-lg border border-slate-300 bg-white px-3 py-2 disabled:opacity-40" :disabled="!pagination.next || loading" @click="load(page + 1)">Next</button>
    </div>

    <SmsTopUpModal v-model="showTopUp" @done="load(page)" />
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import * as smsApi from '../../api/sms.js'
import SmsTopUpModal from './Smstopupmodal.vue'
import { useCommunicationScope } from '@/communication/useScope.js'

const current = useCommunicationScope('principal')

const router = useRouter()
const campaigns = ref([])
const pagination = ref(null)
const page = ref(1)
const wallet = ref(null)
const loading = ref(true)
const error = ref('')
const showTopUp = ref(false)
const totalPages = computed(() => Math.max(1, Math.ceil((pagination.value?.count || 0) / 20)))

async function load(requestedPage = 1) {
  if (!current()) return
  loading.value = true
  error.value = ''
  try {
    const [list, currentWallet] = await Promise.all([smsApi.listCampaigns(requestedPage), smsApi.getWallet()])
    if (!current()) return
    campaigns.value = smsApi.rows(list)
    pagination.value = Array.isArray(list) ? null : list
    wallet.value = currentWallet
    page.value = requestedPage
  } catch (err) {
    error.value = smsApi.errorText(err)
  } finally {
    loading.value = false
  }
}

function campaignStatus(status) {
  return ({ queued: 'Queued', sending: 'Processing', completed: 'Processing complete', paused: 'Paused' })[status] || status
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

onMounted(() => load(1))
</script>
