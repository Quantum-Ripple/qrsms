<template>
  <div class="space-y-5 pb-6">
    <header class="flex flex-wrap items-start justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div><h1 class="text-2xl font-bold tracking-tight text-slate-900">Payment Verification</h1></div>
      <button type="button" :disabled="loading || summaryLoading" class="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50" @click="refresh">Refresh</button>
    </header>
    <p v-if="!authorized" role="alert" class="rounded-xl bg-red-50 p-4 text-sm text-red-800">You do not have permission to review payment proofs.</p>
    <template v-else>
      <div v-if="summaryError" role="alert" class="rounded-xl bg-red-50 p-3 text-sm text-red-800"><p>{{ summaryError }}</p><button type="button" class="mt-2 underline" @click="loadSummary">Retry counts</button></div>
      <section class="grid gap-3 sm:grid-cols-3" aria-label="All submission counts" :aria-busy="summaryLoading">
        <article v-for="status in PROOF_STATUSES" :key="status.value" class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p class="text-sm font-medium text-slate-500">{{ status.value === 'PENDING' ? 'Pending verification' : status.label }}</p><p class="mt-2 text-3xl font-bold" :class="status.value === 'PENDING' ? 'text-orange-700' : 'text-slate-900'">{{ summaryLoading ? '…' : summary?.[status.value] ?? '—' }}</p></article>
      </section>
      <section class="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <form class="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 xl:grid-cols-[minmax(240px,2fr)_1fr_1fr_1fr_auto]" @submit.prevent="applyFilters">
          <div><label for="verification-search" class="mb-1 block text-xs font-semibold text-slate-600">Search submissions</label><input id="verification-search" v-model="filters.search" type="search" placeholder="Name, admission number or reference" class="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" /></div>
          <div><label for="verification-status" class="mb-1 block text-xs font-semibold text-slate-600">Status</label><select id="verification-status" v-model="filters.status" class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"><option value="">All statuses</option><option v-for="status in PROOF_STATUSES" :key="status.value" :value="status.value">{{ status.label }}</option></select></div>
          <div><label for="verification-date-from" class="mb-1 block text-xs font-semibold text-slate-600">Payment date from</label><input id="verification-date-from" v-model="filters.payment_date_from" type="date" class="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" /></div>
          <div><label for="verification-date-to" class="mb-1 block text-xs font-semibold text-slate-600">Payment date to</label><input id="verification-date-to" v-model="filters.payment_date_to" type="date" class="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" /></div>
          <div class="flex items-end gap-2"><button type="submit" class="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white">Apply</button><button type="button" class="rounded-xl border px-3 py-2.5 text-sm" @click="clearFilters">Clear</button></div>
        </form>
        <p v-if="filterError" role="alert" class="m-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{{ filterError }}</p>
        <div v-if="listError" role="alert" class="m-4 rounded-xl bg-red-50 p-3 text-sm text-red-800"><p>{{ listError }}</p><button type="button" class="mt-2 underline" @click="loadProofs(page)">Retry submissions</button></div>
        <p v-else-if="loading" role="status" class="p-10 text-center text-sm text-slate-500">Loading submissions…</p>
        <p v-else-if="!proofs.length" class="p-10 text-center text-sm text-slate-500">No submissions match these filters.</p>
        <ProofTable v-else :proofs="proofs" finance />
        <ProofPagination :count="count" :page="page" :busy="loading" @change="loadProofs" />
      </section>
      <ProofReview v-if="route.params.id" :id="route.params.id" finance @close="router.push({ name: 'FinancePaymentVerification' })" @reviewed="refresh" />
    </template>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../../../stores/authStore'
import { getPaymentProofSummary, listPaymentProofs } from '../../../api/payproof'
import { getErrorMessage } from '../../../utils/apiError'
import { canReviewPaymentProofs, PROOF_STATUSES } from '../../../utils/paymentProof'
import ProofPagination from '../../../components/payproof/ProofPagination.vue'
import ProofReview from '../../../components/payproof/ProofReview.vue'
import ProofTable from '../../../components/payproof/ProofTable.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const authorized = computed(() => canReviewPaymentProofs(auth.user))
const filters = reactive({ search: '', status: 'PENDING', payment_date_from: '', payment_date_to: '' })
const appliedFilters = ref({ status: 'PENDING' })
const filterError = ref('')
const proofs = ref([])
const count = ref(0)
const page = ref(1)
const loading = ref(false)
const listError = ref('')
const summary = ref(null)
const summaryLoading = ref(false)
const summaryError = ref('')
let listSequence = 0
let summarySequence = 0

async function loadProofs(requestedPage = 1) {
  if (!authorized.value) return
  const request = ++listSequence
  page.value = requestedPage
  loading.value = true
  listError.value = ''
  try {
    const data = await listPaymentProofs({ ...appliedFilters.value, page: requestedPage, page_size: 25 })
    if (request !== listSequence) return
    count.value = data.count
    const lastPage = Math.max(1, Math.ceil(data.count / 25))
    if (requestedPage > lastPage) return loadProofs(lastPage)
    proofs.value = data.results
  } catch (err) {
    if (request !== listSequence) return
    // Reviewing the last pending row can remove the final page.
    if (requestedPage > 1 && err.response?.status === 404) return loadProofs(1)
    listError.value = getErrorMessage(err, 'Could not load payment proofs.')
  } finally { if (request === listSequence) loading.value = false }
}
async function loadSummary() {
  if (!authorized.value) return
  const request = ++summarySequence
  summaryLoading.value = true
  summaryError.value = ''
  try {
    const data = await getPaymentProofSummary()
    if (request === summarySequence) summary.value = data
  } catch (err) { if (request === summarySequence) { summary.value = null; summaryError.value = getErrorMessage(err, 'Could not load verification counts.') } }
  finally { if (request === summarySequence) summaryLoading.value = false }
}
function applyFilters() {
  filterError.value = ''
  if (filters.payment_date_from && filters.payment_date_to && filters.payment_date_from > filters.payment_date_to) { filterError.value = 'The start date must be on or before the end date.'; return }
  appliedFilters.value = Object.fromEntries(Object.entries(filters).map(([key, value]) => [key, value.trim()]).filter(([, value]) => value))
  loadProofs(1)
}
function clearFilters() { Object.assign(filters, { search: '', status: '', payment_date_from: '', payment_date_to: '' }); applyFilters() }
function refresh() { return Promise.all([loadProofs(page.value), loadSummary()]) }
onMounted(refresh)
onBeforeUnmount(() => { listSequence++; summarySequence++ })
</script>
