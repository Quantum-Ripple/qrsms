<template>
  <details class="min-w-0 border-t border-slate-100 pt-3">
    <summary class="cursor-pointer text-sm font-medium text-blue-700">Review recipients ({{ preview.count }})</summary>
    <p class="mt-2 text-xs leading-5 text-slate-500">{{ personalized ? 'Each row is one child and destination phone.' : 'Each destination phone receives one message.' }}</p>
    <ul class="mt-2 divide-y divide-slate-100 text-sm">
      <li v-for="(row, index) in preview.results" :key="`${preview.page}-${index}`" class="min-w-0 space-y-1 py-3">
        <p class="break-words font-medium text-slate-700">{{ row.names?.join(', ') || 'Direct number' }} · {{ row.phone }}</p>
        <p v-if="row.students?.length" class="break-words text-xs text-slate-500">{{ row.students.join(', ') }}</p>
        <p v-if="row.message" class="whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">{{ row.message }}</p>
        <p v-if="row.parts" class="text-xs text-slate-500">{{ row.parts }} SMS part(s)</p>
      </li>
    </ul>
    <div v-if="preview.pages > 1" class="flex flex-wrap items-center justify-end gap-3 text-xs">
      <button type="button" :disabled="disabled || preview.page <= 1" class="rounded border border-slate-300 px-3 py-2 disabled:opacity-40" @click="$emit('page', preview.page - 1)">Previous recipients</button>
      <span>Page {{ preview.page }} of {{ preview.pages }}</span>
      <button type="button" :disabled="disabled || preview.page >= preview.pages" class="rounded border border-slate-300 px-3 py-2 disabled:opacity-40" @click="$emit('page', preview.page + 1)">Next recipients</button>
    </div>
  </details>
</template>
<script setup>
defineProps({ preview: { type: Object, required: true }, personalized: Boolean, disabled: Boolean })
defineEmits(['page'])
</script>
