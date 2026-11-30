<template>
  <div>
    <div class="hidden overflow-x-auto sm:block">
      <table class="w-full min-w-[1000px] text-left text-sm">
        <thead class="bg-slate-50 text-xs uppercase text-slate-500"><tr>
          <th scope="col" class="p-3">Student</th><th scope="col" class="p-3">Amount (KES)</th><th scope="col" class="p-3">Method</th><th scope="col" class="p-3">Reference</th><th scope="col" class="p-3">Payment date</th><th scope="col" class="p-3">Submitted</th><th scope="col" class="p-3">Status</th><th scope="col" class="p-3">Action</th>
        </tr></thead>
        <tbody class="divide-y divide-slate-100"><tr v-for="proof in proofs" :key="proof.id" class="hover:bg-slate-50/50">
          <td class="p-3"><p class="font-medium">{{ proof.student_name }}</p><p v-if="finance" class="text-xs text-slate-500">{{ proof.admission_number }}</p></td>
          <td class="whitespace-nowrap p-3 font-semibold">{{ proofMoney(proof.amount) }}</td><td class="p-3">{{ paymentMethodLabel(proof.payment_method) }}</td>
          <td class="max-w-48 break-words p-3">{{ proof.transaction_reference }}</td><td class="whitespace-nowrap p-3">{{ proof.payment_date }}</td><td class="p-3">{{ proofDateTime(proof.created_at) }}</td>
          <td class="p-3"><ProofStatus :status="proof.status" /></td><td class="p-3"><router-link :to="target(proof)" class="font-semibold text-blue-700 hover:underline" :aria-label="`${action(proof)} for ${proof.student_name}, ${proof.transaction_reference}`">{{ action(proof) }}</router-link></td>
        </tr></tbody>
      </table>
    </div>
    <div class="divide-y divide-slate-100 sm:hidden">
      <article v-for="proof in proofs" :key="proof.id" class="space-y-3 p-4">
        <div class="flex items-start justify-between gap-3"><div><h3 class="font-semibold">{{ proof.student_name }}</h3><p v-if="finance" class="text-xs text-slate-500">{{ proof.admission_number }}</p></div><ProofStatus :status="proof.status" /></div>
        <p class="font-bold">KES {{ proofMoney(proof.amount) }} <span class="text-sm font-normal text-slate-500">· {{ paymentMethodLabel(proof.payment_method) }}</span></p>
        <dl class="space-y-1 text-sm"><div><dt class="inline text-slate-500">Reference: </dt><dd class="inline break-all">{{ proof.transaction_reference }}</dd></div><div><dt class="inline text-slate-500">Paid: </dt><dd class="inline">{{ proof.payment_date }}</dd></div><div><dt class="inline text-slate-500">Submitted: </dt><dd class="inline">{{ proofDateTime(proof.created_at) }}</dd></div></dl>
        <router-link :to="target(proof)" class="inline-block rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-700">{{ action(proof) }}</router-link>
      </article>
    </div>
  </div>
</template>

<script setup>
import ProofStatus from './ProofStatus.vue'
import { paymentMethodLabel, proofDateTime, proofMoney } from '../../utils/paymentProof'
const props = defineProps({ proofs: { type: Array, required: true }, finance: Boolean })
const action = (proof) => props.finance && proof.status === 'PENDING' ? 'Review' : 'View details'
const target = (proof) => ({ name: props.finance ? 'FinancePaymentProofDetail' : 'ParentPaymentProofDetail', params: { id: proof.id } })
</script>
