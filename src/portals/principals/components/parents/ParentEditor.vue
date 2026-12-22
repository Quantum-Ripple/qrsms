<template>
  <div class="border rounded-xl p-5 bg-gray-50 space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h4 class="font-semibold text-gray-700">{{ label }}</h4>
      <button type="button" class="text-sm text-red-700" @click="$emit('remove')">Remove parent</button>
    </div>
    <label class="block text-sm font-medium">
      Parent record
      <select :value="mode" class="field mt-1 w-full" @change="changeMode($event.target.value)">
        <option value="new">New parent</option>
        <option value="existing">Select an existing parent</option>
      </select>
    </label>
    <div v-if="mode === 'existing'" class="space-y-2">
      <label class="block text-sm">Search registered parents
        <input v-model="search" class="field mt-1 w-full" placeholder="Name, email or phone" @input="loadParents" />
      </label>
      <label class="block text-sm">Confirmed existing parent
        <select :value="modelValue.id || ''" class="field mt-1 w-full" @change="selectParent($event.target.value)">
          <option value="">Select a parent from this school</option>
          <option v-if="modelValue.id && !options.some(p => p.id === modelValue.id)" :value="modelValue.id">{{ modelValue.first_name }} {{ modelValue.last_name }}</option>
          <option v-for="parent in options" :key="parent.id" :value="parent.id">{{ parent.full_name }} — {{ parent.email }} — {{ parent.phone }}</option>
        </select>
      </label>
      <p class="text-xs text-gray-600">Confirm the person's identity before selecting. Shared contacts do not establish identity.</p>
      <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>
    </div>
    <div class="portal-form-grid grid gap-4">
      <label class="text-sm">First name<input :value="modelValue.first_name" class="field mt-1 w-full" @input="set('first_name', $event.target.value)" /></label>
      <label class="text-sm">Last name<input :value="modelValue.last_name" class="field mt-1 w-full" @input="set('last_name', $event.target.value)" /></label>
      <label class="text-sm">Email<input :value="modelValue.email" type="email" class="field mt-1 w-full" @input="set('email', $event.target.value)" /></label>
      <label class="text-sm">Phone<input :value="modelValue.phone" type="tel" class="field mt-1 w-full" @input="set('phone', $event.target.value)" /></label>
      <label class="text-sm">Relationship
        <select :value="modelValue.relationship" class="field mt-1 w-full" @change="set('relationship', $event.target.value)">
          <option value="">Select relationship</option><option>Father</option><option>Mother</option><option>Guardian</option>
        </select>
      </label>
      <label class="text-sm portal-span-full">Address<textarea :value="modelValue.address" rows="2" class="field mt-1 w-full" @input="set('address', $event.target.value)" /></label>
    </div>
    <p class="text-xs text-gray-600">Parents set their own username and password using “Set or forgot password?”.</p>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import parentsApi from '../../api/parents.js'
import { getErrorMessage } from '@/utils/apiError.js'
import { emptyParent } from '../../utils/parentRegistration.js'

const props = defineProps({ modelValue: { type: Object, required: true }, label: { type: String, default: 'Parent details' } })
const emit = defineEmits(['update:modelValue', 'remove'])
const mode = ref(props.modelValue.id ? 'existing' : 'new')
const search = ref(''), options = ref([]), error = ref('')
let generation = 0
watch(() => props.modelValue.id, id => { mode.value = id ? 'existing' : 'new' })
function set(key, value) {
  const edited = new Set(props.modelValue._editedFields || [])
  edited.add(key)
  emit('update:modelValue', { ...props.modelValue, [key]: value, _editedFields: [...edited] })
}
function changeMode(value) {
  mode.value = value
  emit('update:modelValue', emptyParent())
  if (value === 'existing') loadParents()
}
async function loadParents() {
  const request = ++generation
  error.value = ''
  try {
    const data = await parentsApi.list({ search: search.value.trim(), page: 1, page_size: 50 })
    if (request === generation) options.value = Array.isArray(data) ? data : data.results || []
  } catch (err) {
    if (request === generation) error.value = getErrorMessage(err, 'Unable to search parents.')
  }
}
function selectParent(id) {
  const parent = options.value.find(item => item.id === Number(id))
  if (parent) emit('update:modelValue', { ...parent })
}
</script>

<style scoped>
.field { border: 1px solid #d1d5db; border-radius: .5rem; padding: .65rem .75rem; background: white; }
</style>
