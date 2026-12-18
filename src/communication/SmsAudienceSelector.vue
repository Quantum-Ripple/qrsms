<template>
  <div class="min-w-0 space-y-4">
    <label class="block text-sm font-medium text-slate-700">Send to
      <select id="sms-parent-selection" :value="modelValue.selection" :disabled="disabled" class="mt-1 w-full border border-slate-300 bg-white" @change="changeSelection($event.target.value)">
        <option value="all">All eligible parents</option>
        <option value="academic">Parents by grade/class and stream</option>
        <option value="students">Selected students' parents</option>
        <option v-if="!personalized" value="parents">Selected parents</option>
      </select>
    </label>

    <fieldset v-if="modelValue.selection === 'academic'" :disabled="disabled" class="min-w-0 space-y-3">
      <legend class="mb-2 text-sm font-medium text-slate-700">Grades and streams</legend>
      <p class="text-xs leading-5 text-slate-500">Choose entire grades or individual streams. All selected groups are included.</p>
      <div class="grid min-w-0 gap-x-6 gap-y-3 sm:grid-cols-2">
        <div v-for="grade in grades" :key="grade.id" class="min-w-0 border-t border-slate-100 pt-2">
          <label class="flex items-start gap-2 text-sm font-medium text-slate-700">
            <input :id="`sms-grade-${grade.id}`" type="checkbox" :checked="modelValue.class_level_ids.includes(grade.id)" class="mt-1 shrink-0 accent-blue-600" @change="toggleGrade(grade, $event.target.checked)" />
            <span class="break-words">All {{ grade.name }}</span>
          </label>
          <div class="mt-2 space-y-2 pl-5">
            <label v-for="stream in grade.streams || []" :key="stream.id" class="flex items-start gap-2 text-sm text-slate-600">
              <input :id="`sms-stream-${stream.id}`" type="checkbox" :disabled="disabled || modelValue.class_level_ids.includes(grade.id)" :checked="modelValue.class_level_ids.includes(grade.id) || modelValue.stream_ids.includes(stream.id)" class="mt-1 shrink-0 accent-blue-600" @change="toggle('stream_ids', stream.id, $event.target.checked)" />
              <span class="break-words">{{ grade.name }} {{ stream.name }}</span>
            </label>
          </div>
        </div>
      </div>
      <p v-if="!modelValue.class_level_ids.length && !modelValue.stream_ids.length" role="status" class="text-xs text-amber-800">Select at least one grade or stream.</p>
    </fieldset>

    <div v-if="['students', 'parents'].includes(modelValue.selection)" class="space-y-2">
      <label class="block text-sm font-medium text-slate-700" for="sms-record-search">{{ modelValue.selection === 'students' ? 'Search students by name or admission number' : 'Search parents by name, email or phone' }}</label>
      <input id="sms-record-search" v-model="query" type="search" autocomplete="off" :disabled="disabled" class="w-full border border-slate-300" />
      <ul v-if="selectedIds.length" class="space-y-1 text-sm text-slate-700" aria-label="Selected recipients">
        <li v-for="id in selectedIds" :key="id" class="flex min-w-0 items-start justify-between gap-3 rounded bg-slate-50 px-3 py-2">
          <span class="break-words">{{ labels[id] || `${modelValue.selection === 'students' ? 'Student' : 'Parent'} #${id}` }}</span>
          <button type="button" :disabled="disabled" class="shrink-0 text-xs font-medium text-blue-700 hover:underline" :aria-label="`Remove ${labels[id] || id}`" @click="toggle(recordKey, id, false)">Remove</button>
        </li>
      </ul>
      <p v-if="searching" role="status" class="text-xs text-slate-500">Searching…</p>
      <p v-if="searchError" role="alert" class="text-xs text-red-700">{{ searchError }}</p>
      <ul v-if="results.length" class="max-h-60 overflow-y-auto divide-y divide-slate-100 rounded border border-slate-200" aria-label="Search results">
        <li v-for="record in results" :key="record.id">
          <button type="button" :disabled="disabled || selectedIds.includes(record.id)" class="w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:text-slate-400" @click="pick(record)">{{ recordLabel(record) }}<span v-if="selectedIds.includes(record.id)"> · Selected</span></button>
        </li>
      </ul>
      <p v-else-if="query.trim() && !searching && !searchError" class="text-xs text-slate-500">No matching records.</p>
      <div v-if="hasNext || page > 1" class="flex flex-wrap items-center justify-end gap-3 text-xs">
        <button type="button" :disabled="disabled || searching || page === 1" class="rounded border border-slate-300 px-3 py-2 disabled:opacity-40" @click="search(page - 1)">Previous results</button>
        <span>Page {{ page }} · {{ searchCount }} results</span>
        <button type="button" :disabled="disabled || searching || !hasNext" class="rounded border border-slate-300 px-3 py-2 disabled:opacity-40" @click="search(page + 1)">Next results</button>
      </div>
    </div>

    <div class="space-y-3 border-t border-slate-100 pt-3">
      <label class="block text-sm font-medium text-slate-700">Fee condition
        <select id="sms-fee-condition" :value="modelValue.fees_unpaid ? 'legacy' : modelValue.fee_condition" :disabled="disabled" class="mt-1 w-full border border-slate-300 bg-white" @change="update({ fee_condition: $event.target.value, fees_unpaid: false, balance_above: '', term: '' })">
          <option v-if="!personalized" value="none">No fee condition</option>
          <option value="outstanding">Outstanding school fees</option>
          <option value="above">School-fee balance above an amount</option>
          <option v-if="modelValue.fees_unpaid" value="legacy">Legacy unpaid invoices</option>
        </select>
      </label>
      <div class="grid gap-3 sm:grid-cols-2">
        <label v-if="modelValue.fee_condition === 'above'" class="text-sm font-medium text-slate-700">Balance above KES
          <input id="sms-balance-above" type="number" min="0" step="0.01" :value="modelValue.balance_above" :disabled="disabled" class="mt-1 w-full border border-slate-300" @input="update({ balance_above: $event.target.value })" />
        </label>
        <label v-if="modelValue.fee_condition !== 'none' || modelValue.fees_unpaid" class="text-sm font-medium text-slate-700">Fee scope
          <select id="sms-fee-term" :value="modelValue.term" :disabled="disabled" class="mt-1 w-full border border-slate-300 bg-white" @change="update({ term: $event.target.value })">
            <option value="">All recorded terms</option>
            <option v-for="term in terms" :key="term.id" :value="String(term.id)">{{ term.name }} · {{ term.academic_year_name || term.academic_year || '' }}</option>
          </select>
        </label>
      </div>
      <p v-if="modelValue.fee_condition !== 'none'" class="text-xs leading-5 text-slate-500">School-fee invoices and approved fee arrears; excludes transport and unapplied credit. A selected term includes only that term's fee invoices. “Above” is strictly greater than the amount entered.</p>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import api from '@/api/axios'
import { useCommunicationScope } from './useScope.js'
const props = defineProps({ modelValue: { type: Object, required: true }, grades: { type: Array, default: () => [] }, terms: { type: Array, default: () => [] }, personalized: Boolean, disabled: Boolean })
const emit = defineEmits(['update:modelValue'])
const current = useCommunicationScope('principal')
const query = ref(''), results = ref([]), searching = ref(false), searchError = ref(''), page = ref(1), searchCount = ref(0), hasNext = ref(false)
const labels = reactive({})
const recordKey = computed(() => props.modelValue.selection === 'parents' ? 'parent_ids' : 'student_ids')
const selectedIds = computed(() => props.modelValue[recordKey.value])
let sequence = 0, timer
function update(values) { if (!props.disabled) emit('update:modelValue', { ...props.modelValue, ...values }) }
function toggle(key, id, checked) { update({ [key]: checked ? [...new Set([...props.modelValue[key], id])] : props.modelValue[key].filter(value => value !== id) }) }
function toggleGrade(grade, checked) {
  update({ class_level_ids: checked ? [...props.modelValue.class_level_ids, grade.id] : props.modelValue.class_level_ids.filter(id => id !== grade.id),
    stream_ids: props.modelValue.stream_ids.filter(id => !(grade.streams || []).some(stream => stream.id === id)) })
}
function changeSelection(selection) { update({ selection, class_level_ids: [], stream_ids: [], student_ids: [], parent_ids: [] }); query.value = '' }
function recordLabel(record) { return [record.full_name || [record.first_name, record.last_name].filter(Boolean).join(' '), record.admission_number || record.phone || record.email].filter(Boolean).join(' · ') }
function pick(record) { labels[record.id] = recordLabel(record); toggle(recordKey.value, record.id, true) }
async function search(requestedPage = 1) {
  const mine = ++sequence
  if (!current() || !query.value.trim() || props.disabled) return
  searching.value = true; searchError.value = ''
  try {
    const { data } = await api.get(props.modelValue.selection === 'parents' ? '/parents/' : '/students/', { params: { page: requestedPage, search: query.value.trim(), status: 'active' } })
    if (!current() || mine !== sequence) return
    results.value = (Array.isArray(data) ? data : data.results || []).filter(row => row.is_active !== false)
    page.value = requestedPage; searchCount.value = data.count || results.value.length; hasNext.value = !!data.next
  } catch { if (current() && mine === sequence) searchError.value = 'Recipients could not be loaded. Try searching again.' }
  finally { if (current() && mine === sequence) searching.value = false }
}
watch([query, () => props.modelValue.selection], () => {
  ++sequence; clearTimeout(timer); results.value = []; searchCount.value = 0; hasNext.value = false; page.value = 1; searching.value = false; searchError.value = ''
  if (query.value.trim()) { searching.value = true; timer = setTimeout(() => search(1), 300) }
})
onBeforeUnmount(() => { ++sequence; clearTimeout(timer) })
</script>
