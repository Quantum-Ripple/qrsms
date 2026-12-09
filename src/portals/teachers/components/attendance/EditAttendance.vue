<template>
  <section v-if="active" class="min-w-0 space-y-4 p-3 sm:p-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-xl font-semibold text-slate-900">Review attendance</h2>
      <RouterLink :to="{ name: 'TeachersAttendancePage' }" class="text-sm text-blue-700 hover:underline">← Back to attendance</RouterLink>
    </div>
    <p v-if="loading" role="status" class="text-sm text-slate-500">Loading attendance…</p>
    <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>
    <p v-if="notice" role="status" class="text-sm text-green-800">{{ notice }}</p>
    <template v-if="session">
      <p class="text-sm text-slate-500">{{ session.class_instance_display }} · {{ session.date }}</p>
      <div class="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table class="w-full text-sm"><thead class="border-b border-slate-200 bg-slate-50 text-left text-slate-600"><tr><th class="p-3">Student</th><th class="p-3">Admission</th><th class="p-3">Status</th></tr></thead>
          <tbody><tr v-for="record in records" :key="record.id" class="border-t border-slate-100"><td class="p-3 text-slate-800">{{ record.first_name }} {{ record.last_name }}</td><td class="p-3 text-slate-600">{{ record.admission_number }}</td><td class="p-3"><select v-model="record.status" :aria-label="'Attendance for ' + record.first_name" :disabled="busy || !canEdit" class="rounded-lg border border-slate-300 bg-white px-3 py-2"><option value="PRESENT">Present</option><option value="ABSENT">Absent</option><option value="LATE">Late</option><option value="EXCUSED">Excused</option></select></td></tr></tbody>
        </table>
      </div>
      <p class="text-xs leading-5 text-slate-500">Saving is provisional. Confirm complete attendance separately to notify guardians of confirmed absences. SMS follows the principal's settings.</p>
      <div class="flex flex-wrap items-center gap-3">
        <button type="button" :disabled="busy || !dirty || !canEdit" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50" @click="save">Save attendance</button>
        <button type="button" :disabled="busy || dirty || !canEdit || !!session.confirmed_at" class="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-50" @click="confirm">Confirm completed attendance</button>
        <span v-if="session.confirmed_at" class="text-xs text-green-800">Attendance confirmed</span>
      </div>
      <p class="text-xs leading-5 text-slate-500">Corrections suppress eligible unsubmitted alerts. SMS already submitted cannot be recalled.</p>
    </template>
  </section>
  <p v-else class="text-sm text-slate-500">This attendance session is unavailable for the current account.</p>
</template>
<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { useCommunicationScope } from '@/communication/useScope.js'
import { getAttendanceSession, updateAttendanceSession, confirmAttendanceSession } from '../../api/attendance'
const route = useRoute()
const auth = useAuthStore()
const current = useCommunicationScope('teacher')
const active = computed(() => current())
const session = ref(null), records = ref([]), saved = ref(''), loading = ref(true), busy = ref(false), error = ref(''), notice = ref('')
const signature = () => JSON.stringify(records.value.map(row => [row.student, row.status]))
const dirty = computed(() => signature() !== saved.value)
const canEdit = computed(() => Number(session.value?.teacher) === Number(auth.user?.id) || !!auth.user?.is_superuser)
function accept(data) { session.value = data; records.value = data.records.map(row => ({ ...row })); saved.value = signature() }
function message(err) {
  const data = err?.response?.data
  if (typeof data?.detail === 'string') return data.detail
  const first = data && Object.values(data)[0]
  return Array.isArray(first) ? first.join(' ') : 'Attendance could not be updated.'
}
async function load() {
  try { const data = await getAttendanceSession(route.params.sessionId); if (current()) accept(data) }
  catch (err) { if (current()) error.value = message(err) }
  finally { if (current()) loading.value = false }
}
async function save() {
  if (!current() || !canEdit.value || !dirty.value || busy.value) return
  busy.value = true; error.value = notice.value = ''
  try {
    const data = await updateAttendanceSession(session.value.id, { records_input: records.value.map(row => ({ student: row.student, status: row.status })) })
    if (current()) { accept(data); notice.value = 'Attendance saved. Review the absences before confirming.' }
  } catch (err) { if (current()) error.value = message(err) }
  finally { if (current()) busy.value = false }
}
async function confirm() {
  if (!current() || !canEdit.value || dirty.value || busy.value || session.value?.confirmed_at) return
  busy.value = true; error.value = notice.value = ''
  try { const data = await confirmAttendanceSession(session.value.id); if (current()) { accept(data); notice.value = 'Attendance confirmed. Eligible guardian notices have been saved.' } }
  catch (err) { if (current()) error.value = message(err) }
  finally { if (current()) busy.value = false }
}
onMounted(load)
</script>
