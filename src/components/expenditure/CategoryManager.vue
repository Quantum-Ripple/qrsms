<template>
  <Dialog title="Manage expenditure categories" :busy="busy" @close="$emit('close')">
    <form class="flex flex-wrap gap-2" @submit.prevent="create">
      <label class="sr-only" for="expense-new-category">New category name</label>
      <input id="expense-new-category" v-model="name" maxlength="100" required placeholder="New school category" class="min-w-0 flex-1 rounded border px-3 py-2" :disabled="busy" />
      <button class="rounded bg-blue-600 px-3 py-2 text-sm text-white disabled:opacity-50" :disabled="busy">{{ busy ? 'Saving…' : 'Add category' }}</button>
    </form>
    <p v-if="error" role="alert" class="my-3 whitespace-pre-line rounded bg-red-50 p-3 text-sm text-red-700">{{ error }}</p>
    <p v-if="notice" role="status" class="my-3 text-sm text-green-700">{{ notice }}</p>
    <ul class="mt-4 divide-y text-sm">
      <li v-for="category in categories" :key="category.id" class="flex flex-wrap items-center justify-between gap-2 py-3">
        <span class="min-w-0 break-words">{{ category.name }} <span v-if="category.is_archived" class="text-slate-500">(Archived)</span></span>
        <span v-if="category.is_system" class="text-xs text-slate-500">Default / historical</span>
        <div v-else class="flex shrink-0 gap-3">
          <button type="button" class="text-blue-700 underline disabled:opacity-50" :disabled="busy" @click="rename(category)">Rename</button>
          <button type="button" class="text-blue-700 underline disabled:opacity-50" :disabled="busy" @click="archive(category)">{{ category.is_archived ? 'Restore' : 'Archive' }}</button>
        </div>
      </li>
    </ul>
    <p class="mt-3 text-xs text-slate-500">Archived categories remain in historical records and reports.</p>
  </Dialog>
</template>

<script setup>
import { ref } from 'vue'
import Dialog from '../payproof/ProofDialog.vue'
import { createExpenditureCategory, changeExpenditureCategory } from '../../api/expenditures'
import { getErrorMessage } from '../../utils/apiError'
defineProps({ categories: { type: Array, default: () => [] } })
const emit = defineEmits(['close', 'changed'])
const name = ref(''), busy = ref(false), error = ref(''), notice = ref('')
async function write(task) {
  if (busy.value) return
  busy.value = true; error.value = ''; notice.value = ''
  try { const category = await task(); name.value = ''; notice.value = 'Category saved.'; emit('changed', category) }
  catch (failure) { error.value = getErrorMessage(failure, 'The category could not be saved. Try again.') }
  finally { busy.value = false }
}
function create() { if (name.value.trim()) return write(() => createExpenditureCategory(name.value.trim())) }
function rename(category) {
  const value = window.prompt('Category name', category.name)
  if (value?.trim() && value.trim() !== category.name) return write(() => changeExpenditureCategory(category.id, { name: value.trim() }))
}
function archive(category) { return write(() => changeExpenditureCategory(category.id, { is_archived: !category.is_archived })) }
</script>
