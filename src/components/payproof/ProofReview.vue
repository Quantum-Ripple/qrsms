<template>
  <ProofDialog :title="finance ? 'Payment verification' : 'Proof of payment details'" wide :busy="saving" @close="$emit('close')">
    <p v-if="loading && !proof" role="status" class="py-12 text-center text-slate-500">Loading submission…</p>
    <div v-if="loadError" role="alert" class="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-800"><p>{{ loadError }}</p><button type="button" class="mt-2 font-semibold underline" :disabled="loading || saving" @click="load">Retry details</button></div>
    <p v-if="notice" role="status" class="mb-4 rounded-xl bg-blue-50 p-4 text-sm text-blue-900">{{ notice }}</p>
    <template v-if="proof">
      <div class="grid min-w-0 gap-6 lg:grid-cols-2">
        <div class="min-w-0 space-y-6">
          <ProofDetails :proof="proof" />
          <section v-if="canAct" class="border-t border-slate-200 pt-5">
            <h3 class="font-semibold">Review submission</h3>
            <div class="mt-3 flex flex-wrap gap-2">
              <button type="button" :disabled="saving" class="rounded-xl border px-3 py-2 text-sm font-semibold disabled:opacity-50" :class="action === 'verify' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-300'" @click="action = 'verify'; actionError = ''">Verify payment</button>
              <button type="button" :disabled="saving" class="rounded-xl border px-3 py-2 text-sm font-semibold disabled:opacity-50" :class="action === 'link' ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-300'" @click="openLink">Link existing payment</button>
              <button type="button" :disabled="saving" class="rounded-xl border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 disabled:opacity-50" @click="openReject">Reject submission</button>
            </div>
            <p v-if="actionError" role="alert" class="mt-3 whitespace-pre-line rounded-xl bg-red-50 p-3 text-sm text-red-800">{{ actionError }}</p>
            <form v-if="action === 'verify'" class="mt-5 space-y-4" @submit.prevent="prepareVerify">
              <p class="text-sm text-slate-600">Confirm the submitted details or correct them before recording the payment. The student and school remain as submitted.</p>
              <fieldset :disabled="saving" class="space-y-4 disabled:opacity-60">
                <ProofPaymentFields :model="form" prefix="proof-confirmed" />
                <button type="submit" class="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">Continue to confirmation</button>
              </fieldset>
            </form>
            <section v-if="action === 'link'" class="mt-5 space-y-3">
              <p class="text-sm text-slate-600">Select a posted payment recorded for {{ proof.student_name }}. Linking uses that payment's confirmed details and does not record another payment.</p>
              <label for="proof-payment-search" class="block text-sm font-medium">Search this student's payments</label>
              <input id="proof-payment-search" v-model="paymentSearch" type="search" placeholder="Reference, amount, method or date" class="w-full rounded-xl border border-slate-300 px-3 py-2.5" :disabled="saving || paymentsLoading" />
              <p v-if="paymentsLoading" role="status" class="text-sm text-slate-500">Loading posted payments…</p>
              <div v-else-if="paymentsError" role="alert" class="rounded-xl bg-red-50 p-3 text-sm text-red-800"><p>{{ paymentsError }}</p><button type="button" class="mt-2 underline" @click="loadPayments">Retry payments</button></div>
              <template v-else>
                <p v-if="!filteredPayments.length" class="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No matching posted payments for this student.</p>
                <fieldset :disabled="saving" class="max-h-72 space-y-2 overflow-y-auto">
                  <legend class="sr-only">Choose an existing posted payment</legend>
                  <label v-for="payment in filteredPayments" :key="payment.id" class="flex cursor-pointer items-start gap-3 rounded-xl border p-3" :class="selectedPayment?.id === payment.id ? 'border-blue-500 bg-blue-50' : 'border-slate-200'">
                    <input v-model="selectedPaymentId" type="radio" name="proof-existing-payment" :value="payment.id" :disabled="!payment.transaction_reference.trim()" class="mt-1" />
                    <span class="min-w-0 text-sm"><strong>KES {{ proofMoney(payment.amount) }}</strong> · {{ paymentMethodLabel(payment.payment_method) }}<br /><span class="break-words">{{ payment.transaction_reference || 'No transaction reference — cannot link to this proof' }}</span><br /><span class="text-xs text-slate-500">{{ payment.payment_date }}</span></span>
                  </label>
                </fieldset>
                <div v-if="selectedPayment" class="rounded-xl bg-blue-50 p-3 text-sm text-blue-900"><strong>Selected payment</strong><p>KES {{ proofMoney(selectedPayment.amount) }} · {{ paymentMethodLabel(selectedPayment.payment_method) }} · {{ selectedPayment.payment_date }}</p><p class="break-words">{{ selectedPayment.transaction_reference }}</p></div>
                <button type="button" :disabled="!selectedPayment || saving" class="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50" @click="prepareLink">Confirm link</button>
              </template>
            </section>
          </section>
          <div v-else-if="!finance && proof.status === 'REJECTED'"><button type="button" class="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white" @click="$emit('resubmit', proof.student)">Make a new submission</button></div>
          <div class="flex flex-wrap gap-3 text-sm">
            <button type="button" :disabled="loading || saving" class="font-semibold text-blue-700 disabled:opacity-50" @click="load">{{ loading ? 'Refreshing…' : 'Refresh details' }}</button>
            <router-link v-if="finance && proof.confirmed_payment" :to="{ name: 'PaymentDetails', params: { id: proof.confirmed_payment.id } }" class="font-semibold text-blue-700">View recorded payment</router-link>
          </div>
        </div>
        <ProofAttachment :id="proof.id" />
      </div>
    </template>

    <ProofDialog v-if="confirmation" :title="confirmation === 'reject' ? 'Reject submission' : confirmation === 'link' ? 'Link existing payment?' : 'Record verified payment?'" :busy="saving" @close="confirmation = null">
      <form class="space-y-4" @submit.prevent="review">
        <template v-if="confirmation === 'reject'">
          <p class="text-sm text-slate-600">Explain what needs to be corrected. This reason will be shown to the parent.</p>
          <label for="proof-rejection-reason" class="block text-sm font-medium">Rejection reason</label>
          <textarea id="proof-rejection-reason" v-model="rejectionReason" required maxlength="5000" rows="4" autofocus :disabled="saving" class="w-full rounded-xl border border-slate-300 px-3 py-2.5" />
        </template>
        <template v-else>
          <p class="text-sm text-slate-600">{{ confirmation === 'link' ? 'This will link the selected posted payment without creating another payment.' : 'This will record a payment and apply the school’s allocation rules.' }}</p>
          <p class="font-semibold">{{ proof.student_name }} · {{ proof.admission_number }}</p>
          <dl class="space-y-2 text-sm"><div v-for="field in PAYMENT_FIELDS" :key="field.key"><dt class="text-slate-500">{{ field.label }}</dt><dd class="break-words font-semibold">{{ field.key === 'amount' ? proofMoney(confirmedDetails[field.key]) : field.key === 'payment_method' ? paymentMethodLabel(confirmedDetails[field.key]) : confirmedDetails[field.key] }}</dd></div></dl>
        </template>
        <p v-if="actionError" role="alert" class="whitespace-pre-line rounded-xl bg-red-50 p-3 text-sm text-red-800">{{ actionError }}</p>
        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" :disabled="saving" class="rounded-xl border px-4 py-2.5 text-sm disabled:opacity-50" @click="confirmation = null">Cancel</button>
          <LoadingButton type="submit" :loading="saving" loading-text="Processing…" class="rounded-xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50" :class="confirmation === 'reject' ? 'bg-red-600' : 'bg-blue-600'">{{ confirmation === 'reject' ? 'Reject submission' : confirmation === 'link' ? 'Link payment' : 'Verify and record payment' }}</LoadingButton>
        </div>
      </form>
    </ProofDialog>
  </ProofDialog>
</template>

<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useToast } from 'vue-toastification'
import { useAuthStore } from '../../stores/authStore'
import { getPaymentProof, linkPaymentProof, rejectPaymentProof, verifyPaymentProof } from '../../api/payproof'
import { getStudentPayments } from '../../portals/finance/api/payment'
import { getErrorMessage } from '../../utils/apiError'
import { canReviewPaymentProofs, linkableStudentPayments, PAYMENT_FIELDS, paymentCorrections, paymentDetails, paymentMethodLabel, proofMoney, validatePaymentDetails } from '../../utils/paymentProof'
import LoadingButton from '../LoadingButton.vue'
import ProofAttachment from './ProofAttachment.vue'
import ProofDetails from './ProofDetails.vue'
import ProofDialog from './ProofDialog.vue'
import ProofPaymentFields from './ProofPaymentFields.vue'

const props = defineProps({ id: { type: [Number, String], required: true }, finance: Boolean })
const emit = defineEmits(['close', 'reviewed', 'resubmit'])
const auth = useAuthStore()
const toast = useToast()
const proof = ref(null)
const loading = ref(false)
const saving = ref(false)
const loadError = ref('')
const actionError = ref('')
const notice = ref('')
const reviewedElsewhere = ref(false)
const action = ref('verify')
const form = reactive(paymentDetails({}))
const confirmation = ref(null)
const confirmedDetails = ref({})
const confirmedPaymentId = ref(null)
const rejectionReason = ref('')
const payments = ref([])
const paymentsLoading = ref(false)
const paymentsError = ref('')
const paymentSearch = ref('')
const selectedPaymentId = ref(null)
let detailSequence = 0
let paymentSequence = 0
let disposed = false
const canAct = computed(() => props.finance && canReviewPaymentProofs(auth.user) && proof.value?.status === 'PENDING' && !reviewedElsewhere.value && !loading.value && !loadError.value)
const selectedPayment = computed(() => payments.value.find((payment) => payment.id === selectedPaymentId.value))
const filteredPayments = computed(() => {
  const search = paymentSearch.value.trim().toLowerCase()
  return payments.value.filter((payment) => [payment.transaction_reference, payment.amount, payment.payment_date, paymentMethodLabel(payment.payment_method)].join(' ').toLowerCase().includes(search))
})

async function load() {
  if (saving.value) return
  const request = ++detailSequence
  loading.value = true
  loadError.value = ''
  try {
    const result = await getPaymentProof(props.id)
    if (request !== detailSequence) return
    proof.value = result
    Object.assign(form, paymentDetails(result))
  } catch (err) {
    if (request === detailSequence) loadError.value = getErrorMessage(err, 'Could not load this submission.')
  } finally { if (request === detailSequence) loading.value = false }
}
async function loadPayments() {
  const request = ++paymentSequence
  paymentsLoading.value = true
  paymentsError.value = ''
  payments.value = []
  selectedPaymentId.value = null
  try {
    const data = await getStudentPayments(proof.value.student)
    if (request === paymentSequence) payments.value = linkableStudentPayments(data, proof.value.student)
  } catch (err) {
    if (request === paymentSequence) paymentsError.value = getErrorMessage(err, 'Could not load existing payments.')
  } finally { if (request === paymentSequence) paymentsLoading.value = false }
}
function openLink() {
  if (!canAct.value || saving.value) return
  action.value = 'link'
  actionError.value = ''
  paymentSearch.value = ''
  loadPayments()
}
function openReject() {
  if (!canAct.value || saving.value) return
  actionError.value = ''
  rejectionReason.value = ''
  confirmation.value = 'reject'
}
function prepareVerify() {
  if (!canAct.value || saving.value) return
  actionError.value = validatePaymentDetails(form)
  if (actionError.value) return
  confirmedDetails.value = paymentDetails(form)
  confirmedPaymentId.value = null
  confirmation.value = 'verify'
}
function prepareLink() {
  if (!canAct.value || saving.value || !selectedPayment.value) return
  actionError.value = validatePaymentDetails(selectedPayment.value)
  if (actionError.value) return
  confirmedDetails.value = paymentDetails(selectedPayment.value)
  confirmedPaymentId.value = selectedPayment.value.id
  confirmation.value = 'link'
}
async function review() {
  if (saving.value || !canAct.value || !confirmation.value) return
  actionError.value = ''
  const reviewAction = confirmation.value
  if (reviewAction === 'reject' && !rejectionReason.value.trim()) {
    actionError.value = 'Enter a rejection reason.'
    return
  }
  if (reviewAction === 'reject' && rejectionReason.value.trim().length > 5000) {
    actionError.value = 'Rejection reason must be 5,000 characters or fewer.'
    return
  }
  saving.value = true
  let refresh = false
  const reviewedId = props.id
  try {
    const changes = paymentCorrections(proof.value, confirmedDetails.value)
    const result = reviewAction === 'reject' ? await rejectPaymentProof(reviewedId, rejectionReason.value.trim())
      : reviewAction === 'link' ? await linkPaymentProof(reviewedId, confirmedPaymentId.value, changes)
        : await verifyPaymentProof(reviewedId, changes)
    if (disposed || props.id !== reviewedId) return
    proof.value = result
    confirmation.value = null
    refresh = true
    toast.success(reviewAction === 'reject' ? 'Submission rejected.' : reviewAction === 'link' ? 'Existing payment linked.' : 'Payment verified and recorded.')
  } catch (err) {
    if (disposed || props.id !== reviewedId) return
    if (err.response?.status === 409) {
      reviewedElsewhere.value = true
      confirmation.value = null
      notice.value = 'This submission has already been reviewed by another user. Review actions are disabled. Check the latest details below, or retry if they could not be loaded.'
      refresh = true
      toast.info('This submission has already been reviewed.')
    } else {
      actionError.value = getErrorMessage(err, 'Could not complete the review. Please try again.')
    }
  } finally { saving.value = false }
  if (refresh) {
    emit('reviewed')
    await load()
  }
}
watch(() => props.id, () => {
  detailSequence++; paymentSequence++
  proof.value = null
  confirmation.value = null
  reviewedElsewhere.value = false
  notice.value = ''; actionError.value = ''; action.value = 'verify'
  payments.value = []; selectedPaymentId.value = null
  load()
}, { immediate: true })
onBeforeUnmount(() => { disposed = true; detailSequence++; paymentSequence++ })
</script>
