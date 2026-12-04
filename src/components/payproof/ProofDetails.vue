<template>
  <section class="space-y-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div><h3 class="text-lg font-bold">{{ proof.student_name }}</h3><p class="text-sm text-slate-500">Admission number: {{ proof.admission_number || '—' }}</p></div>
      <ProofStatus :status="proof.status" />
    </div>
    <div v-if="proof.status === 'REJECTED'" class="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
      <h4 class="font-semibold">Submission rejected</h4>
      <p class="mt-1 whitespace-pre-wrap break-words">{{ proof.rejection_reason }}</p>
      <p class="mt-2 text-sm">You can make a new submission with the corrected information or clearer evidence.</p>
    </div>
    <p v-if="proof.status === 'PENDING'" class="rounded-xl bg-orange-50 p-3 text-sm text-orange-900">Awaiting school verification. This submission has not changed the student's fee balance.</p>
    <div>
      <h4 class="mb-3 font-semibold">Original submission</h4>
      <dl class="grid gap-3 sm:grid-cols-2">
        <div v-for="field in PAYMENT_FIELDS" :key="field.key" class="min-w-0">
          <dt class="text-xs text-slate-500">{{ field.label }}</dt>
          <dd class="mt-1 break-words text-sm font-medium">{{ display(field.key, proof[field.key]) }}</dd>
        </div>
      </dl>
    </div>
    <div v-if="proof.confirmed_payment" class="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
      <h4 class="font-semibold">Confirmed payment</h4>
      <p v-if="Object.keys(corrections).length" class="mt-1 text-sm text-slate-600">The school corrected the highlighted details. Your original submission is shown above.</p>
      <dl class="mt-3 grid gap-3 sm:grid-cols-2">
        <div v-for="field in PAYMENT_FIELDS" :key="field.key" class="min-w-0">
          <dt class="text-xs text-slate-500">{{ field.label }} <span v-if="field.key in corrections" class="font-semibold text-orange-800">· Corrected</span></dt>
          <dd class="mt-1 break-words text-sm font-semibold">{{ display(field.key, proof.confirmed_payment[field.key]) }}</dd>
        </div>
      </dl>
      <p class="mt-3 text-xs text-slate-600">Payment #{{ proof.confirmed_payment.id }} · {{ proof.confirmed_payment.status }}</p>
      <p v-if="proof.confirmed_payment.status === 'reversed'" class="mt-2 text-sm font-semibold text-red-800">This payment has since been reversed. Check the current fee statement for the balance.</p>
    </div>
    <div v-if="proof.notes"><h4 class="text-sm font-semibold">Parent notes</h4><p class="mt-1 whitespace-pre-wrap break-words text-sm text-slate-600">{{ proof.notes }}</p></div>
    <p class="text-xs text-slate-500">Submitted {{ proofDateTime(proof.created_at) }}<template v-if="proof.reviewed_at"><br />Reviewed {{ proofDateTime(proof.reviewed_at) }}</template></p>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import ProofStatus from './ProofStatus.vue'
import { PAYMENT_FIELDS, paymentCorrections, paymentMethodLabel, proofDateTime, proofMoney } from '../../utils/paymentProof'
const props = defineProps({ proof: { type: Object, required: true } })
const corrections = computed(() => props.proof.confirmed_payment ? paymentCorrections(props.proof, props.proof.confirmed_payment) : {})
const display = (key, value) => key === 'amount' ? `KES ${proofMoney(value)}` : key === 'payment_method' ? paymentMethodLabel(value) : value || '—'
</script>
