<template>
  <div v-if="open" class="portal-dialog-overlay fixed inset-0 bg-black/40 flex items-center justify-center" @mousedown.self="close" @keydown="keydown">
    <section ref="dialog" role="dialog" aria-modal="true" :aria-labelledby="titleId" tabindex="-1"
      class="portal-dialog w-full max-w-lg bg-white rounded-lg p-5 shadow-lg text-gray-800">
      <div class="flex items-start justify-between gap-3 mb-4">
        <h2 :id="titleId" class="text-lg font-semibold">{{ title }}</h2>
        <button type="button" :disabled="busy" aria-label="Close dialog" class="px-2 text-gray-500 disabled:opacity-50" @click="close">✕</button>
      </div>
      <slot />
    </section>
  </div>
</template>

<script setup>
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
const props = defineProps({ open: Boolean, title: String, busy: Boolean })
const emit = defineEmits(['close'])
const dialog = ref(null)
const titleId = useId()
let previousFocus
const focusable = () => [...(dialog.value?.querySelectorAll('button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]') || [])]
function close() { if (!props.busy) emit('close') }
function keydown(event) {
  if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close() }
  if (event.key !== 'Tab') return
  const items = focusable(), first = items[0], last = items.at(-1)
  if (!first) { event.preventDefault(); dialog.value?.focus(); return }
  if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.value)) { event.preventDefault(); last.focus() }
  else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.value)) { event.preventDefault(); first.focus() }
}
function restore() { if (previousFocus?.isConnected) previousFocus.focus() }
watch(() => props.open, async open => {
  if (open) { previousFocus = document.activeElement; await nextTick(); dialog.value?.focus() }
  else restore()
}, { immediate: true })
// Disabling the submitted button can move browser focus to the document body.
// Return it to the dialog after the request so Escape and Tab remain usable.
watch(() => props.busy, async busy => {
  if (busy || !props.open) return
  await nextTick()
  if (!dialog.value?.contains(document.activeElement)) dialog.value?.focus()
})
onBeforeUnmount(restore)
</script>
