<template>
  <AcademicDialog :open="!!record" :title="title" :busy="saving" @close="$emit('close')">
    <form v-if="record" class="space-y-4" @submit.prevent="submit">
      <p v-if="isTerm" class="text-sm text-gray-600">Academic year: <strong>{{ record.yearLabel }}</strong></p>
      <div><label for="configuration-label" class="block text-sm font-medium mb-1">{{ isTerm ? 'Term name' : 'Academic year label' }}</label><input id="configuration-label" v-model="form.label" required :maxlength="isTerm ? 50 : 10" :disabled="saving" class="border rounded px-3 py-2 w-full" /></div>
      <div class="grid sm:grid-cols-2 gap-3">
        <div><label for="configuration-start" class="block text-sm font-medium mb-1">Start date</label><input id="configuration-start" v-model="form.start_date" type="date" :required="!isTerm" :disabled="saving" class="border rounded px-3 py-2 w-full min-w-0" /></div>
        <div><label for="configuration-end" class="block text-sm font-medium mb-1">End date</label><input id="configuration-end" v-model="form.end_date" type="date" :required="!isTerm" :disabled="saving" class="border rounded px-3 py-2 w-full min-w-0" /></div>
      </div>
      <p v-if="record.id" class="text-xs text-gray-500">Historical screens and regenerated documents share this label. Use official period management to change current status.</p>
      <div v-if="review" class="space-y-2 border-l-2 border-amber-400 pl-3 text-sm">
        <p class="font-medium">Review date change</p><p v-for="warning in review.warnings" :key="warning" class="text-gray-600">{{ warning }}</p>
        <ul class="text-xs text-gray-600 space-y-1"><li v-for="(usage, key) in review.usage" :key="key">{{ usageLabel(key) }}: {{ usage.count }}</li></ul>
        <label class="flex gap-2 items-start"><input v-model="confirmed" type="checkbox" class="mt-1" :disabled="saving" /><span>I confirm these dates and the effects described above.</span></label>
      </div>
      <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>
      <div class="flex flex-wrap justify-end gap-2"><button type="button" :disabled="saving" class="border rounded px-3 py-2 text-sm" @click="$emit('close')">Cancel</button><button :disabled="saving || (review && !confirmed)" class="bg-blue-600 text-white rounded px-3 py-2 text-sm disabled:opacity-50">{{ saving ? 'Saving…' : review ? 'Confirm date change' : record.id ? 'Save changes' : 'Create' }}</button></div>
    </form>
  </AcademicDialog>
</template>
<script setup>
import { computed, reactive, ref, watch } from 'vue'
import AcademicDialog from '@/components/AcademicDialog.vue'
import { useAcademicContextStore } from '@/stores/academicContextStore'
import { saveYear, saveTerm, reviewDates, configurationError, usageLabel } from '../../api/academicConfiguration'
const props = defineProps({ record: Object, scope: String })
const emit = defineEmits(['close', 'saved'])
const ctx = useAcademicContextStore(), form = reactive({ label: '', start_date: '', end_date: '' })
const saving = ref(false), error = ref(''), review = ref(null), confirmed = ref(false)
const isTerm = computed(() => props.record?.kind === 'terms')
const title = computed(() => `${props.record?.id ? 'Edit' : 'Add'} ${isTerm.value ? 'term' : 'academic year'}`)
let generation = 0, original = null
watch(() => [props.record, props.scope], () => {
  generation++; original = props.record?.original ? { ...props.record.original } : null
  Object.assign(form, { label: original?.[isTerm.value ? 'name' : 'year'] || '', start_date: original?.start_date || '', end_date: original?.end_date || '' })
  saving.value = false; error.value = ''; review.value = null; confirmed.value = false
}, { immediate: true })
watch(() => [form.label, form.start_date, form.end_date], () => { review.value = null; confirmed.value = false })
function payload() {
  const proposed = { [isTerm.value ? 'name' : 'year']: form.label.trim(), start_date: form.start_date || null, end_date: form.end_date || null }
  if (!props.record.id && isTerm.value) proposed.academic_year = props.record.yearId
  return original ? Object.fromEntries(Object.entries(proposed).filter(([key, value]) => value !== (original[key] ?? null))) : proposed
}
async function submit() {
  if (saving.value || !props.record) return
  const request = generation, item = { ...props.record }, data = payload()
  if (!Object.keys(data).length) { emit('close'); return }
  saving.value = true; error.value = ''
  try {
    if (item.id && ('start_date' in data || 'end_date' in data) && !review.value) {
      const dates = Object.fromEntries(Object.entries(data).filter(([key]) => ['start_date','end_date'].includes(key)))
      const response = await reviewDates(item.kind, item.id, dates)
      if (request !== generation) return
      if (Object.keys(response.data.usage).length) { review.value = response.data; return }
    }
    if (review.value) {
      if (!confirmed.value) return
      data.review_token = review.value.review_token; data.confirm_date_change = true
    }
    const { data: saved } = await (item.kind === 'terms' ? saveTerm(item.id, data) : saveYear(item.id, data))
    if (request === generation) { emit('saved', { kind: item.kind, record: saved }); emit('close') }
  } catch (e) {
    if (request !== generation) return
    error.value = configurationError(e)
    if (e.response?.status === 409) {
      review.value = null; confirmed.value = false
      try { await ctx.init({ force: true }) } catch { return }
      if (request !== generation) return
      original = { ...(item.kind === 'terms' ? ctx.allTerms.find(t => t.id === item.id) : ctx.availableYears.find(y => y.id === item.id)) }
    }
  } finally { if (request === generation) saving.value = false }
}
</script>
