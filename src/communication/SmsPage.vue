<template>
  <div class="min-w-0 space-y-6">
    <SmsCampaigns />
    <p class="text-sm text-slate-600">Manage payment receipt recipients and automatic SMS in <RouterLink :to="{ name: 'PrincipalPaymentCommunications' }" class="font-medium text-blue-700 underline">Settings</RouterLink>.</p>
    <PaymentCommunications section="history" />
    <BusinessMessageHistory />
  </div>
</template>

<script setup>
import SmsCampaigns from '../portals/principals/components/events/Smscampaigns.vue'
import PaymentCommunications from '../portals/principals/views/PaymentCommunications.vue'
import BusinessMessageHistory from './BusinessMessageHistory.vue'
</script>
