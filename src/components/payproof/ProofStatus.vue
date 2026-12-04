<template>
  <span class="inline-flex rounded-full px-2.5 py-1 text-xs font-semibold" :class="colours[status] || 'bg-slate-100 text-slate-700'">
    {{ PROOF_STATUSES.find((item) => item.value === status)?.label || status }}
  </span>
</template>

<script setup>
import { PROOF_STATUSES } from '../../utils/paymentProof'
defineProps({ status: { type: String, required: true } })
const colours = { PENDING: 'bg-orange-50 text-orange-800', VERIFIED: 'bg-emerald-50 text-emerald-800', REJECTED: 'bg-red-50 text-red-800' }
</script>
