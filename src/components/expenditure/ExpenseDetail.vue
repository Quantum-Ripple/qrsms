<template>
  <section class="portal-page min-w-0 space-y-4">
    <header class="portal-toolbar flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-xl font-semibold">Expense details</h1>
      <button type="button" class="rounded border px-3 py-2 text-sm" @click="back">{{ embedded ? 'View all expenditures' : 'Back to expenditure register' }}</button>
    </header>
    <p v-if="notice" role="status" class="rounded bg-green-50 p-3 text-sm text-green-800">{{ notice }}</p>
    <p v-if="loading" role="status" class="py-10 text-center text-sm text-slate-500">Loading expense…</p>
    <div v-else-if="error && !expense" role="alert" class="rounded border border-red-200 bg-red-50 p-4 text-sm text-red-700"><p>{{ error }}</p><button class="mt-2 underline" @click="load">Retry</button></div>
    <template v-else-if="expense">
      <div class="rounded-lg border bg-white p-4 sm:p-5">
        <div class="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0"><p class="break-words text-sm text-slate-500">{{ expense.category_name }}</p><p class="mt-1 whitespace-nowrap text-2xl font-semibold tabular-nums">{{ expenseMoney(expense.amount) }}</p></div>
          <div class="flex flex-wrap gap-2 text-xs"><span class="rounded bg-slate-100 px-2 py-1">{{ EXPENDITURE_SOURCES[expense.source] }}</span><span :class="expense.is_void ? 'bg-amber-100 text-amber-900' : 'bg-green-50 text-green-800'" class="rounded px-2 py-1">{{ expense.is_void ? 'Voided' : 'Active' }}</span></div>
        </div>
        <dl class="expense-details grid gap-4 text-sm sm:grid-cols-2">
          <div><dt>Expense date</dt><dd>{{ expenseDate(expense.date) }}</dd></div>
          <div><dt>Supplier / Payee</dt><dd>{{ expense.supplier_payee || 'Not recorded' }}</dd></div>
          <div class="sm:col-span-2"><dt>Description</dt><dd class="whitespace-pre-wrap">{{ expense.description }}</dd></div>
          <div><dt>Recorded payment method</dt><dd>{{ methodLabel(expense.payment_method) }}</dd></div>
          <div><dt>External transaction / receipt reference</dt><dd>{{ expense.transaction_reference || 'Not recorded' }}</dd></div>
          <div class="sm:col-span-2"><dt>Additional notes</dt><dd class="whitespace-pre-wrap">{{ expense.notes || 'Not recorded' }}</dd></div>
          <div><dt>Recorded by</dt><dd>{{ expense.recorded_by_name || 'Unknown (historical record)' }}</dd></div>
          <div><dt>Recorded at</dt><dd>{{ expenseTime(expense.recorded_at) }}</dd></div>
          <div v-if="expense.updated_at"><dt>Last updated by</dt><dd>{{ expense.updated_by_name || 'Not available' }}</dd></div>
          <div v-if="expense.updated_at"><dt>Last updated at</dt><dd>{{ expenseTime(expense.updated_at) }}</dd></div>
          <div v-if="!expense.recorded_by_name && expense.approved_by_name" class="sm:col-span-2"><dt>Legacy attribution</dt><dd>{{ expense.approved_by_name }} <span class="text-xs text-slate-500">(original recorder unconfirmed)</span></dd></div>
        </dl>
        <p v-if="expense.source !== 'manual'" class="mt-4 rounded bg-slate-50 p-3 text-sm text-slate-600">This record is managed through the existing payroll functionality.</p>
        <div v-if="expense.is_void" class="mt-4 rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"><strong>Voided expenditure · excluded from active totals</strong><p class="mt-1 whitespace-pre-wrap">{{ expense.void_reason || 'Historical reason not available' }}</p><p class="mt-1 text-xs">{{ expense.voided_by_name || 'User not available' }} · {{ expenseTime(expense.voided_at) }}</p></div>
        <div v-if="!readOnly && (expense.can_edit || expense.can_void)" class="mt-4 flex flex-wrap gap-2 border-t pt-4">
          <button v-if="expense.can_edit" type="button" class="rounded bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50" :disabled="busy" @click="edit">Edit expense</button>
          <button v-if="expense.can_void" type="button" class="rounded border border-red-300 px-4 py-2 text-sm text-red-700" :disabled="busy" @click="voidOpen = true">Void expense</button>
        </div>
      </div>
      <p v-if="error" role="alert" class="whitespace-pre-line rounded bg-red-50 p-3 text-sm text-red-700">{{ error }}</p>
      <section class="rounded-lg border bg-white p-4 sm:p-5">
        <h2 class="font-semibold">Supporting documents</h2>
        <p v-if="!documents.length" class="mt-3 text-sm text-slate-500">No receipt or invoice attached.</p>
        <ul v-else class="mt-2 divide-y text-sm"><li v-for="document in documents" :key="document.id" class="flex flex-wrap items-center justify-between gap-3 py-3"><div class="min-w-0"><p class="break-all">{{ document.name }} <span v-if="document.id === expense.supporting_document?.id" class="text-xs text-slate-500">Current</span><span v-else class="text-xs text-slate-500">Previous version</span></p><p class="mt-1 text-xs text-slate-500">{{ expenseTime(document.uploaded_at) }} · {{ Math.ceil(document.size / 1024) }} KB</p></div><div class="flex gap-3"><button class="text-blue-700 underline disabled:opacity-50" :disabled="documentBusy" @click="openDocument(document)">View</button><button class="text-blue-700 underline disabled:opacity-50" :disabled="documentBusy" @click="downloadDocument(document)">Download</button></div></li></ul>
        <p v-if="documentBusy" role="status" class="mt-2 text-sm text-slate-500">Loading secure document…</p>
      </section>
      <section class="rounded-lg border bg-white p-4 sm:p-5">
        <h2 class="font-semibold">Record history</h2>
        <p v-if="!expense.recorded_at" class="mt-2 text-xs text-slate-500">Original recording details are unknown. History below starts with changes recorded since this feature became available.</p>
        <p v-if="!history.length" class="mt-3 text-sm text-slate-500">No recorded changes available.</p>
        <ol class="mt-3 space-y-4"><li v-for="event in history" :key="event.id" class="border-l-2 border-slate-200 pl-3 text-sm"><p class="font-medium">{{ actionLabel(event.action) }} <span class="font-normal text-slate-500">· {{ expenseTime(event.at) }}</span></p><p class="mt-1 text-xs text-slate-500">{{ event.actor_name || 'User not available' }}</p><p v-if="event.reason" class="mt-1 whitespace-pre-wrap">{{ event.reason }}</p><dl v-if="event.action !== 'CREATE'" class="mt-2 space-y-1 text-xs"><div v-for="change in expenseChanges(event)" :key="change.key" class="break-words"><dt class="inline font-medium">{{ change.label }}: </dt><dd class="inline">{{ historyValue(change.key, change.before) }} → {{ historyValue(change.key, change.after) }}</dd></div></dl></li></ol>
      </section>
    </template>
    <ExpenseForm v-if="editOpen" :expense="expense" :categories="categories" @close="editOpen = false" @saved="saved" @categories-changed="loadCategories" />
    <Dialog v-if="voidOpen" title="Void expense" :busy="busy" @close="voidOpen = false">
      <form class="space-y-4" @submit.prevent="submitVoid"><p class="text-sm text-slate-600">The record and its evidence will be retained. Its amount will be excluded from active expenditure totals.</p><label class="block text-sm font-medium">Reason for voiding *<textarea v-model="voidReason" required minlength="8" maxlength="5000" rows="3" class="mt-2 w-full rounded border p-2" :disabled="busy" /></label><p v-if="voidError" role="alert" class="text-sm text-red-700">{{ voidError }}</p><div class="flex flex-wrap justify-end gap-2"><button type="button" class="rounded border px-4 py-2 text-sm" :disabled="busy" @click="voidOpen = false">Cancel</button><button class="rounded bg-red-600 px-4 py-2 text-sm text-white disabled:opacity-50" :disabled="busy">{{ busy ? 'Voiding…' : 'Void expense' }}</button></div></form>
    </Dialog>
    <Dialog v-if="preview" :title="preview.name" wide @close="clearPreview">
      <img v-if="preview.type.startsWith('image/')" :src="preview.url" alt="Supporting expense receipt or invoice" class="mx-auto max-h-[65dvh] max-w-full object-contain" />
      <iframe v-else-if="preview.type === 'application/pdf'" :src="preview.url" title="Supporting expense document" sandbox class="h-[65dvh] w-full border-0" />
      <a :href="preview.url" :download="preview.name" class="mt-3 inline-block text-sm text-blue-700 underline">Download supporting document</a>
    </Dialog>
  </section>
</template>

<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Dialog from '../payproof/ProofDialog.vue'
import ExpenseForm from './ExpenseForm.vue'
import { getExpenditure, getExpenditureHistory, getExpenditureDocuments, getExpenditureDocument, listExpenditureCategories, voidExpenditure } from '../../api/expenditures'
import { expenseMoney, expenseDate, expenseTime, EXPENDITURE_SOURCES, expenseChanges, methodLabel, saveExpenseBlob } from '../../utils/expenditure'
import { getErrorMessage } from '../../utils/apiError'
import { academicIdentity } from '../../stores/academicContextStore'
const props = defineProps({ id: { type: [String, Number], required: true }, readOnly: Boolean, embedded: Boolean })
const emit = defineEmits(['close', 'changed'])
const route = useRoute(), router = useRouter()
const expense = ref(null), history = ref([]), documents = ref([]), categories = ref([])
const loading = ref(true), error = ref(''), notice = ref(''), busy = ref(false), editOpen = ref(false)
const voidOpen = ref(false), voidReason = ref(''), voidError = ref(''), documentBusy = ref(false), preview = ref(null)
let sequence = 0, documentSequence = 0
function clearPreview() { if (preview.value) URL.revokeObjectURL(preview.value.url); preview.value = null }
async function load() {
  const call = ++sequence, scope = academicIdentity(); clearPreview(); expense.value = null; history.value = []; documents.value = []; error.value = ''; loading.value = true
  try {
    const [record, events, files] = await Promise.all([getExpenditure(props.id), getExpenditureHistory(props.id), getExpenditureDocuments(props.id)])
    if (call === sequence && scope === academicIdentity()) { expense.value = record; history.value = events; documents.value = files }
  } catch (failure) { if (call === sequence && scope === academicIdentity()) error.value = getErrorMessage(failure, 'The expense could not be loaded. It may be unavailable in this school.') }
  finally { if (call === sequence && scope === academicIdentity()) loading.value = false }
}
async function loadCategories() { categories.value = await listExpenditureCategories() }
async function edit() { const scope = academicIdentity(), call = sequence; busy.value = true; error.value = ''; try { await loadCategories(); if (scope === academicIdentity() && call === sequence) editOpen.value = true } catch (failure) { if (scope === academicIdentity() && call === sequence) error.value = getErrorMessage(failure, 'Could not load categories.') } finally { busy.value = false } }
async function saved() { notice.value = 'Expense correction recorded.'; emit('changed'); await load() }
async function submitVoid() {
  if (busy.value) return
  if (voidReason.value.trim().length < 8) { voidError.value = 'Explain the void in at least 8 characters.'; return }
  busy.value = true; voidError.value = ''
  try { await voidExpenditure(props.id, voidReason.value.trim()); voidOpen.value = false; notice.value = 'Expense voided. The record and supporting documents are retained.'; emit('changed'); await load() }
  catch (failure) { voidError.value = getErrorMessage(failure, 'The expense could not be voided. Try again.') }
  finally { busy.value = false }
}
async function documentBlob(document) {
  const call = ++documentSequence, scope = academicIdentity(); documentBusy.value = true; error.value = ''
  try { const blob = await getExpenditureDocument(props.id, document.id); return call === documentSequence && scope === academicIdentity() ? blob : null }
  catch (failure) { if (call === documentSequence) error.value = getErrorMessage(failure, 'The document could not be loaded. Try again.'); return null }
  finally { if (call === documentSequence) documentBusy.value = false }
}
async function openDocument(document) { const blob = await documentBlob(document); if (blob) { clearPreview(); preview.value = { url: URL.createObjectURL(blob), type: blob.type.split(';')[0], name: document.name } } }
async function downloadDocument(document) { const blob = await documentBlob(document); if (blob) saveExpenseBlob(blob, document.name) }
function back() { if (props.embedded) emit('close'); else router.push({ name: 'FinanceExpenditures', query: route.query }) }
function actionLabel(action) { return ({ CREATE: 'Expense recorded', CORRECT: 'Expense corrected', VOID: 'Expense voided', DOCUMENT: 'Supporting document added', PAYROLL: 'Payroll record updated' })[action] || action }
function historyValue(key, value) { if (key === 'amount') return expenseMoney(value); if (key === 'current_document_id') return documents.value.find(document => String(document.id) === String(value))?.name || 'No document'; if (key === 'is_void') return value ? 'Yes' : 'No'; if (key === 'payment_method') return methodLabel(value); return value || 'Not recorded' }
watch(() => [props.id, academicIdentity()], () => { editOpen.value = false; voidOpen.value = false; documentBusy.value = false; categories.value = []; documentSequence++; load() }, { immediate: true })
onBeforeUnmount(() => { sequence++; documentSequence++; clearPreview() })
</script>

<style scoped>
.expense-details dt { color: #64748b; font-size: .75rem; margin-bottom: .3rem; }
.expense-details dd { overflow-wrap: anywhere; }
</style>
