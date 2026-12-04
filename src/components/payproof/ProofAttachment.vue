<template>
  <section class="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-4">
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h3 class="font-semibold">Uploaded evidence</h3>
      <a v-if="url" :href="url" :download="filename" class="rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-700">Download attachment</a>
    </div>
    <p v-if="loading" role="status" class="py-10 text-center text-sm text-slate-500">Loading secure attachment…</p>
    <div v-else-if="error" role="alert" class="rounded-lg bg-red-50 p-3 text-sm text-red-800">
      <p>{{ error }}</p><button type="button" class="mt-2 font-semibold underline" @click="load">Retry attachment</button>
    </div>
    <img v-else-if="url && type.startsWith('image/')" :src="url" alt="Uploaded proof of payment" class="mx-auto max-h-[650px] max-w-full rounded-lg object-contain" />
    <template v-else-if="url && type === 'application/pdf'">
      <iframe :src="url" title="Payment proof PDF" class="h-[520px] w-full rounded-lg bg-white" />
      <p class="mt-2 text-xs text-slate-500">If the PDF does not display on your device, use Download attachment.</p>
    </template>
    <p v-else-if="url" class="text-sm text-slate-600">Preview unavailable. Download the attachment to view it.</p>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { getPaymentProofAttachment } from '../../api/payproof'
import { getErrorMessage } from '../../utils/apiError'
const props = defineProps({ id: { type: [Number, String], required: true } })
const loading = ref(false)
const error = ref('')
const url = ref('')
const type = ref('')
let sequence = 0
const filename = computed(() => `payment-proof-${props.id}.${({ 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' })[type.value] || 'bin'}`)
function cleanup() { if (url.value) URL.revokeObjectURL(url.value); url.value = '' }
async function load() {
  const request = ++sequence
  cleanup()
  loading.value = true
  error.value = ''
  try {
    const blob = await getPaymentProofAttachment(props.id)
    if (request !== sequence) return
    type.value = blob.type.split(';')[0].toLowerCase()
    url.value = URL.createObjectURL(blob)
  } catch (err) {
    if (request === sequence) error.value = getErrorMessage(err, 'Could not load the attachment. Please try again.')
  } finally { if (request === sequence) loading.value = false }
}
watch(() => props.id, load, { immediate: true })
onBeforeUnmount(() => { sequence++; cleanup() })
</script>
