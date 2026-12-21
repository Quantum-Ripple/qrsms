<template>
  <div class="portal-page configurations-page space-y-4 min-w-0">
    
    <div role="tablist" aria-label="Configuration sections" class="portal-tabs configuration-tabs">
      <button v-for="(tab, index) in tabs" :id="`configuration-tab-${index}`" :key="tab" role="tab" :aria-selected="active === index" :aria-controls="`configuration-panel-${index}`" :tabindex="active === index ? 0 : -1"
        class="configuration-tab text-sm font-medium" :class="active === index ? 'configuration-tab-active' : 'text-gray-500 hover:text-gray-800'" @click="select(index)" @keydown="tabKey($event, index)">{{ tab }}</button>
    </div>
    <div v-show="active === 0" id="configuration-panel-0" role="tabpanel" aria-labelledby="configuration-tab-0"><AcademicYearsTermsPanel /></div>
    <div v-if="gradesVisited" v-show="active === 1" id="configuration-panel-1" role="tabpanel" aria-labelledby="configuration-tab-1"><GradesStreamsPanel /></div>
  </div>
</template>
<script setup>
import { nextTick, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/authStore'
import { academicIdentity } from '@/stores/academicContextStore'
import AcademicYearsTermsPanel from '../components/configuration/AcademicYearsTermsPanel.vue'
import GradesStreamsPanel from '../components/configuration/GradesStreamsPanel.vue'
const tabs = ['Academic Years & Terms', 'Grades & Streams'], active = ref(0), gradesVisited = ref(false)
const auth = useAuthStore()
watch(() => academicIdentity(auth.user), () => { active.value = 0; gradesVisited.value = false })
function select(index) { active.value = index; if (index === 1) gradesVisited.value = true }
async function tabKey(event, index) {
  if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  select(event.key === 'Home' ? 0 : event.key === 'End' ? 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + 2) % 2)
  await nextTick(); document.getElementById(`configuration-tab-${active.value}`)?.focus()
}
</script>
<style scoped>
.configurations-page { --configuration-blue: #0755b5; --configuration-orange: #f97316; }
.configuration-tabs { display: flex; gap: 0.5rem; border-bottom: 1px solid #e2e8f0; }
.configuration-tab { padding: 0.75rem; border-bottom: 2px solid transparent; font-size: 0.8125rem; }
.configuration-tab-active { color: var(--configuration-blue); border-bottom-color: var(--configuration-orange); }
.configurations-page :deep(.bg-blue-600) { background-color: var(--configuration-blue); }
.configurations-page :deep(.bg-blue-600:not(:disabled):hover) { background-color: #064494; }
.configurations-page :deep(:is(button, a, summary):focus-visible) { outline: 2px solid var(--configuration-blue); outline-offset: 3px; }
@container workspace (max-width: 35rem) {
  .configuration-tab { flex: 1; padding: 0.75rem 0.4rem; font-size: 0.75rem; }
}
</style>
