<template>
  <section aria-label="Academic years and terms" class="space-y-4">
    <div class="official-period flex flex-wrap items-center justify-between gap-3">
      <div class="period-label min-w-0"><p class="period-eyebrow">Official period</p><p class="period-value break-words" data-testid="official-period">{{ ctx.loaded ? ctx.officialLabel : ctx.loading ? 'Loading official period…' : 'Academic period unavailable' }}</p><p v-if="ctx.error && ctx.loaded" class="text-xs text-amber-800">Last loaded period; refresh to verify.</p></div>
      <button class="period-change bg-blue-600 text-white rounded text-sm disabled:opacity-50" :disabled="ctx.loading || !!ctx.error || !ctx.loaded" @click="openPeriod">Change official period</button>
    </div>
    <div v-if="ctx.error" role="alert" class="text-sm text-red-700">{{ ctx.error }} <button class="underline" :disabled="ctx.loading" @click="refresh">Retry</button></div>
    <p v-if="ctx.officialPeriod?.status === 'inconsistent'" role="alert" class="text-sm text-amber-800">Current year and term flags conflict. Review the configuration and explicitly confirm the intended official period.</p>
    <p v-if="!ctx.loaded && ctx.loading" role="status" class="text-sm text-gray-500">Loading academic configuration…</p>
    <p v-if="message" role="status" class="text-sm text-green-800">{{ message }}</p>
    <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>

    <div v-if="ctx.loaded" class="academic-management border border-gray-200 bg-white rounded-lg min-w-0">
      <aside class="year-navigation min-w-0 p-4 border-b border-gray-200" aria-label="Academic years" aria-describedby="year-navigation-help">
        <div class="flex items-center justify-between gap-3 mb-3"><h2 class="rail-heading">Years</h2><button class="add-year text-sm text-blue-700 whitespace-nowrap" @click="openEditor('academic-years')">Add year</button></div>
        <label for="year-search" class="sr-only">Find academic year</label><input v-if="ctx.availableYears.length > 7" id="year-search" v-model="yearSearch" placeholder="Find year" class="border rounded px-3 py-2 w-full text-sm mb-2" />
        <p v-if="!ctx.availableYears.length" class="text-sm text-gray-500">No academic years yet. Add a year to begin.</p>
        <div class="year-list space-y-1 max-h-96 overflow-y-auto">
          <button v-for="year in filteredYears" :key="year.id" type="button" :aria-pressed="year.id === managedYearId" :title="`${formatDate(year.start_date)} – ${formatDate(year.end_date)}`" class="year-option w-full text-left text-sm"
            :class="year.id === managedYearId ? 'year-option-selected' : 'text-gray-700 hover:bg-gray-50'" @click="managedYearId = year.id">
            <span class="year-option-label"><strong class="break-words min-w-0">{{ year.year }}</strong><span class="year-status">{{ yearStatus(year) }}</span></span>
            <span v-if="year.configuration_warnings?.length" class="block text-xs text-amber-800 mt-1">Dates need attention</span>
          </button>
        </div>
        <p id="year-navigation-help" class="sr-only">Choose a year to manage. Selecting it does not change the official period.</p>
      </aside>

      <div v-if="selectedYear" class="min-w-0 divide-y divide-gray-200" data-testid="year-details">
        <header class="year-detail-heading p-4 space-y-2">
          <div class="flex flex-wrap items-start justify-between gap-3"><div class="min-w-0"><h2 class="year-title font-semibold break-words">{{ selectedYear.year }}</h2><p class="text-sm text-gray-500">{{ formatDate(selectedYear.start_date) }} – {{ formatDate(selectedYear.end_date) }}</p></div><div class="flex items-center gap-2 text-sm"><button class="quiet-action text-blue-700" @click="openEditor('academic-years', selectedYear)">Edit year</button><button class="configuration-icon text-gray-400 hover:text-red-700" title="Delete year" @click="openDelete('academic-years', selectedYear)"><span class="sr-only">Delete year</span><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5" /></svg></button></div></div>
          <p v-for="warning in selectedYear.configuration_warnings" :key="warning" class="text-sm text-amber-800">{{ warning }}</p>
        </header>
        <section class="p-4 space-y-3" aria-label="Terms for selected academic year">
          <div class="flex flex-wrap items-center justify-between gap-2"><h3 class="font-semibold text-sm">Academic terms</h3><button class="add-term bg-blue-600 text-white rounded text-sm" @click="openEditor('terms')">Add term</button></div>
          <p v-if="!selectedYear.terms.length" class="text-sm text-gray-500">No terms configured for {{ selectedYear.year }}.</p>
          <div v-else class="portal-table-scroll" tabindex="0" aria-label="Academic terms table">
            <table class="terms-table w-full text-left text-sm"><thead class="text-xs text-gray-500"><tr><th class="px-2 py-2 font-medium">Term</th><th class="px-2 py-2 font-medium whitespace-nowrap">Start / end</th><th class="px-2 py-2 font-medium text-right">Actions</th></tr></thead>
              <tbody class="divide-y divide-gray-100"><tr v-for="term in selectedYear.terms" :key="term.id"><td class="px-2 py-3"><span class="font-medium break-words">{{ term.name }}</span><span v-if="term.id === ctx.currentTermId" class="current-term" aria-label="Official current term">Current</span><span v-for="warning in term.configuration_warnings" :key="warning" class="block text-xs text-amber-800 mt-1 max-w-72">{{ warning }}</span></td><td class="term-dates px-2 py-3 whitespace-nowrap"><span><span class="sr-only">Start: </span>{{ formatDate(term.start_date) }}</span><span class="text-gray-500"><span class="sr-only">End: </span>{{ formatDate(term.end_date) }}</span></td><td class="px-2 py-3"><div class="flex items-center justify-end gap-2"><button class="quiet-action text-blue-700" :aria-label="`Edit ${term.name}`" @click="openEditor('terms', term)">Edit</button><button class="configuration-icon text-gray-400 hover:text-red-700" :title="`Delete ${term.name}`" :aria-label="`Delete ${term.name}`" @click="openDelete('terms', term)"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5" /></svg></button></div></td></tr></tbody>
            </table>
          </div>
        </section>
        <section class="p-4 space-y-3" aria-label="Academic structure">
          <div class="flex flex-wrap justify-between items-center gap-2"><h3 class="font-semibold text-sm">Classes</h3><button class="text-sm text-blue-700 disabled:opacity-50" :disabled="ctx.availableYears.length < 2" @click="copyOpen = true">Copy from another year</button></div>
          <p v-if="structurePending" role="status" class="text-sm text-gray-500">Loading classes…</p>
          <div v-else-if="structureError" role="alert" class="text-sm text-red-700">Classes could not be loaded. <button class="underline" @click="refetchStructure()">Retry</button></div>
          <p v-else-if="!classes.length" class="text-sm text-gray-500">No classes have been generated for this year.</p>
          <details v-else class="class-details"><summary class="text-sm text-gray-600 cursor-pointer">View {{ classes.length }} class{{ classes.length === 1 ? '' : 'es' }}</summary><ul class="grid sm:grid-cols-2 gap-x-4 gap-y-1 max-h-48 overflow-y-auto text-sm text-gray-700 mt-2"><li v-for="item in classes" :key="item.id" class="py-1 break-words">{{ item.class_level_name }} {{ item.stream_name }}</li></ul></details>
          <RouterLink :to="{ name: 'Promotions' }" class="inline-flex items-center gap-1 text-sm text-blue-700">Open Promotions <span aria-hidden="true">→</span></RouterLink>
        </section>
      </div>
      <p v-else class="p-4 text-sm text-gray-500">Select or add an academic year to view its details.</p>
    </div>

    <ConfigurationEditor :record="editor" :scope="identity" @close="editor = null" @saved="saved" />
    <OfficialPeriodDialog :open="periodOpen" :scope="identity" @close="periodOpen = false" @saved="periodSaved" />
    <StructureCopyDialog :open="copyOpen" :target="selectedYear" :years="ctx.availableYears" :scope="identity" @close="copyOpen = false" @copied="copied" />
    <AcademicDialog :open="!!deletion" title="Delete unused configuration" :busy="deleteSaving" @close="deletion = null">
      <div v-if="deletion" class="space-y-4 text-sm"><p>Delete <strong>{{ deletion.label }}</strong>?</p><p v-if="deleteLoading" role="status">Checking dependencies…</p><p v-if="deleteError" role="alert" class="text-red-700">{{ deleteError }}</p>
        <template v-if="deleteUsage"><p v-if="!deleteUsage.can_delete" class="text-amber-800">This record is in use and cannot be deleted. Its historical information will be retained.</p><p v-else>This unused record will be removed. If it is official, no replacement period is chosen.</p><ul class="text-xs text-gray-600 space-y-1"><li v-for="(usage, key) in deleteUsage.usage" :key="key">{{ usageLabel(key) }}: {{ usage.count }}</li></ul></template>
        <div class="flex flex-wrap justify-end gap-2"><button :disabled="deleteSaving" class="border rounded px-3 py-2" @click="deletion = null">Cancel</button><button v-if="deleteUsage?.can_delete" :disabled="deleteSaving" class="bg-red-600 text-white rounded px-3 py-2 disabled:opacity-50" @click="submitDelete">{{ deleteSaving ? 'Deleting…' : 'Delete' }}</button></div>
      </div>
    </AcademicDialog>
  </section>
</template>
<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { academicIdentity, useAcademicContextStore } from '@/stores/academicContextStore'
import { useAuthStore } from '@/stores/authStore'
import AcademicDialog from '@/components/AcademicDialog.vue'
import ConfigurationEditor from './ConfigurationEditor.vue'
import OfficialPeriodDialog from './OfficialPeriodDialog.vue'
import StructureCopyDialog from './StructureCopyDialog.vue'
import { fetchClassInstances } from '../../api/promotions'
import { getUsage, removeConfiguration, configurationError, usageLabel } from '../../api/academicConfiguration'
const ctx = useAcademicContextStore(), auth = useAuthStore(), client = useQueryClient()
const identity = computed(() => academicIdentity(auth.user))
const managedYearId = ref(null), yearSearch = ref(''), message = ref(''), error = ref('')
const selectedYear = computed(() => ctx.availableYears.find(y => y.id === managedYearId.value))
const filteredYears = computed(() => ctx.availableYears.filter(y => String(y.year).toLowerCase().includes(yearSearch.value.toLowerCase())))
const structureKey = computed(() => ['academic-structure', identity.value, managedYearId.value])
const { data: structure, isPending: structurePending, isError: structureError, refetch: refetchStructure } = useQuery({
  queryKey: structureKey, enabled: computed(() => !!identity.value && !!selectedYear.value),
  queryFn: () => fetchClassInstances({ academic_year: managedYearId.value }), staleTime: 60000,
})
const classes = computed(() => structure.value || [])
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
function formatDate(value) {
  if (!value) return 'Not set'
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime()) ? value : dateFormat.format(date)
}
const editor = ref(null), periodOpen = ref(false), copyOpen = ref(false)
const deletion = ref(null), deleteUsage = ref(null), deleteLoading = ref(false), deleteSaving = ref(false), deleteError = ref('')
let sequence = 0
watch(identity, () => { sequence++; managedYearId.value = null; yearSearch.value = ''; editor.value = null; periodOpen.value = false; deletion.value = null; copyOpen.value = false; message.value = ''; error.value = ''; deleteSaving.value = false }, { flush: 'sync' })
watch(() => ctx.availableYears, years => {
  if (!years.some(y => y.id === managedYearId.value)) managedYearId.value = years.find(y => y.id === ctx.currentYearId)?.id ?? years[0]?.id ?? null
}, { immediate: true })
onMounted(() => ctx.init().catch(() => {}))
async function refresh() { try { await ctx.init({ force: true }) } catch { /* Catalog displays its refresh failure. */ } }
function yearStatus(year) {
  if (year.id === ctx.currentYearId) return 'Official current'
  const now = new Date(), day = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`
  return year.start_date > day ? 'Upcoming' : year.end_date < day ? 'Previous' : 'Configured'
}
function openEditor(kind, record = null) { editor.value = { kind, id: record?.id, original: record ? { ...record } : null, yearId: managedYearId.value, yearLabel: selectedYear.value?.year } }
async function saved({ kind, record }) { message.value = 'Academic configuration saved.'; const scope = identity.value; await refresh(); if (scope === identity.value && kind === 'academic-years') managedYearId.value = record.id }
async function openPeriod() {
  const scope = identity.value; await refresh()
  if (scope !== identity.value) return
  if (ctx.error || !ctx.officialPeriod?.version) { error.value = ctx.error || 'Refresh academic configuration before changing the official period.'; return }
  periodOpen.value = true
}
async function periodSaved(label) { message.value = `Official period updated: ${label}.`; await refresh() }
async function copied(result) { message.value = `Structure copied: ${result.created.length} created, ${result.skipped.length} already present.`; await client.invalidateQueries({ queryKey: structureKey.value }) }
async function openDelete(kind, record) {
  const request = ++sequence, scope = identity.value
  deletion.value = { kind, id: record.id, label: record.name || record.year }; deleteUsage.value = null; deleteLoading.value = true; deleteError.value = ''
  try { const { data } = await getUsage(kind, record.id); if (request === sequence && scope === identity.value) deleteUsage.value = data }
  catch (e) { if (request === sequence && scope === identity.value) deleteError.value = configurationError(e) }
  finally { if (request === sequence && scope === identity.value) deleteLoading.value = false }
}
async function submitDelete() {
  if (deleteSaving.value || !deletion.value || !deleteUsage.value?.can_delete) return
  const scope = identity.value, item = { ...deletion.value }
  deleteSaving.value = true; deleteError.value = ''
  try { await removeConfiguration(item.kind, item.id); if (scope !== identity.value) return; deletion.value = null; message.value = 'Unused configuration deleted.'; await refresh() }
  catch (e) { if (scope === identity.value) deleteError.value = configurationError(e) }
  finally { if (scope === identity.value) deleteSaving.value = false }
}
</script>
<style scoped>
.official-period { padding: 0.75rem 1rem; border: 1px solid #e2e8f0; border-radius: 6px; background: white; }
.period-label { flex: 1; padding-left: 0.7rem; border-left: 3px solid var(--configuration-orange, #f97316); }
.period-eyebrow { color: #64748b; font-size: 0.75rem; }
.period-value { margin-top: 0.15rem; color: #1e293b; font-size: 1rem; font-weight: 600; }
.period-change { padding: 0.5rem 0.75rem; font-size: 0.75rem; }
.academic-management { display: grid; grid-template-columns: minmax(0, 1fr); border-color: #e2e8f0; overflow: clip; }
.year-navigation { background: #fafbfd; }
.rail-heading { color: #334155; font-size: 0.875rem; font-weight: 600; }
.add-year { font-size: 0.75rem; }
.year-list { display: flex; gap: 0.35rem; padding: 0.2rem; max-height: none; overflow-x: auto; scrollbar-width: thin; scrollbar-color: #cbd5e1 transparent; }
.year-option { width: 9.5rem; flex: 0 0 auto; padding: 0.65rem; border: 1px solid transparent; border-radius: 4px; background: transparent; }
.year-option-label { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.25rem 0.5rem; }
.year-option-label strong { font-size: 0.875rem; font-weight: 600; }
.year-status { color: #64748b; font-size: 0.6875rem; }
.year-option-selected { background: #edf4ff; border-color: #d6e5f8; color: #0755b5; }
.year-option-selected:hover { background: #edf4ff; }
.year-option-selected .year-status { color: #0755b5; }
.year-title { color: #1e293b; font-size: 1.25rem; line-height: 1.5; }
.year-detail-heading { padding: 1rem 1.25rem; }
.quiet-action { border: 1px solid #e2e8f0; border-radius: 4px; padding: 0.3rem 0.5rem; background: white; font-size: 0.75rem; }
.quiet-action:hover { border-color: #bfd4ef; background: #f8fbff; }
.add-term { padding: 0.4rem 0.65rem; font-size: 0.75rem; }
.configuration-icon { display: inline-flex; align-items: center; justify-content: center; width: 2rem; height: 2rem; border-radius: 4px; flex-shrink: 0; }
.configuration-icon svg { width: 1rem; height: 1rem; }
.configuration-icon:hover { background: #f8fafc; }
.terms-table { table-layout: fixed; }
.terms-table th { padding-top: 0.6rem; padding-bottom: 0.6rem; background: #f8fafc; }
.terms-table th:last-child { width: 6rem; }
.terms-table th:nth-child(2) { width: 42%; }
.terms-table td { padding-top: 0.7rem; padding-bottom: 0.7rem; }
.term-dates { font-size: 0.75rem; font-variant-numeric: tabular-nums; line-height: 1.65; }
.term-dates span { display: block; }
.term-dates .sr-only { display: inline; }
.current-term { display: table; margin-top: 0.15rem; color: #c2410c; font-size: 0.6875rem; }
.class-details summary { width: fit-content; }
@container workspace (max-width: 35rem) {
  .official-period { padding: 0.75rem; }
  .period-change { font-size: 0.6875rem; padding: 0.5rem; }
  .year-detail-heading { padding: 1rem; }
  .terms-table th:last-child { width: 5.75rem; }
}
@container workspace (min-width: 56rem) {
  .academic-management { grid-template-columns: minmax(11rem, 13rem) minmax(0, 1fr); }
  .year-navigation { border-bottom: 0; border-right: 1px solid #e2e8f0; }
  .year-list { display: block; max-height: 36rem; overflow-x: hidden; overflow-y: auto; }
  .year-option { width: 100%; margin-bottom: 0.25rem; }
}
</style>
