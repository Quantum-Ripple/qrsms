<template>
  <section aria-label="Grades and streams" class="space-y-4">
    <div class="portal-toolbar items-center justify-between">
      <div><h2 class="font-semibold text-gray-900">Grades &amp; Streams</h2><p class="text-sm text-gray-500">School-wide grades and their streams.</p></div>
      <button class="bg-blue-600 text-white rounded px-3 py-2 text-sm" @click="gradeOpen = true">Add grade</button>
    </div>
    <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>
    <p v-if="isPending" role="status" class="text-sm text-gray-500">Loading grades and streams…</p>
    <div v-else-if="isError" role="alert" class="text-sm text-red-700">Grades and streams could not be loaded. <button class="underline" @click="refetch()">Retry</button></div>
    <p v-else-if="!grades.length" class="text-sm text-gray-500">No grades have been configured.</p>
    <div v-else class="grades-grid">
      <article v-for="grade in grades" :key="grade.id" class="grade-tile border border-gray-200 bg-white rounded-lg p-4 space-y-3">
        <div class="flex flex-wrap justify-between gap-2 items-center"><h3 class="font-medium break-words">{{ grade.name }}</h3>
          <button :disabled="!!busy" class="text-sm text-red-600 disabled:opacity-50" @click="removeGrade(grade)">Delete grade</button></div>
        <p v-if="!grade.streams?.length" class="text-sm text-gray-500">No streams configured.</p>
        <div v-for="stream in grade.streams" :key="stream.id" class="flex justify-between gap-3 bg-gray-50 px-3 py-2 rounded text-sm">
          <span class="min-w-0 break-words">{{ stream.name }}</span><button :disabled="!!busy" class="text-red-600 shrink-0 disabled:opacity-50" @click="removeStream(stream)">Delete</button>
        </div>
        <form class="flex gap-2" @submit.prevent="addStream(grade.id)">
          <label :for="`stream-${grade.id}`" class="sr-only">New stream for {{ grade.name }}</label>
          <input :id="`stream-${grade.id}`" v-model="streamInputs[grade.id]" class="border rounded px-3 py-2 min-w-0 w-full text-sm" placeholder="New stream" required maxlength="50" :disabled="!!busy" />
          <button :disabled="!!busy" class="bg-blue-600 text-white rounded px-3 py-2 text-sm disabled:opacity-50">{{ busy === `stream-${grade.id}` ? 'Adding…' : 'Add' }}</button>
        </form>
      </article>
    </div>
    <AcademicDialog :open="gradeOpen" title="Add grade" :busy="!!busy" @close="gradeOpen = false">
      <form class="space-y-4" @submit.prevent="addGrade">
        <div><label for="grade-name" class="block text-sm font-medium mb-1">Grade name</label><input id="grade-name" v-model="gradeName" required maxlength="50" class="border rounded px-3 py-2 w-full" :disabled="!!busy" /></div>
        <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>
        <div class="flex flex-wrap justify-end gap-2"><button type="button" :disabled="!!busy" class="border rounded px-3 py-2 text-sm" @click="gradeOpen = false">Cancel</button><button :disabled="!!busy" class="bg-blue-600 text-white rounded px-3 py-2 text-sm">{{ busy ? 'Saving…' : 'Save grade' }}</button></div>
      </form>
    </AcademicDialog>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { academicIdentity } from '@/stores/academicContextStore'
import { useAuthStore } from '@/stores/authStore'
import AcademicDialog from '@/components/AcademicDialog.vue'
import { fetchConfigurations, createClassLevel, createStream, deleteClassLevel, deleteStream } from '../../api/config'
import { configurationError } from '../../api/academicConfiguration'
const auth = useAuthStore(), client = useQueryClient()
const identity = computed(() => academicIdentity(auth.user))
const key = computed(() => ['configurations', identity.value])
const { data, isPending, isError, refetch } = useQuery({ queryKey: key, enabled: computed(() => !!identity.value),
  queryFn: async () => (await fetchConfigurations()).data, staleTime: 600000 })
const grades = computed(() => data.value || [])
const gradeOpen = ref(false), gradeName = ref(''), streamInputs = ref({}), busy = ref(''), error = ref('')
watch(identity, () => { gradeOpen.value = false; gradeName.value = ''; streamInputs.value = {}; busy.value = ''; error.value = '' })
async function mutate(name, operation, success = () => {}) {
  if (busy.value) return
  const scope = identity.value, queryKey = [...key.value]
  busy.value = name; error.value = ''
  try {
    await operation()
    if (scope !== identity.value) return
    success(); await client.invalidateQueries({ queryKey })
  } catch (e) { if (scope === identity.value) error.value = configurationError(e) }
  finally { if (scope === identity.value) busy.value = '' }
}
function addGrade() {
  if (!gradeName.value.trim()) return
  return mutate('grade', () => createClassLevel({ name: gradeName.value.trim() }), () => { gradeOpen.value = false; gradeName.value = '' })
}
function addStream(id) {
  const name = streamInputs.value[id]?.trim()
  if (name) return mutate(`stream-${id}`, () => createStream({ class_level: id, name }), () => { streamInputs.value[id] = '' })
}
function removeGrade(grade) {
  if (confirm(`Delete ${grade.name} and its unused streams? Referenced school records are protected.`)) return mutate(`grade-${grade.id}`, () => deleteClassLevel(grade.id))
}
function removeStream(stream) {
  if (confirm(`Delete stream ${stream.name}? Referenced school records are protected.`)) return mutate(`delete-stream-${stream.id}`, () => deleteStream(stream.id))
}
</script>
<style scoped>
.grades-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; }
.grade-tile { min-width: 0; border-color: #e2e8f0; }
.grade-tile h3 { color: #334155; font-weight: 600; }
@container workspace (min-width: 48rem) { .grades-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
