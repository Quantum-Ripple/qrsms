<template>
  <div class="compose-page min-w-0 max-w-3xl space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-base font-semibold text-slate-900">Compose communication</h2>
      <button class="rounded py-1 text-sm font-medium text-blue-700 hover:underline" @click="router.push({ name: 'PrincipalEvents' })">← Back</button>
    </div>

    <div v-if="pendingCompose" role="status" class="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
      <p class="font-medium">This send may already have been accepted.</p>
      <p class="text-sm mt-1">Retry the saved action to recover its result. Its request identifier and original content are preserved.</p>
      <button type="button" class="text-sm underline mt-2" @click="startNewSend">
        Discard retry and compose a new send
      </button>
      <p class="text-xs mt-1">This does not cancel a send that may already have been accepted.</p>
    </div>

    <div v-if="successMessage" role="status" class="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
      <p>{{ successMessage }}</p>
      <p v-if="fcmMessage" class="text-sm mt-1">{{ fcmMessage }}</p>
      <div v-if="acceptedResult" class="flex flex-wrap gap-4 mt-3 text-sm">
        <button v-if="acceptedResult.announcement_id" class="underline" @click="openAnnouncement(acceptedResult.announcement_id)">View announcement</button>
        <button v-if="acceptedResult.campaign_id" class="underline" @click="openCampaign(acceptedResult.campaign_id)">View SMS outcomes</button>
      </div>
    </div>
    <div v-if="errorMessage" role="alert" class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{{ errorMessage }}</div>
    <div v-if="optionsError" role="alert" class="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{{ optionsError }}</div>

    <form class="space-y-5" @submit.prevent="submitCompose">
      <label class="block text-sm font-medium text-slate-700">Message type
        <select id="compose-message-type" v-model="composeMode" :disabled="hasPending" class="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
          <option value="manual">General announcement or SMS</option>
          <option value="fee_balance_reminder">Fee balance reminder · personalized SMS</option>
        </select>
      </label>
      <section v-if="isFeeReminder" class="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <h3 class="text-sm font-semibold text-slate-900">Personalized fee reminders</h3>
        <p class="text-xs leading-5 text-slate-500">SMS only, using the school's saved fee reminder template. Each child's balance is kept separate, including siblings sharing a guardian phone. Reminders are sent only when you submit this form.</p>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="text-sm text-slate-700">Class
            <select id="fee-reminder-class" v-model="filters.class_level" :disabled="hasPending" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"><option value="">All active students</option><option v-for="level in classLevels" :key="level.id" :value="String(level.id)">{{ level.name }}</option></select>
          </label>
          <label class="text-sm text-slate-700">Stream
            <select id="fee-reminder-stream" v-model="filters.stream" :disabled="hasPending" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"><option value="">All streams</option><option v-for="stream in streams" :key="stream.id" :value="String(stream.id)">{{ stream.name }}</option></select>
          </label>
        </div>
        <label class="block text-sm text-slate-700">Fee scope
          <select id="fee-reminder-term" v-model="filters.term" :disabled="hasPending" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"><option value="">All recorded terms, including approved fee arrears</option><option v-for="term in terms" :key="term.id" :value="String(term.id)">{{ term.name }} · selected term only</option></select>
        </label>
        <p class="text-xs leading-5 text-slate-500">Uses the fee statement's outstanding obligations. Transport and unapplied credit are excluded; charges on school-fee invoices are included. A selected term excludes prior debt.</p>
        <p v-if="previewLoading" role="status" class="text-sm text-slate-500">Preparing personalized preview…</p>
        <p v-else-if="previewError" role="alert" class="text-sm text-red-700">{{ previewError }}</p>
        <div v-else-if="preview" class="space-y-3 border-t border-slate-100 pt-4 text-sm text-slate-700">
          <p class="text-xs font-medium text-slate-500">{{ preview.balance_scope }}</p>
          <div class="grid gap-2 sm:grid-cols-2">
            <p>Students with outstanding fees: <strong>{{ preview.students }}</strong></p><p>SMS messages: <strong>{{ preview.recipients }}</strong></p>
            <p>Credits required: <strong>{{ preview.credits_needed }}</strong></p><p>Current credits: <strong>{{ preview.balance }}</strong></p>
            <p>Parts per message: <strong>{{ preview.parts_min }}–{{ preview.parts_max }}</strong></p>
            <p>Skipped contacts: <strong>{{ (preview.skipped_invalid_numbers || 0) + (preview.skipped_opted_out_numbers || 0) }}</strong></p>
            <p>Duplicate contacts within one child: <strong>{{ preview.skipped_duplicate_numbers || 0 }}</strong></p>
            <p>Students without guardians: <strong>{{ preview.skipped?.no_guardians || 0 }}</strong></p>
          </div>
          <p v-if="!preview.sufficient" class="text-sm text-amber-800">Shortfall: {{ preview.shortfall_credits }} credits. <button type="button" class="font-semibold underline" @click="showTopUp = true">Top up credits</button></p>
          <div v-for="(sample, index) in preview.samples || []" :key="index" class="border-t border-slate-100 pt-3">
            <p class="text-xs font-medium text-slate-500">{{ sample.student_name }} · {{ sample.parts }} SMS part(s) · {{ sample.guardian_destinations }} destination(s)</p>
            <p class="mt-1 whitespace-pre-wrap break-words text-sm leading-6">{{ sample.message }}</p>
          </div>
          <p class="text-xs text-slate-500">Representative messages from this school. Values and contacts are checked again before acceptance; a changed preview needs confirmation again.</p>
        </div>
        <label class="flex items-start gap-2 text-sm text-slate-700"><input id="fee-reminder-confirm" v-model="feeConfirmed" type="checkbox" :disabled="hasPending || !preview?.recipients" class="mt-1 accent-blue-600" />I confirm the personalized messages and total SMS credits shown above.</label>
      </section>
      <section v-if="!isFeeReminder" class="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <h3 class="text-sm font-semibold text-slate-900">Choose channels</h3>
        <label class="flex items-start gap-2 text-sm text-slate-700">
          <input v-model="sendAnnouncement" type="checkbox" :disabled="hasPending" class="mt-0.5 h-4 w-4 shrink-0 accent-blue-600" />
          <span>Publish an announcement</span>
        </label>
        <label class="flex items-start gap-2 text-sm text-slate-700">
          <input v-model="sendSms" type="checkbox" :disabled="hasPending" class="mt-0.5 h-4 w-4 shrink-0 accent-blue-600" />
          <span>Send SMS</span>
        </label>
        <p class="text-xs text-gray-500">Publish an announcement, send SMS, or choose both. Announcement push notifications are mobile-only.</p>
      </section>

      <section v-if="sendAnnouncement && !isFeeReminder" class="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <h3 class="text-sm font-semibold text-slate-900">Announcement</h3>
        <label class="block text-sm font-medium text-slate-700">
          Title
          <input v-model="form.title" :disabled="hasPending" maxlength="255" required class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal" placeholder="Announcement title" />
        </label>
        <label class="block text-sm font-medium text-slate-700">
          Message
          <textarea v-model="form.message" :disabled="hasPending" required class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal h-32" placeholder="Write the announcement" />
        </label>
        <label class="block text-sm font-medium text-slate-700">
          App audience
          <select v-model="form.announcementAudience" :disabled="hasPending" required class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
            <option value="students">Students</option>
            <option value="teachers">Teachers</option>
            <option value="parents">Parents</option>
            <option value="finance">Finance</option>
            <option value="all">All app users</option>
          </select>
        </label>
      </section>

      <section v-if="sendSms && !isFeeReminder" class="space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <h3 class="text-sm font-semibold text-slate-900">SMS</h3>
        <label class="block text-sm font-medium text-slate-700">
          SMS audience
          <select v-model="smsAudience" :disabled="hasPending" class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
            <option value="parents">Parents</option>
            <option value="teachers">Teachers</option>
            <option value="staff">Non-teaching staff</option>
            <option value="finance">Finance contacts</option>
            <option value="all">All supported contacts</option>
            <option value="direct">Direct phone numbers</option>
          </select>
        </label>

        <template v-if="smsAudience === 'parents'">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label class="block text-sm font-medium text-slate-700">
              Class (optional)
              <select v-model="filters.class_level" :disabled="hasPending" class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                <option value="">All classes</option>
                <option v-for="level in classLevels" :key="level.id" :value="String(level.id)">{{ level.name }}</option>
              </select>
            </label>
            <label class="block text-sm font-medium text-slate-700">
              Stream (optional)
              <select v-model="filters.stream" :disabled="hasPending" class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                <option value="">All streams</option>
                <option v-for="stream in streams" :key="stream.id" :value="String(stream.id)">{{ stream.name }}</option>
              </select>
            </label>
          </div>
          <label class="flex items-center gap-2 text-sm text-gray-700">
            <input v-model="filters.fees_unpaid" type="checkbox" :disabled="hasPending" class="mt-0.5 h-4 w-4 shrink-0 accent-blue-600" />
            Parents of students with an invoice balance due
          </label>
          <label v-if="filters.fees_unpaid" class="block text-sm font-medium text-slate-700">
            Term (optional)
            <select v-model="filters.term" :disabled="hasPending" class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
              <option value="">Any term</option>
              <option v-for="term in terms" :key="term.id" :value="String(term.id)">{{ term.name }}</option>
            </select>
          </label>
          <p class="text-xs text-gray-500">Includes parents with unpaid school invoices. Transport invoices are excluded.</p>
        </template>

        <template v-if="smsAudience === 'direct'">
          <label class="block text-sm font-medium text-slate-700">
            Kenyan phone numbers (one per line or comma separated)
            <textarea v-model="directPhones" :disabled="hasPending" class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal h-24" placeholder="0712345678" />
          </label>
          <label class="flex items-start gap-2 text-sm text-gray-700">
            <input v-model="consentConfirmed" type="checkbox" :disabled="hasPending" class="mt-1" />
            I confirm these contacts consented to receive this SMS.
          </label>
        </template>

        <label class="block text-sm font-medium text-slate-700">
          SMS text
          <textarea v-model="smsText" :disabled="hasPending" class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal h-28" placeholder="SMS text" />
        </label>

        <p v-if="sendAnnouncement && !combinedCompatible" role="alert" class="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          This SMS audience cannot be represented by the selected whole-role announcement. Send SMS only or choose matching audiences without class, stream or invoice filters.
        </p>

        <p v-if="previewLoading" class="text-sm text-gray-500">Updating preview...</p>
        <p v-else-if="previewError" class="text-sm text-red-600">{{ previewError }}</p>
        <div v-else-if="preview" class="grid gap-x-6 gap-y-2 border-t border-slate-200 pt-4 text-sm text-slate-700 sm:grid-cols-2">
          <p>Recipients: <strong>{{ preview.recipients }}</strong></p>
          <p>Skipped invalid numbers: <strong>{{ preview.skipped_invalid_numbers }}</strong></p>
          <p>Skipped duplicate numbers: <strong>{{ preview.skipped_duplicate_numbers }}</strong></p>
          <p>Skipped opted-out numbers: <strong>{{ preview.skipped_opted_out_numbers }}</strong></p>
          <p>Segments per SMS: <strong>{{ preview.parts_per_sms }}</strong></p>
          <p>Credits required: <strong>{{ preview.credits_needed }}</strong> credits</p>
          <p>School wallet balance: <strong>{{ preview.balance }}</strong> credits</p>
          <p>Balance after reservation: <strong :class="preview.sufficient ? '' : 'text-red-600'">{{ preview.balance_after }}</strong> credits</p>
          <p>Estimated shortfall: <strong>{{ preview.shortfall_credits }}</strong> credits (about KES {{ preview.shortfall_kes }})</p>
          <p class="text-gray-500">Sender ID: {{ preview.sender_id }}</p>
          <p class="pt-2 text-xs leading-5 text-slate-500 sm:col-span-2">Preview is an estimate. Recipients and credits are checked again when a new send is accepted.</p>
          <button v-if="!preview.sufficient" type="button" class="mt-2 justify-self-start rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700" @click="showTopUp = true">Top up credits</button>
        </div>
      </section>

      <button type="submit" :disabled="!canSubmit" class="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 sm:w-auto">
        {{ loading ? 'Submitting...' : hasPending ? 'Retry saved send' : submitLabel }}
      </button>
    </form>

    <p v-if="unresolvedPlaceholders && !hasPending" role="alert" class="text-sm text-red-700">{{ manualPlaceholderMessage }}</p>
    <SmsTopUpModal v-model="showTopUp" :suggested-amount="preview?.shortfall_kes || 0" @done="loadPreview" />
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import * as smsApi from '../../api/sms.js'
import * as promotionsApi from '../../api/promotions.js'
import * as configApi from '../../api/config.js'
import { listTerms } from '../../api/term.js'
import SmsTopUpModal from './Smstopupmodal.vue'
import { useAuthStore } from '@/stores/authStore.js'
import { getErrorMessage } from '@/utils/apiError.js'
import { clearPendingCompose, readPendingCompose, savePendingCompose } from '@/utils/composeRetry.js'
import { hasManualPlaceholders, manualPlaceholderMessage } from '@/utils/manualMessages.js'
import { useCommunicationScope } from '@/communication/useScope.js'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const current = useCommunicationScope('principal')
const user = auth.user || {}
const schoolId = user.school_id ?? user.school?.id ?? user.school
const userId = user.id

const form = reactive({ title: '', message: '', announcementAudience: 'parents' })
const composeMode = ref('manual')
const isFeeReminder = computed(() => composeMode.value === 'fee_balance_reminder')
const feeConfirmed = ref(false)
const sendAnnouncement = ref(true)
const sendSms = ref(false)
const smsAudience = ref('parents')
const smsText = ref('')
const smsEdited = ref(false)
const directPhones = ref('')
const consentConfirmed = ref(false)
const filters = reactive({ class_level: '', stream: '', fees_unpaid: false, term: '' })
const preview = ref(null)
const previewLoading = ref(false)
const previewError = ref('')
const optionsError = ref('')
const classLevels = ref([])
const streams = ref([])
const terms = ref([])
const loading = ref(false)
const successMessage = ref('')
const fcmMessage = ref('')
const acceptedResult = ref(null)
const errorMessage = ref('')
const showTopUp = ref(false)
const pendingCompose = ref(readPendingCompose(userId, schoolId))
let previewTimer = null
let previewRequestId = 0

const hasPending = computed(() => !!pendingCompose.value)
const activeFilters = computed(() => ({
  ...(filters.class_level ? { class_level: Number(filters.class_level) } : {}),
  ...(filters.stream ? { stream: Number(filters.stream) } : {}),
  ...(filters.fees_unpaid ? { fees_unpaid: true } : {}),
  ...(filters.fees_unpaid && filters.term ? { term: Number(filters.term) } : {}),
}))
const feeFilters = computed(() => ({
  ...(filters.class_level ? { class_level: Number(filters.class_level) } : {}),
  ...(filters.stream ? { stream: Number(filters.stream) } : {}),
  ...(filters.term ? { term: Number(filters.term) } : {}),
}))
const directNumberList = computed(() => directPhones.value.split(/[\n,]+/).map(value => value.trim()).filter(Boolean))
const combinedCompatible = computed(() => {
  if (!sendAnnouncement.value || !sendSms.value) return true
  if (smsAudience.value !== form.announcementAudience) return false
  if (['direct', 'staff', 'students'].includes(smsAudience.value)) return false
  return Object.keys(activeFilters.value).length === 0
})
const submitLabel = computed(() => {
  if (isFeeReminder.value) return 'Send personalized fee reminders'
  if (sendAnnouncement.value && sendSms.value) return 'Publish announcement and send SMS'
  if (sendSms.value) return 'Send SMS'
  return 'Publish announcement'
})
const canSubmit = computed(() => {
  if (loading.value) return false
  if (hasPending.value) return true
  if (isFeeReminder.value) return !!preview.value?.recipients && preview.value.sufficient && !previewLoading.value && feeConfirmed.value
  if (unresolvedPlaceholders.value) return false
  if (!sendAnnouncement.value && !sendSms.value) return false
  if (sendAnnouncement.value && (!form.title.trim() || !form.message.trim())) return false
  if (sendSms.value) {
    if (!smsText.value.trim() || !preview.value || previewLoading.value || !preview.value.sufficient || !preview.value.recipients) return false
    if (smsAudience.value === 'direct' && (!directNumberList.value.length || !consentConfirmed.value)) return false
  }
  return combinedCompatible.value
})
const unresolvedPlaceholders = computed(() => !isFeeReminder.value && hasManualPlaceholders(
  ...(sendAnnouncement.value ? [form.title, form.message] : []),
  ...(sendSms.value ? [smsText.value] : []),
))

function unwrapList(value) {
  const data = value?.data ?? value
  if (Array.isArray(data)) return data
  return data?.results || data?.data || []
}

async function loadOptions() {
  if (!current()) return
  try {
    const [levelsResponse, termResponse] = await Promise.all([
      promotionsApi.fetchClassLevels(),
      listTerms(),
    ])
    if (!current()) return
    classLevels.value = unwrapList(levelsResponse)
    terms.value = unwrapList(termResponse)
    await loadStreams()
  } catch {
    optionsError.value = 'Some audience options could not be loaded. The server will validate every selected filter.'
  }
}

async function loadStreams() {
  if (!current()) return
  try {
    const response = await configApi.fetchStreams(filters.class_level ? { class_level: filters.class_level } : {})
    if (!current()) return
    streams.value = unwrapList(response)
  } catch {
    streams.value = []
    optionsError.value = 'Streams could not be loaded. The server will validate the selected stream.'
  }
}

function buildSmsPayload() {
  if (isFeeReminder.value) return { template_type: 'fee_balance_reminder', filters: feeFilters.value }
  const payload = {
    message: smsText.value,
    target_audience: smsAudience.value,
    filters: activeFilters.value,
  }
  if (smsAudience.value === 'direct') {
    payload.phone_numbers = directNumberList.value
    payload.consent_confirmed = consentConfirmed.value
  }
  return payload
}

function currentPayload(requestId) {
  if (isFeeReminder.value) return { request_id: requestId, fee_reminder: { filters: feeFilters.value, consent_confirmed: feeConfirmed.value, quote_hash: preview.value?.quote_hash } }
  return {
    request_id: requestId,
    ...(sendAnnouncement.value ? {
      announcement: {
        title: form.title,
        message: form.message,
        target_audience: form.announcementAudience,
      },
    } : {}),
    ...(sendSms.value ? { sms: buildSmsPayload() } : {}),
  }
}

function newRequestId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, character => {
    const random = Math.floor(Math.random() * 16)
    return (character === 'x' ? random : (random & 0x3) | 0x8).toString(16)
  })
}

function invalidatePreview() {
  previewRequestId += 1
  clearTimeout(previewTimer)
  preview.value = null
  previewError.value = ''
  if (!isFeeReminder.value && (!sendSms.value || !smsText.value.trim())) {
    previewLoading.value = false
    return
  }
  previewLoading.value = true
  previewTimer = setTimeout(loadPreview, 450)
}

async function loadPreview() {
  if (!current() || (!isFeeReminder.value && (!sendSms.value || !smsText.value.trim()))) return
  if (!isFeeReminder.value && hasManualPlaceholders(smsText.value)) {
    preview.value = null
    previewLoading.value = false
    previewError.value = manualPlaceholderMessage
    return
  }
  const thisRequest = ++previewRequestId
  previewLoading.value = true
  previewError.value = ''
  try {
    const data = await smsApi.previewSms(buildSmsPayload())
    if (current() && thisRequest === previewRequestId) preview.value = data
  } catch (err) {
    if (thisRequest === previewRequestId) previewError.value = smsApi.errorText(err)
  } finally {
    if (thisRequest === previewRequestId) previewLoading.value = false
  }
}

function restorePending() {
  const payload = pendingCompose.value?.payload
  if (!payload) return
  if (payload.fee_reminder) {
    composeMode.value = 'fee_balance_reminder'
    feeConfirmed.value = !!payload.fee_reminder.consent_confirmed
    filters.class_level = payload.fee_reminder.filters?.class_level ? String(payload.fee_reminder.filters.class_level) : ''
    filters.stream = payload.fee_reminder.filters?.stream ? String(payload.fee_reminder.filters.stream) : ''
    filters.term = payload.fee_reminder.filters?.term ? String(payload.fee_reminder.filters.term) : ''
    return
  }
  sendAnnouncement.value = !!payload.announcement
  sendSms.value = !!payload.sms
  if (payload.announcement) {
    form.title = payload.announcement.title || ''
    form.message = payload.announcement.message || ''
    form.announcementAudience = payload.announcement.target_audience || 'parents'
  }
  if (payload.sms) {
    smsText.value = payload.sms.message || ''
    smsAudience.value = payload.sms.target_audience || 'parents'
    smsEdited.value = true
    directPhones.value = (payload.sms.phone_numbers || []).join('\n')
    consentConfirmed.value = !!payload.sms.consent_confirmed
    filters.class_level = payload.sms.filters?.class_level ? String(payload.sms.filters.class_level) : ''
    filters.stream = payload.sms.filters?.stream ? String(payload.sms.filters.stream) : ''
    filters.fees_unpaid = !!payload.sms.filters?.fees_unpaid
    filters.term = payload.sms.filters?.term ? String(payload.sms.filters.term) : ''
  }
}

function clearStoredPending() {
  clearPendingCompose(userId, schoolId)
  pendingCompose.value = null
}

function startNewSend() {
  clearStoredPending()
  composeMode.value = 'manual'
  feeConfirmed.value = false
  form.title = ''
  form.message = ''
  form.announcementAudience = 'parents'
  sendAnnouncement.value = true
  sendSms.value = false
  smsAudience.value = 'parents'
  smsText.value = ''
  smsEdited.value = false
  directPhones.value = ''
  consentConfirmed.value = false
  filters.class_level = ''
  filters.stream = ''
  filters.fees_unpaid = false
  filters.term = ''
  successMessage.value = ''
  fcmMessage.value = ''
  acceptedResult.value = null
  errorMessage.value = ''
  invalidatePreview()
}

function resetFormAfterAcceptance() {
  feeConfirmed.value = false
  form.title = ''
  form.message = ''
  form.announcementAudience = 'parents'
  sendAnnouncement.value = true
  sendSms.value = false
  smsAudience.value = 'parents'
  smsText.value = ''
  smsEdited.value = false
  directPhones.value = ''
  consentConfirmed.value = false
  filters.class_level = ''
  filters.stream = ''
  filters.fees_unpaid = false
  filters.term = ''
  invalidatePreview()
}

function openAnnouncement(id) { router.push({ name: 'PrincipalEventDetail', params: { id } }) }
function openCampaign(id) { router.push({ name: 'PrincipalSmsCampaignDetail', params: { id } }) }

async function submitCompose() {
  if (!current() || loading.value) return
  if (!pendingCompose.value && unresolvedPlaceholders.value) {
    errorMessage.value = manualPlaceholderMessage
    return
  }
  if (!pendingCompose.value && isFeeReminder.value && !canSubmit.value) return
  loading.value = true
  errorMessage.value = ''
  successMessage.value = ''

  let saved = pendingCompose.value
  if (!saved) {
    const payload = currentPayload(newRequestId())
    saved = { request_id: payload.request_id, payload }
    try {
      savePendingCompose(userId, schoolId, saved)
    } catch {
      errorMessage.value = 'The retry identity could not be saved in this browser, so the send was not submitted.'
      loading.value = false
      return
    }
    pendingCompose.value = saved
  }

  try {
    const result = await smsApi.composeCommunication(saved.payload)
    if (!current()) return
    clearStoredPending()
    acceptedResult.value = result
    if (['uncertain', 'submitting'].includes(result.fcm?.status)) {
      successMessage.value = 'The announcement was saved. Some mobile push outcomes are uncertain; do not create a replacement send. Any saved SMS campaign is available below.'
      fcmMessage.value = result.fcm.error || 'Review the saved announcement. Retrying this Compose action will only recover its result.'
    } else if (result.fcm?.status === 'not_submitted') {
      successMessage.value = 'The announcement was saved. Mobile push was not submitted; review the announcement to retry after correcting its configuration.'
      fcmMessage.value = result.fcm.error || ''
    } else if (result.fcm?.status === 'failed' || result.fcm?.status === 'partial') {
      successMessage.value = 'The compose action was accepted, but some mobile announcement notifications failed. The saved announcement and SMS result are available.'
      fcmMessage.value = result.fcm.error || 'Do not create a replacement send. The API has saved this operation result.'
    } else if (result.campaign) {
      successMessage.value = result.replayed
        ? `Recovered the saved send. SMS campaign ${result.campaign.id} has ${result.campaign.recipient_count} recipients.`
        : `Accepted. SMS campaign ${result.campaign.id} has ${result.campaign.recipient_count} recipients.`
    } else {
      successMessage.value = 'Announcement published.'
    }
    if (result.fcm?.status === 'pending') {
      fcmMessage.value = 'Mobile notification submission is pending. Retrying this compose action will not submit FCM again.'
    } else if (result.fcm?.status === 'no_devices') {
      fcmMessage.value = 'No active mobile app devices were found for the announcement audience.'
    }
    resetFormAfterAcceptance()
  } catch (err) {
    if (!current()) return
    if (err?.response?.data?.code === 'fee_preview_changed') {
      clearStoredPending()
      feeConfirmed.value = false
      errorMessage.value = 'The financial preview changed. Review the refreshed messages and confirm again.'
      await loadPreview()
      return
    }
    const status = err?.response?.status
    errorMessage.value = getErrorMessage(err, 'The send result is unknown. Retry the saved action to recover it.')
    if (status >= 400 && status < 500 && status !== 402 && status !== 409) {
      clearStoredPending()
      errorMessage.value += ' No compose action was accepted; correct the input and submit again.'
    } else if (status === 402) {
      errorMessage.value += ' Top up credits, then retry this same saved action.'
    } else if (status === 409) {
      errorMessage.value += ' The saved identifier conflicts with an earlier action. Use “Discard retry” only if you intend to start a separate send.'
    }
  } finally {
    loading.value = false
  }
}

watch(composeMode, () => { if (!hasPending.value) { feeConfirmed.value = false; invalidatePreview() } })
watch(feeFilters, () => { if (isFeeReminder.value && !hasPending.value) { feeConfirmed.value = false; invalidatePreview() } })

watch(() => form.message, (message) => {
  if (!smsEdited.value && !hasPending.value) smsText.value = message
})
watch(smsText, () => { if (!hasPending.value) invalidatePreview() })
watch([sendSms, smsAudience, () => filters.class_level, () => filters.stream, () => filters.fees_unpaid, () => filters.term, directPhones, consentConfirmed], () => {
  if (!hasPending.value) invalidatePreview()
})
watch(() => filters.class_level, async (value, previous) => {
  if (value !== previous) {
    if (!hasPending.value) filters.stream = ''
    await loadStreams()
  }
})
watch(() => form.announcementAudience, () => { if (!hasPending.value) invalidatePreview() })

function applyRequestedMode() {
  if (hasPending.value || loading.value) return
  const mode = route.query.mode
  sendAnnouncement.value = mode !== 'sms'
  sendSms.value = mode === 'sms' || mode === 'both'
}
watch(() => route.query.mode, applyRequestedMode)
onMounted(async () => {
  applyRequestedMode()
  restorePending()
  await loadOptions()
})
onBeforeUnmount(() => { previewRequestId += 1; clearTimeout(previewTimer) })
</script>

<style scoped>
.compose-page strong { font-variant-numeric: tabular-nums; }
.compose-page input[type="checkbox"] { accent-color: #2563eb; }
.compose-page textarea { resize: vertical; }
</style>
