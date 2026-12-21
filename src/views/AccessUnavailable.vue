<template>
  <main class="mx-auto max-w-xl p-6 text-slate-800">
    <h1 class="text-xl font-semibold">School access is unavailable</h1>
    <p class="my-4">{{ context.error || 'No active management workspace is available. Contact Quantum Ripple platform administration to review your assignments.' }}</p>
    <button class="mr-4 rounded-lg bg-blue-600 px-4 py-2 text-white" @click="retry">Check access again</button>
    <button class="underline" @click="auth.logout()">Sign out</button>
  </main>
</template>
<script setup>
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { useSchoolContextStore } from '@/stores/schoolContextStore'
const context = useSchoolContextStore(), auth = useAuthStore(), router = useRouter()
async function retry() {
  await context.init({ force: true }).catch(() => {})
  if (context.canOversee) router.push('/director')
  else if (context.selected) router.push('/principal')
}
</script>
