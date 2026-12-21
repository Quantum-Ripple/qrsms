<template>
  <div v-if="authorized" :key="identity" class="min-w-0 space-y-5">
    <div class="grid min-w-0 items-start gap-5 lg:grid-cols-3">
      <PaymentCommunications section="settings" class="lg:col-span-2" />
      <DeliverySettings />
    </div>
    <MessageTemplateEditor />
  </div>
  <p v-else class="text-sm text-slate-500">Communication settings are available to school principals.</p>
</template>

<script setup>
import { operationalRole } from '@/schoolContext/transport.js'
import { computed } from 'vue'
import { useAuthStore } from '@/stores/authStore'
import { communicationIdentity } from './navigation.js'
import PaymentCommunications from '../portals/principals/views/PaymentCommunications.vue'
import DeliverySettings from './DeliverySettings.vue'
import MessageTemplateEditor from './MessageTemplateEditor.vue'

const auth = useAuthStore()
const identity = computed(() => communicationIdentity(auth.user))
const authorized = computed(() => operationalRole(auth.user) === 'principal')
</script>
