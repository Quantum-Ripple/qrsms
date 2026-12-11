<template>
  <section class="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-5" aria-labelledby="message-templates-heading">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 id="message-templates-heading" class="text-base font-semibold text-slate-900">Message templates</h2>
      </div>
      <span v-if="selected" class="rounded px-2 py-1 text-xs font-medium" :class="selected.delivery_connected ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-600'">
        {{ selected.delivery_connected ? selected.message_type === 'fee_balance_reminder' ? 'Manual via Compose' : 'Connected' : 'Preview only' }}
      </span>
    </div>

    <p v-if="loading" role="status" class="mt-4 text-sm text-slate-500">Loading message templates…</p>
    <div v-if="loadError" role="alert" class="mt-4 text-sm text-red-700">{{ loadError }} <button type="button" class="font-semibold underline" @click="loadCatalogue">Try again</button></div>

    <div v-if="catalogue.length" class="mt-5 space-y-4">
      <div class="max-w-sm">
        <label class="block min-w-0">
          <span class="text-sm font-medium text-slate-700">Message type</span>
          <select id="communication-template-type" v-model="selectedType" :disabled="saving || switching" class="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 disabled:opacity-50">
            <option v-for="item in catalogue" :key="item.message_type" :value="item.message_type">{{ item.label }}{{ isDirty(item.message_type) ? ' · unsaved' : '' }}</option>
          </select>
        </label>
      </div>

      <p v-if="switching" role="status" class="text-sm text-slate-500">Loading saved wording…</p>
      <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>
      <p v-if="notice" role="status" class="text-sm text-green-800">{{ notice }}</p>

      <div class="grid min-w-0 gap-5 xl:grid-cols-2">
        <div class="min-w-0 space-y-3">
          <label class="block">
            <span class="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-slate-700">
              Message
              <span class="text-xs font-normal text-slate-500">{{ dirty ? 'Unsaved changes' : selected?.is_custom ? 'School template' : 'Default wording' }}</span>
            </span>
            <textarea id="communication-template-message" ref="messageInput" v-model="body" rows="4" :maxlength="selected?.max_length || 1000" :disabled="saving || switching" :aria-invalid="Boolean(previewError)" aria-describedby="template-variables template-preview-note"
              class="mt-1.5 w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm leading-6 text-slate-800 disabled:opacity-50" />
          </label>

          <div id="template-variables" class="flex flex-wrap items-center gap-2 text-xs">
            <span class="mr-1 text-slate-500">Insert</span>
            <button v-for="variable in selected?.variables || []" :key="variable.name" type="button" :disabled="saving || switching" :title="variable.description + (variable.required ? ' Required.' : '')"
              class="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
              @mousedown.prevent @click="insertVariable(variable.name)">{{ variable.name }}<span v-if="variable.required" class="ml-0.5 text-slate-400" aria-hidden="true">*</span></button>
            <span class="text-slate-400">* required</span>
          </div>
        </div>

        <div class="min-w-0 border-t border-slate-100 pt-4 xl:border-l xl:border-t-0 xl:pl-5 xl:pt-0">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-medium text-slate-800">Preview</h3>
            <span class="text-xs text-slate-500">Sample data</span>
          </div>
          <p v-if="previewLoading" role="status" class="mt-2 text-sm text-slate-500">Updating preview…</p>
          <p v-else-if="previewError" role="alert" class="mt-2 text-sm text-red-700">{{ previewError }}</p>
          <p v-else-if="preview" class="mt-2 whitespace-pre-wrap break-words rounded border border-slate-100 bg-slate-50 px-3 py-3 text-sm leading-6 text-slate-700">{{ preview.message }}</p>
          <div class="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs tabular-nums text-slate-600">
            <span>Characters: <strong class="font-semibold">{{ preview && !previewError && !previewLoading ? preview.characters : '—' }}</strong></span>
            <span>SMS parts (est.): <strong class="font-semibold">{{ preview && !previewError && !previewLoading ? preview.sms_parts : '—' }}</strong></span>
          </div>
        </div>
      </div>

      <details class="text-xs text-slate-500">
        <summary class="w-fit cursor-pointer font-medium text-slate-600">Template help</summary>
        <div class="mt-2 space-y-2 leading-5">
          <p>Saved wording applies to future messages. Drafts are kept when you switch message types.</p>
          <p v-if="selected?.delivery_note">{{ selected.delivery_note }}</p>
          <p v-if="selected?.variables.some(variable => variable.name === 'balance')">Balance: {{ selected.variables.find(variable => variable.name === 'balance').description }}</p>
          <p id="template-preview-note">The preview uses sample data. Actual SMS length varies with recipient details and text encoding.</p>
        </div>
      </details>

      <div class="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
        <button type="button" :disabled="!canSave" class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50" @click="save">{{ saving ? 'Saving…' : 'Save template' }}</button>
        <button type="button" :disabled="saving || switching || (!dirty && !selected?.is_custom)" class="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50" @click="restore">Restore default</button>
        <span v-if="anyDirty" class="text-xs text-slate-500">Unsaved changes</span>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import api from '@/api/axios'
import { useCommunicationScope } from './useScope.js'

const current = useCommunicationScope('principal')
const catalogue = ref([])
const drafts = reactive({})
const selectedType = ref('payment_received')
const selected = computed(() => catalogue.value.find(item => item.message_type === selectedType.value))
const body = computed({ get: () => drafts[selectedType.value] ?? '', set: value => {
  drafts[selectedType.value] = value
  notice.value = error.value = ''
} })
const isDirty = type => Object.hasOwn(drafts, type) && drafts[type] !== catalogue.value.find(item => item.message_type === type)?.body
const dirty = computed(() => isDirty(selectedType.value))
const anyDirty = computed(() => catalogue.value.some(item => isDirty(item.message_type)))
const loading = ref(true)
const switching = ref(false)
const saving = ref(false)
const loadError = ref('')
const error = ref('')
const notice = ref('')
const preview = ref(null)
const previewError = ref('')
const previewLoading = ref(false)
const messageInput = ref(null)
const canSave = computed(() => dirty.value && !saving.value && !switching.value && !previewLoading.value && !previewError.value && !!preview.value)
let timer = null
let previewVersion = 0
let loadVersion = 0

const path = type => `communication-templates/${type}/`
function errorText(err) {
  const data = err?.response?.data
  if (typeof data?.detail === 'string') return data.detail
  const first = data && Object.values(data)[0]
  return Array.isArray(first) ? first.join(' ') : (typeof first === 'string' ? first : 'The template request could not be completed.')
}
function usePreview(item) {
  preview.value = item?.preview || null
  previewError.value = item?.validation_error || ''
  previewLoading.value = false
}
function replaceSaved(item) {
  const index = catalogue.value.findIndex(row => row.message_type === item.message_type)
  if (index >= 0) catalogue.value[index] = item
}
async function loadCatalogue() {
  if (!current()) return
  const version = ++loadVersion
  loading.value = true
  loadError.value = ''
  try {
    const { data } = await api.get('communication-templates/')
    if (!current() || version !== loadVersion) return
    catalogue.value = data.results || []
    for (const item of catalogue.value) if (!Object.hasOwn(drafts, item.message_type)) drafts[item.message_type] = item.body
    usePreview(selected.value)
    if (dirty.value) queuePreview()
  } catch (err) {
    if (current() && version === loadVersion) loadError.value = errorText(err)
  } finally {
    if (current() && version === loadVersion) loading.value = false
  }
}
async function loadSelected(type) {
  if (!current() || !catalogue.value.length) return
  const version = ++loadVersion
  switching.value = true
  notice.value = error.value = ''
  preview.value = null
  previewError.value = ''
  previewVersion += 1
  clearTimeout(timer)
  try {
    const previous = catalogue.value.find(item => item.message_type === type)
    const preserveDraft = isDirty(type)
    const { data } = await api.get(path(type))
    if (!current() || version !== loadVersion || type !== selectedType.value) return
    replaceSaved(data)
    if (!preserveDraft || drafts[type] === previous?.body) drafts[type] = data.body
    usePreview(data)
  } catch (err) {
    if (current() && version === loadVersion) { error.value = errorText(err); previewError.value = 'Saved wording could not be loaded.' }
  } finally {
    if (current() && version === loadVersion) {
      switching.value = false
      if (isDirty(type) && !error.value) queuePreview()
    }
  }
}
function queuePreview() {
  clearTimeout(timer)
  const version = ++previewVersion
  if (!current() || !selected.value || switching.value) return
  if (!dirty.value) { usePreview(selected.value); return }
  const type = selectedType.value
  const text = body.value
  preview.value = null
  previewError.value = ''
  previewLoading.value = true
  timer = setTimeout(async () => {
    if (!current()) return
    try {
      const { data } = await api.post(path(type) + 'preview/', { body: text })
      if (current() && version === previewVersion && type === selectedType.value && text === body.value) preview.value = data
    } catch (err) {
      if (current() && version === previewVersion) previewError.value = errorText(err)
    } finally {
      if (current() && version === previewVersion) previewLoading.value = false
    }
  }, 300)
}
async function persist(method) {
  if (!current() || saving.value || switching.value) return
  const type = selectedType.value
  saving.value = true
  error.value = notice.value = ''
  clearTimeout(timer)
  previewVersion += 1
  previewLoading.value = false
  try {
    const { data } = method === 'delete' ? await api.delete(path(type)) : await api.put(path(type), { body: body.value })
    if (!current() || type !== selectedType.value) return
    replaceSaved(data)
    drafts[type] = data.body
    usePreview(data)
    notice.value = method === 'delete' ? 'Default wording restored.' : 'Template saved for this school.'
  } catch (err) {
    if (current()) error.value = errorText(err)
  } finally {
    if (current()) saving.value = false
  }
}
function save() { if (canSave.value) return persist('put') }
function restore() { return persist('delete') }
async function insertVariable(name) {
  if (!current() || saving.value || switching.value) return
  const input = messageInput.value
  const start = input?.selectionStart ?? body.value.length
  const end = input?.selectionEnd ?? start
  const token = `{{${name}}}`
  body.value = body.value.slice(0, start) + token + body.value.slice(end)
  await nextTick()
  input?.focus?.()
  input?.setSelectionRange?.(start + token.length, start + token.length)
}
watch(selectedType, loadSelected)
watch(body, queuePreview)
onMounted(loadCatalogue)
onBeforeUnmount(() => { clearTimeout(timer); previewVersion += 1; loadVersion += 1 })
</script>
