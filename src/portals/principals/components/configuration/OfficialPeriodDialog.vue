<template>
  <AcademicDialog :open="open" title="Change official academic period" :busy="saving" @close="$emit('close')">
    <form class="space-y-4" @submit.prevent="submit">
      <p class="text-sm text-gray-600">Existing official period: <strong>{{ existingLabel }}</strong></p>
      <div><label for="official-year" class="block text-sm font-medium mb-1">Academic year</label><select id="official-year" v-model="form.year" :disabled="saving" class="border rounded px-3 py-2 w-full" @change="form.term = ''; form.confirmed = false"><option value="">No official academic year</option><option v-for="year in ctx.availableYears" :key="year.id" :value="year.id">{{ year.year }}</option></select></div>
      <div><label for="official-term" class="block text-sm font-medium mb-1">Official term</label><select id="official-term" v-model="form.term" :disabled="saving || !form.year" class="border rounded px-3 py-2 w-full disabled:bg-gray-50" @change="form.confirmed = false"><option value="">No current term</option><option v-for="term in terms" :key="term.id" :value="term.id">{{ term.name }}</option></select></div>
      <p class="text-sm bg-blue-50 rounded p-3">New official period: <strong>{{ proposedLabel }}</strong></p>
      <p class="text-xs text-gray-600">This does not promote students, change existing placements, generate invoices or rewrite academic or financial records.</p>
      <label class="flex items-start gap-2 text-sm"><input v-model="form.confirmed" type="checkbox" :disabled="saving" class="mt-1" /><span>I confirm this official academic period.</span></label>
      <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>
      <div class="flex flex-wrap justify-end gap-2"><button type="button" :disabled="saving" class="border rounded px-3 py-2 text-sm" @click="$emit('close')">Cancel</button><button :disabled="saving || !form.confirmed || !version" class="bg-blue-600 text-white rounded px-3 py-2 text-sm disabled:opacity-50">{{ saving ? 'Updating…' : 'Confirm official period' }}</button></div>
    </form>
  </AcademicDialog>
</template>
<script setup>
import { computed, reactive, ref, watch } from 'vue'
import AcademicDialog from '@/components/AcademicDialog.vue'
import { useAcademicContextStore } from '@/stores/academicContextStore'
import { changeOfficialPeriod, configurationError } from '../../api/academicConfiguration'
const props = defineProps({ open: Boolean, scope: String }), emit = defineEmits(['close', 'saved'])
const ctx = useAcademicContextStore(), form = reactive({ year: '', term: '', confirmed: false })
const version = ref(''), existingLabel = ref(''), error = ref(''), saving = ref(false)
let generation = 0
const terms = computed(() => ctx.availableYears.find(y => y.id === Number(form.year))?.terms || [])
const proposedLabel = computed(() => {
  const year = ctx.availableYears.find(y => y.id === Number(form.year))
  return year ? `${year.year} · ${terms.value.find(t => t.id === Number(form.term))?.name || 'No current term'}` : 'No official academic period'
})
watch(() => [props.open, props.scope], () => {
  generation++; saving.value = false; error.value = ''; existingLabel.value = ctx.officialLabel
  version.value = ctx.officialPeriod?.version || ''
  Object.assign(form, { year: ctx.currentYearId || '', term: ctx.currentTermId || '', confirmed: false })
}, { immediate: true })
async function submit() {
  if (saving.value || !form.confirmed || !version.value) return
  const request = generation
  saving.value = true; error.value = ''
  try {
    const { data } = await changeOfficialPeriod({ academic_year: form.year ? Number(form.year) : null,
      term: form.year && form.term ? Number(form.term) : null, expected_version: version.value })
    if (request !== generation) return
    ctx.setOfficialPeriod(data)
    emit('saved', ctx.officialLabel); emit('close')
  } catch (e) {
    if (request !== generation) return
    error.value = configurationError(e); form.confirmed = false
    if (e.response?.status === 409) {
      try { await ctx.init({ force: true }) } catch { version.value = ''; return }
      if (request === generation) { version.value = ctx.officialPeriod?.version || ''; existingLabel.value = ctx.officialLabel }
    }
  } finally { if (request === generation) saving.value = false }
}
</script>
