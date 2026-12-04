<template>
  <div class="space-y-5 pb-6">
    <header class="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h1 class="text-2xl font-bold tracking-tight text-slate-900">Proof of Payment</h1>
      <p class="mt-2 text-sm text-slate-600">Upload your receipt and track verification by the school.</p>
    </header>
    <section class="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 class="text-lg font-bold text-slate-900">Submit proof of payment</h2>
      <p class="mt-3 rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900">Submitting proof does not immediately update your fee balance. The school must first verify the payment.</p>
      <div v-if="studentsError" role="alert" class="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800"><p>{{ studentsError }}</p><button type="button" class="mt-2 underline" @click="loadStudents">Retry students</button></div>
      <p v-else-if="studentsLoading" role="status" class="mt-4 text-sm text-slate-500">Loading your children…</p>
      <p v-else-if="!students.length" class="mt-4 text-sm text-slate-600">No associated students were found. Contact the school to link your child to your account.</p>
      <form v-else ref="submissionForm" class="mt-5 max-w-3xl space-y-4" @submit.prevent="submit">
        <p v-if="submitError" role="alert" class="whitespace-pre-line rounded-xl bg-red-50 p-3 text-sm text-red-800">{{ submitError }}</p>
        <p v-if="success" role="status" class="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{{ success }}</p>
        <fieldset :disabled="submitting" class="space-y-4 disabled:opacity-60">
          <div><label for="proof-student" class="mb-1 block text-sm font-medium">Student</label><select id="proof-student" v-model="form.student" required class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5"><option value="" disabled>Choose your child</option><option v-for="student in students" :key="student.id" :value="student.id">{{ student.full_name || [student.first_name, student.middle_name, student.last_name].filter(Boolean).join(' ') }}{{ student.admission_number ? ` · ${student.admission_number}` : '' }}</option></select></div>
          <ProofPaymentFields :model="form" prefix="proof-submission" />
          <div class="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
            <label for="proof-file" class="block text-sm font-semibold">Receipt attachment</label>
            <p id="proof-file-help" class="mt-1 text-xs text-slate-500">JPG, JPEG, PNG or PDF. Maximum 5 MiB. Upload a clear, readable receipt.</p>
            <input id="proof-file" ref="fileInput" type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" :aria-invalid="!!fileError" aria-describedby="proof-file-help proof-file-error" class="mt-3 block w-full min-w-0 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:font-semibold file:text-blue-700" @change="selectFile" />
            <p v-if="fileError" id="proof-file-error" role="alert" class="mt-2 text-sm text-red-700">{{ fileError }}</p>
            <div v-if="attachment" class="mt-3 space-y-3">
              <img v-if="previewUrl" :src="previewUrl" alt="Selected receipt preview" class="max-h-56 max-w-full rounded-lg object-contain" />
              <p class="break-words text-sm font-medium">{{ attachment.name }} <span class="font-normal text-slate-500">({{ (attachment.size / 1024 / 1024).toFixed(2) }} MiB)</span></p>
              <div class="flex gap-4 text-sm"><button type="button" class="font-semibold text-blue-700" @click="fileInput?.click()">Replace file</button><button type="button" class="font-semibold text-red-700" @click="removeFile()">Remove file</button></div>
            </div>
          </div>
          <div><label for="proof-notes" class="mb-1 block text-sm font-medium">Notes <span class="font-normal text-slate-500">(optional)</span></label><textarea id="proof-notes" v-model="form.notes" maxlength="5000" rows="3" class="w-full rounded-xl border border-slate-300 px-3 py-2.5" /></div>
          <LoadingButton type="submit" :loading="submitting" loading-text="Uploading proof…" class="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">Submit proof</LoadingButton>
        </fieldset>
      </form>
    </section>

    <section class="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <div class="flex flex-wrap items-center justify-between gap-3 p-5"><h2 class="text-lg font-bold">Submission history</h2><button type="button" :disabled="historyLoading" class="text-sm font-semibold text-blue-700 disabled:opacity-50" @click="loadHistory(page)">Refresh history</button></div>
      <div v-if="historyError" role="alert" class="m-4 rounded-xl bg-red-50 p-3 text-sm text-red-800"><p>{{ historyError }}</p><button type="button" class="mt-2 underline" @click="loadHistory(page)">Retry history</button></div>
      <p v-else-if="historyLoading" role="status" class="p-10 text-center text-sm text-slate-500">Loading submissions…</p>
      <p v-else-if="!proofs.length" class="p-10 text-center text-sm text-slate-500">You have not submitted any payment proofs yet.</p>
      <ProofTable v-else :proofs="proofs" />
      <ProofPagination :count="count" :page="page" :busy="historyLoading" @change="loadHistory" />
    </section>
    <ProofReview v-if="route.params.id" :id="route.params.id" @close="closeDetails" @resubmit="resubmit" />
  </div>
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from 'vue-toastification'
import { getStudent } from '../api/Students'
import { listPaymentProofs, submitPaymentProof } from '../../../api/payproof'
import { getErrorMessage } from '../../../utils/apiError'
import { paymentDetails, schoolToday, validatePaymentDetails, validateProofFile } from '../../../utils/paymentProof'
import LoadingButton from '../../../components/LoadingButton.vue'
import ProofPagination from '../../../components/payproof/ProofPagination.vue'
import ProofPaymentFields from '../../../components/payproof/ProofPaymentFields.vue'
import ProofReview from '../../../components/payproof/ProofReview.vue'
import ProofTable from '../../../components/payproof/ProofTable.vue'

const route = useRoute()
const router = useRouter()
const toast = useToast()
const students = ref([])
const studentsLoading = ref(false)
const studentsError = ref('')
const form = reactive({ student: '', ...paymentDetails({ payment_date: schoolToday() }), notes: '' })
const attachment = ref(null)
const fileInput = ref(null)
const submissionForm = ref(null)
const previewUrl = ref('')
const fileError = ref('')
const submitting = ref(false)
const submitError = ref('')
const success = ref('')
const proofs = ref([])
const count = ref(0)
const page = ref(1)
const historyLoading = ref(false)
const historyError = ref('')
let historySequence = 0
let disposed = false

async function loadStudents() {
  if (studentsLoading.value) return
  studentsLoading.value = true
  studentsError.value = ''
  try {
    const data = await getStudent()
    if (disposed) return
    students.value = Array.isArray(data) ? data : data.results || []
    if (!students.value.some((student) => String(student.id) === String(form.student))) form.student = students.value[0]?.id || ''
  } catch (err) { if (!disposed) studentsError.value = getErrorMessage(err, 'Could not load your associated students.') }
  finally { if (!disposed) studentsLoading.value = false }
}
function removeFile(clearInput = true) {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = ''
  attachment.value = null
  fileError.value = ''
  if (clearInput && fileInput.value) fileInput.value.value = ''
}
function selectFile(event) {
  const file = event.target.files?.[0]
  if (!file) return
  removeFile(false)
  fileError.value = validateProofFile(file)
  if (fileError.value) { event.target.value = ''; return }
  attachment.value = file
  if (/\.(jpe?g|png)$/i.test(file.name)) previewUrl.value = URL.createObjectURL(file)
}
async function submit() {
  if (submitting.value) return
  submitError.value = ''; success.value = ''
  if (!students.value.some((student) => String(student.id) === String(form.student))) { submitError.value = 'Choose one of your associated children.'; return }
  submitError.value = validatePaymentDetails(form)
  fileError.value = validateProofFile(attachment.value)
  if (submitError.value || fileError.value) return
  if (form.notes.length > 5000) { submitError.value = 'Notes must be 5,000 characters or fewer.'; return }
  submitting.value = true
  try {
    await submitPaymentProof({ student: form.student, ...paymentDetails(form), notes: form.notes.trim(), attachment: attachment.value })
    if (disposed) return
    success.value = 'Proof submitted. It is pending school verification; your fee balance will update after verification.'
    toast.success('Proof submitted for verification.')
    Object.assign(form, paymentDetails({ payment_date: schoolToday() }), { notes: '' })
    removeFile()
    await loadHistory(1)
  } catch (err) { if (!disposed) submitError.value = getErrorMessage(err, 'Could not upload your proof. Check your connection and try again.') }
  finally { if (!disposed) submitting.value = false }
}
async function loadHistory(requestedPage = 1) {
  const request = ++historySequence
  page.value = requestedPage
  historyLoading.value = true
  historyError.value = ''
  try {
    const data = await listPaymentProofs({ page: requestedPage, page_size: 25 })
    if (request !== historySequence) return
    proofs.value = data.results
    count.value = data.count
  } catch (err) { if (request === historySequence) historyError.value = getErrorMessage(err, 'Could not load submission history.') }
  finally { if (request === historySequence) historyLoading.value = false }
}
async function closeDetails() { await router.push({ name: 'ParentProofOfPayment' }) }
async function resubmit(studentId) {
  await closeDetails()
  Object.assign(form, paymentDetails({ payment_date: schoolToday() }), {
    student: students.value.find((student) => String(student.id) === String(studentId))?.id || form.student,
    notes: '',
  })
  removeFile()
  submitError.value = ''; success.value = ''
  await nextTick()
  submissionForm.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  document.getElementById('proof-student')?.focus({ preventScroll: true })
}
onMounted(() => { loadStudents(); loadHistory() })
onBeforeUnmount(() => { disposed = true; historySequence++; removeFile() })
</script>
