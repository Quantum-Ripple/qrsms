<template>
  <div class="mt-5 border-t border-slate-200 pt-4">
    <h3 class="text-xs font-semibold uppercase tracking-wide text-slate-500">Academics &amp; attendance</h3>
    <p class="mt-2 text-xs leading-5 text-slate-500">Active guardians of affected students receive inbox notices. These switches enable SMS, including eligible contacts without an app account.</p>
    <label v-for="item in options" :key="item.key" class="mt-4 flex items-start justify-between gap-4">
      <span><span class="block text-sm font-medium text-slate-800">{{ item.label }}</span><span class="mt-1 block text-xs text-slate-500">{{ item.note }}</span></span>
      <span class="relative mt-0.5 inline-flex shrink-0 items-center">
        <input v-model="draft[item.key]" :id="item.key" type="checkbox" role="switch" :aria-label="item.label + ' SMS'" :disabled="loading || saving" class="peer sr-only" />
        <span class="h-5 w-9 rounded-full bg-slate-300 after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-blue-600 peer-checked:after:translate-x-4 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600 peer-disabled:opacity-50" aria-hidden="true"></span>
      </span>
    </label>
    <p class="mt-3 text-xs leading-5 text-slate-500">Disabling SMS suppresses eligible unsubmitted alerts. Re-enabling does not send old events. Submitted SMS cannot be recalled.</p>
    <p v-if="error" role="alert" class="mt-3 text-sm text-red-700">{{ error }}</p>
    <p v-if="notice" role="status" class="mt-3 text-sm text-green-800">{{ notice }}</p>
    <button type="button" :disabled="loading || saving" class="mt-4 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50" @click="save">{{ saving ? 'Saving…' : 'Save academic & attendance settings' }}</button>
  </div>
</template>
<script setup>
import { onMounted, reactive, ref } from 'vue'
import api from '@/api/axios'
import { useCommunicationScope } from './useScope.js'
const current = useCommunicationScope('principal')
const options = [
  { key: 'results_sms_enabled', label: 'Results published', note: 'Only when the release requests parent notification, within its selected audience and access rules.' },
  { key: 'absence_sms_enabled', label: 'Student absence', note: 'Only after the attendance owner explicitly confirms completed attendance.' },
]
const draft = reactive({ results_sms_enabled: false, absence_sms_enabled: false })
const loading = ref(true), saving = ref(false), error = ref(''), notice = ref('')
async function load() {
  try { const { data } = await api.get('business-communications/'); if (current()) Object.assign(draft, data.settings) }
  catch { if (current()) error.value = 'Academic and attendance settings could not be loaded.' }
  finally { if (current()) loading.value = false }
}
async function save() {
  if (!current() || loading.value || saving.value) return
  saving.value = true; error.value = notice.value = ''
  try {
    const { data } = await api.patch('business-communications/', { ...draft })
    if (current()) { Object.assign(draft, data.settings); notice.value = 'Academic and attendance SMS settings saved.' }
  } catch (err) { if (current()) error.value = err?.response?.data?.detail || 'Settings could not be saved.' }
  finally { if (current()) saving.value = false }
}
onMounted(load)
</script>
