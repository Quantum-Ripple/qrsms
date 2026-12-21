<template>
  <AcademicDialog :open="open" title="Copy academic structure" :busy="busy" @close="$emit('close')">
    <form class="space-y-4" @submit.prevent="submit">
      <p class="text-sm text-gray-600">Copy missing class and stream combinations into <strong>{{ target?.year }}</strong>. Existing classes remain unchanged.</p>
      <div><label for="structure-source" class="block text-sm font-medium mb-1">Copy from academic year</label><select id="structure-source" v-model="source" required :disabled="busy" class="w-full border rounded px-3 py-2"><option value="" disabled>Select source year</option><option v-for="year in years.filter(y => y.id !== target?.id)" :value="year.id" :key="year.id">{{ year.year }}</option></select></div>
      <p class="text-xs text-gray-500">Students, enrollments, terms, fees, examinations, teaching assignments and transport configurations are not copied.</p>
      <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>
      <div class="flex flex-wrap justify-end gap-2"><button type="button" :disabled="busy" class="border rounded px-3 py-2 text-sm" @click="$emit('close')">Cancel</button><button :disabled="busy || !source" class="bg-blue-600 text-white rounded px-3 py-2 text-sm disabled:opacity-50">{{ busy ? 'Copying…' : 'Copy structure' }}</button></div>
    </form>
  </AcademicDialog>
</template>
<script setup>
import { ref, watch } from 'vue'
import AcademicDialog from '@/components/AcademicDialog.vue'
import { generateNextYearStructure } from '../../api/promotions'
import { configurationError } from '../../api/academicConfiguration'
const props = defineProps({ open: Boolean, target: Object, years: { type: Array, default: () => [] }, scope: String })
const emit = defineEmits(['close', 'copied'])
const source = ref(''), busy = ref(false), error = ref('')
let generation = 0
watch(() => [props.open, props.scope, props.target?.id], () => { generation++; source.value = ''; error.value = ''; busy.value = false })
async function submit() {
  if (busy.value || !source.value || !props.target) return
  const request = generation, target = props.target.id
  busy.value = true; error.value = ''
  try {
    const result = await generateNextYearStructure({ source_academic_year: Number(source.value), target_academic_year: target })
    if (request !== generation) return
    emit('copied', result); emit('close')
  } catch (e) { if (request === generation) error.value = configurationError(e) }
  finally { if (request === generation) busy.value = false }
}
</script>
