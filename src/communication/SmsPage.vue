<template>
  <div class="min-w-0 space-y-6">
    <div class="flex justify-end">
      <RouterLink :to="{ name: 'PrincipalPaymentCommunications' }" class="text-sm font-medium text-blue-700 hover:underline">SMS settings →</RouterLink>
    </div>
    <SmsCampaigns />
    <details class="group rounded-lg border border-slate-200 bg-white">
      <summary class="cursor-pointer px-4 py-4 text-sm font-semibold text-slate-800 sm:px-5">Payment receipts</summary>
      <div class="border-t border-slate-100 p-4 sm:p-5"><PaymentCommunications section="history" /></div>
    </details>
    <details class="group rounded-lg border border-slate-200 bg-white">
      <summary class="cursor-pointer px-4 py-4 text-sm font-semibold text-slate-800 sm:px-5">Results &amp; absence alerts</summary>
      <div class="border-t border-slate-100 p-4 sm:p-5"><BusinessMessageHistory /></div>
    </details>
  </div>
</template>

<script setup>
import SmsCampaigns from '../portals/principals/components/events/Smscampaigns.vue'
import PaymentCommunications from '../portals/principals/views/PaymentCommunications.vue'
import BusinessMessageHistory from './BusinessMessageHistory.vue'
</script>
