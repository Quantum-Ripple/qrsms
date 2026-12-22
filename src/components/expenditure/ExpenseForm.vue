<template>
  <Dialog :title="editing ? 'Correct expense' : 'Record expense'" :busy="saving" wide @close="close">
    <form class="expense-form mx-auto max-w-3xl space-y-4" @submit.prevent="save(false)">
      <p class="text-xs text-slate-500">Required fields are marked *. Record expenses that already occurred.</p>
      <p v-if="savedNotice" role="status" class="rounded bg-green-50 p-3 text-sm text-green-800">{{ savedNotice }}</p>
      <p v-if="error" role="alert" class="whitespace-pre-line rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{{ error }}</p>
      <div class="grid gap-4 sm:grid-cols-2">
        <label>Expense date *<input v-model="form.date" type="date" :max="schoolToday()" required :disabled="saving" /><span v-if="errors.date" class="field-error">{{ errors.date }}</span></label>
        <label>Amount (KES) *<input v-model="form.amount" type="number" inputmode="decimal" min="0.01" step="0.01" max="9999999999.99" required :disabled="saving" /><span v-if="errors.amount" class="field-error">{{ errors.amount }}</span></label>
        <label>Expense category *<select v-model="form.category" required :disabled="saving"><option value="">Choose category</option><option v-for="category in availableCategories" :key="category.id" :value="category.id">{{ category.name }}{{ category.is_archived ? ' (Archived)' : '' }}</option></select><span v-if="errors.category" class="field-error">{{ errors.category }}</span><button type="button" class="mt-1 text-xs text-blue-700 underline" :disabled="saving" @click="categoryOpen = true">Add a school category</button></label>
        <label>Supplier / Payee <span class="optional">Optional</span><input v-model="form.supplier_payee" maxlength="200" :disabled="saving" /><span v-if="errors.supplier_payee" class="field-error">{{ errors.supplier_payee }}</span></label>
      </div>
      <label>Description *<textarea v-model="form.description" rows="3" maxlength="10000" required :disabled="saving" /><span v-if="errors.description" class="field-error">{{ errors.description }}</span></label>
      <div class="grid gap-4 sm:grid-cols-2">
        <label>Recorded payment method <span class="optional">Optional</span><select v-model="form.payment_method" :disabled="saving"><option value="">Not recorded</option><option v-for="method in EXPENDITURE_METHODS" :key="method.value" :value="method.value">{{ method.label }}</option></select></label>
        <label>External transaction / receipt reference <span class="optional">Optional</span><input v-model="form.transaction_reference" maxlength="100" :disabled="saving" /><span v-if="errors.transaction_reference" class="field-error">{{ errors.transaction_reference }}</span></label>
      </div>
      <div>
        <label>Supporting receipt or invoice <span class="optional">Optional · PDF, JPG, PNG, WebP · up to 5 MB</span><input ref="fileInput" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" :disabled="saving" @change="chooseFile" /></label>
        <p v-if="expense?.supporting_document && !form.attachment" class="mt-1 text-xs text-slate-500">Current document: {{ expense.supporting_document.name }}. Uploading another retains the previous version.</p>
        <p v-if="form.attachment" class="mt-1 flex flex-wrap items-center gap-3 text-sm"><span>{{ form.attachment.name }} · {{ Math.ceil(form.attachment.size / 1024) }} KB</span><button type="button" class="text-blue-700 underline" :disabled="saving" @click="removeFile">Remove selected file</button></p>
        <span v-if="errors.attachment" class="field-error">{{ errors.attachment }}</span>
      </div>
      <label>Additional notes <span class="optional">Optional</span><textarea v-model="form.notes" rows="2" maxlength="10000" :disabled="saving" /></label>
      <label v-if="editing">Correction reason *<textarea v-model="form.correction_reason" rows="2" minlength="8" maxlength="5000" required :disabled="saving" /><span v-if="errors.correction_reason" class="field-error">{{ errors.correction_reason }}</span></label>
      <div class="flex flex-wrap justify-end gap-2 border-t pt-4">
        <button type="button" class="rounded border px-4 py-2 text-sm" :disabled="saving" @click="close">Cancel</button>
        <button v-if="!editing" type="button" class="rounded border border-blue-300 px-4 py-2 text-sm text-blue-700 disabled:opacity-50" :disabled="saving" @click="save(true)">Save and add another</button>
        <button class="rounded bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50" :disabled="saving">{{ saving ? 'Saving…' : editing ? 'Save correction' : 'Save expense' }}</button>
      </div>
    </form>
    <CategoryManager v-if="categoryOpen" :categories="categories" @close="categoryOpen = false" @changed="categoryCreated" />
  </Dialog>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import Dialog from '../payproof/ProofDialog.vue'
import CategoryManager from './CategoryManager.vue'
import { createExpenditure, correctExpenditure } from '../../api/expenditures'
import { EXPENDITURE_METHODS, schoolToday, validateExpense, validateExpenseFile } from '../../utils/expenditure'
import { getErrorMessage } from '../../utils/apiError'
const props = defineProps({ expense: Object, categories: { type: Array, default: () => [] } })
const emit = defineEmits(['close', 'saved', 'categories-changed'])
const editing = computed(() => Boolean(props.expense?.id))
const empty = () => ({ date: schoolToday(), amount: '', category: '', description: '', supplier_payee: '', payment_method: '', transaction_reference: '', notes: '', correction_reason: '', attachment: null })
const form = reactive(Object.assign(empty(), Object.fromEntries(Object.keys(empty()).filter(key => props.expense?.[key] !== undefined).map(key => [key, props.expense[key]]))))
let initial = JSON.stringify(form)
const saving = ref(false), error = ref(''), errors = ref({}), fileInput = ref(null), categoryOpen = ref(false), savedNotice = ref('')
const availableCategories = computed(() => props.categories.filter(category => !category.is_archived || category.id === props.expense?.category))
let operationId = crypto.randomUUID()
function removeFile() { form.attachment = null; if (fileInput.value) fileInput.value.value = '' }
function chooseFile(event) { form.attachment = event.target.files?.[0] || null; errors.value.attachment = validateExpenseFile(form.attachment) }
function close() { if (!saving.value && (JSON.stringify(form) === initial || window.confirm('Discard the unsaved expense details?'))) emit('close') }
function categoryCreated(category) { form.category = category.id; emit('categories-changed'); categoryOpen.value = false }
async function save(another) {
  if (saving.value) return
  errors.value = validateExpense(form, editing.value); error.value = ''; savedNotice.value = ''
  if (Object.keys(errors.value).length) return
  saving.value = true
  try {
    const expense = editing.value ? await correctExpenditure(props.expense.id, form) : await createExpenditure(form, operationId)
    emit('saved', expense)
    if (another) { const date = form.date, category = form.category; Object.assign(form, empty(), { date, category }); removeFile(); initial = JSON.stringify(form); operationId = crypto.randomUUID(); savedNotice.value = 'Expense recorded. Ready for the next expense.' }
    else emit('close')
  } catch (failure) {
    error.value = getErrorMessage(failure, 'The recording could not be confirmed. Your entries are preserved. Retry to check the same recording safely.')
    errors.value = Object.fromEntries(Object.entries(failure.response?.data || {}).filter(([, value]) => Array.isArray(value) || typeof value === 'string').map(([key, value]) => [key, Array.isArray(value) ? value.join(' ') : value]))
  } finally { saving.value = false }
}
function beforeUnload(event) { if (JSON.stringify(form) !== initial) { event.preventDefault(); event.returnValue = '' } }
onMounted(() => window.addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))
</script>

<style scoped>
.expense-form label { display: block; font-size: .875rem; font-weight: 500; min-width: 0; }
.expense-form input, .expense-form select, .expense-form textarea { display: block; width: 100%; min-width: 0; margin-top: .35rem; border: 1px solid #cbd5e1; border-radius: .375rem; padding: .55rem .7rem; background: white; font-weight: 400; }
.optional { font-weight: 400; font-size: .7rem; color: #64748b; }
.field-error { display: block; margin-top: .25rem; font-size: .75rem; color: #b91c1c; }
</style>
