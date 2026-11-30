<template>
  <nav aria-label="Submission pages" class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 p-4 text-sm text-slate-600">
    <span>{{ count }} submission{{ count === 1 ? '' : 's' }} · Page {{ page }} of {{ pages }}</span>
    <div class="flex gap-2">
      <button type="button" :disabled="busy || page <= 1" class="rounded-lg border px-3 py-2 disabled:opacity-40" @click="$emit('change', page - 1)">Previous</button>
      <button type="button" :disabled="busy || page >= pages" class="rounded-lg border px-3 py-2 disabled:opacity-40" @click="$emit('change', page + 1)">Next</button>
    </div>
  </nav>
</template>

<script setup>
import { computed } from 'vue'
const props = defineProps({ count: { type: Number, required: true }, page: { type: Number, required: true }, pageSize: { type: Number, default: 25 }, busy: Boolean })
defineEmits(['change'])
const pages = computed(() => Math.max(1, Math.ceil(props.count / props.pageSize)))
</script>
