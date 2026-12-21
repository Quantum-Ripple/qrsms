<template>
  <section v-if="authorized" class="communication-area min-w-0 space-y-5" aria-label="Communication">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold tracking-tight text-slate-900">Communication</h1>
      <RouterLink v-if="operationalRole(auth.user) === 'principal'" :to="{ name: names.compose }" :aria-current="route.meta.communicationTab === 'compose' ? 'page' : undefined" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">Compose</RouterLink>
    </header>
    <nav class="communication-tabs flex min-w-0 max-w-full gap-1 overflow-x-auto border-b border-slate-200" aria-label="Communication pages">
      <RouterLink v-for="tab in tabs" :key="tab.key" :to="{ name: tab.name }"
        :aria-current="route.meta.communicationTab === tab.key ? 'page' : undefined"
        class="shrink-0 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium sm:px-4 focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-blue-700"
        :class="route.meta.communicationTab === tab.key ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600 hover:text-blue-700'">{{ tab.label }}</RouterLink>
    </nav>
    <div class="communication-content min-w-0">
      <RouterView v-slot="{ Component }"><component :is="Component" :key="pageKey" /></RouterView>
    </div>
  </section>
  <p v-else role="status">This communication area is unavailable for this account.</p>
</template>

<script setup>
import { operationalRole } from '@/schoolContext/transport.js'
import { computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { resetPrivateChat } from '@/api/privateChat'
import { syncNotificationIdentity } from '@/api/notificationInbox'
import { communicationIdentity, communicationNames, communicationTabs } from './navigation.js'

const auth = useAuthStore()
const route = useRoute()
const authorized = computed(() => operationalRole(auth.user) === route.meta.communicationRole)
const names = computed(() => communicationNames[operationalRole(auth.user)] || {})
const tabs = computed(() => communicationTabs(operationalRole(auth.user)))
const identity = computed(() => communicationIdentity(auth.user))
const pageKey = computed(() => `${identity.value}:${route.name}:${route.params.id || ''}`)
watch(identity, () => { resetPrivateChat(auth.user); syncNotificationIdentity(auth.user) }, { immediate: true, flush: 'sync' })
</script>

<style scoped>
.communication-tabs { scrollbar-width: thin; scroll-padding-inline: 12px; }
.communication-content :deep(button:focus-visible),
.communication-content :deep(a:focus-visible),
.communication-content :deep(input:focus-visible),
.communication-content :deep(select:focus-visible),
.communication-content :deep(textarea:focus-visible) { outline: 2px solid #2563eb; outline-offset: 2px; }
.communication-content :deep([tabindex]:focus-visible) { outline: 2px solid #2563eb; outline-offset: 2px; }
.communication-content :deep(button:not(:disabled)) { cursor: pointer; }
.communication-content :deep(button:disabled) { cursor: not-allowed; }
.communication-content :deep(input:not([type="checkbox"]):not([type="radio"])),
.communication-content :deep(select),
.communication-content :deep(textarea) { box-sizing: border-box; max-width: 100%; border-color: #cbd5e1; border-radius: 8px; padding: 8px 12px; font-size: .875rem; }
.communication-content :deep(input:disabled),
.communication-content :deep(select:disabled),
.communication-content :deep(textarea:disabled) { background: #f8fafc; color: #64748b; }
.communication-content :deep(th) { font-weight: 600; }
</style>
