<template>
  <section class="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5" aria-labelledby="delivery-settings-heading">
    <h2 id="delivery-settings-heading" class="text-base font-semibold text-slate-900">Delivery settings</h2>
    <p v-if="loading" role="status" class="mt-4 text-sm text-slate-500">Loading delivery settings…</p>
    <div v-else-if="error" role="alert" class="mt-4 text-sm text-red-700">
      {{ error }}
      <button type="button" class="ml-1 font-semibold underline" @click="load">Try again</button>
    </div>
    <dl v-else class="mt-4 divide-y divide-slate-100 text-sm">
      <div class="pb-4">
        <dt class="text-xs font-medium text-slate-500">Sender ID</dt>
        <dd class="mt-1 break-words font-semibold text-slate-900">{{ wallet?.sender_is_approved ? wallet.sender_id : 'Not configured' }}</dd>
        <p v-if="!wallet?.sender_is_approved" class="mt-1 text-xs leading-5 text-amber-800">An approved sender ID is required to send SMS.</p>
      </div>
      <div class="py-4">
        <dt class="text-xs font-medium text-slate-500">SMS credit balance</dt>
        <dd class="mt-1 flex flex-wrap items-baseline justify-between gap-2">
          <span class="font-semibold tabular-nums text-slate-900">{{ formatCredits(wallet?.balance) }} <span class="text-xs font-normal text-slate-500">credits</span></span>
          <button type="button" class="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50" @click="showTopUp = true">Top up</button>
        </dd>
      </div>
      <div class="py-4">
        <dt class="text-xs font-medium text-slate-500">Mobile push</dt>
        <dd class="mt-1 font-medium text-slate-800">Mobile app only</dd>
      </div>
      <div class="pt-4">
        <dt class="text-xs font-medium text-slate-500">Delivery outcomes</dt>
        <dd class="mt-2"><RouterLink :to="{ name: 'PrincipalSmsCampaigns' }" class="font-semibold text-blue-700 hover:underline">View SMS history →</RouterLink></dd>
      </div>
    </dl>
    <details v-if="wallet && !loading && !error" class="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
      <summary class="w-fit cursor-pointer font-medium text-slate-600">About delivery</summary>
      <div class="mt-2 space-y-2 leading-5">
        <p>Sender IDs are managed by your SMS provider.</p>
        <p>School credits cover SMS parts; they are separate from your provider's balance.</p>
        <p>Push notifications reach registered mobile apps only.</p>
      </div>
    </details>
    <SmsTopUpModal v-model="showTopUp" @done="load" />
  </section>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import api from '@/api/axios'
import { useCommunicationScope } from './useScope.js'
import SmsTopUpModal from '../portals/principals/components/events/Smstopupmodal.vue'

const current = useCommunicationScope('principal')
const wallet = ref(null)
const loading = ref(true)
const error = ref('')
const showTopUp = ref(false)
let version = 0

async function load() {
  if (!current()) return
  const request = ++version
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get('wallet/')
    if (current() && request === version) wallet.value = data
  } catch (err) {
    if (current() && request === version) error.value = err?.response?.data?.detail || 'Delivery settings could not be loaded.'
  } finally {
    if (current() && request === version) loading.value = false
  }
}
function formatCredits(value) {
  return value !== null && value !== undefined && Number.isFinite(Number(value)) ? Number(value).toLocaleString() : '—'
}
onMounted(load)
</script>
