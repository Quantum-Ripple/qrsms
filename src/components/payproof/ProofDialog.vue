<template>
  <Teleport to="body">
    <dialog ref="dialog" :aria-labelledby="titleId" class="proof-dialog m-auto max-h-[92dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl" :class="wide ? 'max-w-6xl' : 'max-w-lg'" @cancel.prevent="close" @click="backdrop">
      <header class="flex items-center justify-between gap-4 border-b border-slate-200 p-4 sm:px-6">
        <h2 :id="titleId" class="text-lg font-bold">{{ title }}</h2>
        <button type="button" class="rounded-lg px-3 py-2 text-sm hover:bg-slate-100 disabled:opacity-50" :disabled="busy" aria-label="Close dialog" @click="close">Close</button>
      </header>
      <div class="p-4 sm:p-6"><slot /></div>
    </dialog>
  </Teleport>
</template>

<script setup>
import { onMounted, onBeforeUnmount, ref, useId } from 'vue'
const props = defineProps({ title: { type: String, required: true }, busy: Boolean, wide: Boolean })
const emit = defineEmits(['close'])
const dialog = ref(null)
const titleId = useId()
function close() { if (!props.busy) emit('close') }
function backdrop(event) {
  if (event.target !== dialog.value) return
  const rect = dialog.value.getBoundingClientRect()
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close()
}
onMounted(() => dialog.value.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>

<style scoped>
.proof-dialog::backdrop { background: rgb(15 23 42 / 55%); }
</style>
