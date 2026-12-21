<template>
  <div class="portal-page promotions-page space-y-4">
    <div class="portal-toolbar flex justify-between items-center">
      <div>
        <h1 class="text-xl font-semibold">Promotions</h1>
        <p class="text-sm text-gray-500">Manage the academic year transition. Changes take effect immediately.</p>
      </div>
      <button ref="structureButton" @click="openGenerateModal" :disabled="loading" class="border border-gray-300 px-3 py-2 rounded text-sm disabled:opacity-50">
        Copy year structure
      </button>
    </div>

    <p v-if="pageError" role="alert" class="border-l-4 border-red-500 bg-red-50 p-3 text-sm">{{ pageError }}</p>
    <div class="grid gap-3 sm:grid-cols-2 max-w-2xl">
      <div>
        <label for="promotion-source-year" class="block text-sm mb-1">Source academic year</label>
        <select id="promotion-source-year" v-model="sourceYear" :disabled="loading" class="w-full border px-3 py-2 rounded">
          <option disabled value="">Select year</option>
          <option v-for="y in academicYears" :key="y.id" :value="y.id">{{ y.name || y.year }}</option>
        </select>
      </div>
      <div>
        <label for="promotion-destination-year" class="block text-sm mb-1">Destination academic year</label>
        <select id="promotion-destination-year" v-model="transitionTargetYear" :disabled="loading" class="w-full border px-3 py-2 rounded">
          <option value="">Select destination year</option>
          <option v-for="y in laterYears" :key="y.id" :value="y.id">{{ y.year }}</option>
        </select>
      </div>
    </div>
    <p v-if="overviewLoading" role="status" class="text-sm text-gray-500">Updating transition progress…</p>
    <p v-if="sourceYear && !transitionTargetYear" class="text-sm text-gray-600">Choose a later destination year to view transition progress. You can still manage departures and internal transfers from a source class. <a href="/principal/students" class="underline">Review current placements in Students</a>.</p>
    <div v-if="overviewError" role="alert" class="border-l-4 border-amber-500 p-3 text-sm">
      {{ overviewError }} <button @click="loadOverview" class="underline">Refresh progress</button>
    </div>
    <section v-if="overview" aria-label="School transition overview" class="space-y-3">
      <div class="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <strong>{{ overview.processed }} of {{ overview.total }} source students completed</strong>
        <span>{{ overview.remaining }} remaining</span>
        <button @click="showReview" class="text-amber-800 underline">Needs Review ({{ overview.review_total }})</button>
        <span v-if="overview.review != null && overview.review_total !== overview.review" class="text-xs text-gray-600">{{ overview.review }} in this source cohort</span>
        <span>{{ overview.percent }}%</span>
      </div>
      <progress :value="overview.processed" :max="overview.total || 1" class="w-full h-2 accent-blue-600" aria-label="Transition completion" />
      <p class="text-sm text-gray-600">{{ overview.counts.PROMOTED }} promoted · {{ overview.counts.REPEATED }} repeating · {{ overview.counts.REINSTATED || 0 }} returned · {{ overview.counts.GRADUATED }} graduated · {{ overview.counts.TRANSFERRED_OUT }} transferred out · {{ overview.counts.WITHDRAWN }} withdrawn</p>
      <div class="flex flex-wrap gap-2 items-center text-sm">
        <label for="promotion-class-filter">Source classes</label>
        <select id="promotion-class-filter" v-model="classFilter" class="border rounded px-2 py-1">
          <option value="ALL">All classes</option><option value="REMAINING">With remaining students</option>
          <option value="COMPLETED">Completed classes</option><option value="REVIEW">Requiring review</option>
        </select>
      </div>
      <div class="portal-table-scroll overflow-x-auto border rounded" tabindex="0" role="region" aria-label="Class transition progress">
        <table class="w-full text-sm text-left">
          <thead class="bg-gray-50"><tr><th class="p-3">Class / stream</th><th class="p-3">Cohort</th><th class="p-3">Completed</th><th class="p-3">Remaining</th><th class="p-3">Review</th><th class="p-3">Progress</th><th class="p-3"><span class="sr-only">Manage</span></th></tr></thead>
          <tbody><tr v-for="c in visibleClasses" :key="c.id" class="border-t" :class="{'bg-blue-50': Number(sourceClass) === c.id}">
            <th class="p-3 font-medium">{{ c.label }}</th><td class="p-3">{{ c.total }}</td><td class="p-3">{{ c.processed }}</td><td class="p-3">{{ c.remaining }}</td><td class="p-3">{{ c.review }}</td><td class="p-3">{{ c.percent }}%</td>
            <td class="p-3"><button @click="openClass(c.id)" :disabled="loading" class="text-blue-700 underline">Open<span class="sr-only"> {{ c.label }}</span></button></td>
          </tr><tr v-if="!visibleClasses.length"><td colspan="7" class="p-4 text-gray-500">No source classes match this filter.</td></tr></tbody>
        </table>
      </div>
      <p class="text-xs text-gray-500">Each retained source-year identity counts once. Missing destinations and conflicting placements remain under review. Direct destination-year admissions are excluded.</p>
    </section>

    <section ref="classManager" aria-label="Manage selected class" class="space-y-3 border-t pt-4">
      <h2 class="font-semibold">{{ sourceInstance?.display_name || 'Open a class to manage students' }}</h2>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

      <div>
        <label class="block text-sm mb-1">Source Class</label>
        <select aria-label="Source class" v-model="sourceClass" :disabled="loading" @change="openClass(sourceClass)" class="w-full border px-3 py-2 rounded">
          <option disabled value="">Select class</option>
          <option v-for="c in sourceClasses" :key="c.id" :value="c.id">{{ c.display_name }}</option>
        </select>
      </div>

      <div>
        <label class="block text-sm mb-1">Action</label>
        <select aria-label="Lifecycle action" v-model="action" :disabled="loading" class="w-full border px-3 py-2 rounded">
          <option value="PROMOTE">Promote</option>
          <option value="REPEAT">Repeat</option>
          <option value="TRANSFER">Internal transfer</option>
          <option value="TRANSFER_OUT">External transfer</option>
          <option value="GRADUATE">Graduate</option>
          <option value="WITHDRAW">Withdraw</option>
        </select>
      </div>

      <div v-if="requiresTarget">
        <label class="block text-sm mb-1">Target Class</label>
        <select aria-label="Destination class" v-model="targetClass" :disabled="loading" class="w-full border px-3 py-2 rounded">
          <option disabled value="">Select class</option>
          <option v-for="c in selectableTargetClasses" :key="c.id" :value="c.id">{{ c.display_name }}</option>
        </select>
      </div>

      <div>
        <label class="block text-sm mb-1">Note (optional)</label>
        <input v-model="note" :disabled="loading" maxlength="255" class="w-full border px-3 py-2 rounded"
               placeholder="e.g. Left for another school" />
      </div>
      </div>
      <p class="text-sm text-gray-600">{{ actionHint }} <span v-if="action === 'TRANSFER'">Destination stays in {{ yearLabel(sourceYear) }}.</span></p>
      <div v-if="sourceClass" class="flex flex-wrap gap-2 text-sm" aria-label="Student outcome filters">
        <button v-for="mode in ['REMAINING','ALL','COMPLETED','REVIEW']" :key="mode" @click="setDetailMode(mode)" :aria-pressed="detailMode === mode" class="border rounded px-3 py-2" :class="{'border-blue-600 text-blue-700': detailMode === mode}">{{ {REMAINING:'Remaining students',ALL:'All source students',COMPLETED:'Completed students',REVIEW:'Class review'}[mode] }}</button>
      </div>

    <p v-if="studentsLoading" role="status" class="text-sm text-gray-600">Loading the complete eligible roster…</p>
    <div v-if="rosterError" role="alert" class="rounded border border-red-200 p-3 text-sm">
      {{ rosterError }}
      <button @click="loadStudents()" :disabled="studentsLoading || loading" class="ml-2 underline">Refresh roster</button>
    </div>
    <div v-if="outcomeUncertain" role="alert" class="rounded border border-amber-300 bg-amber-50 p-4 text-sm space-y-2">
      <p>The server outcome could not be confirmed. The operation may have committed. Check its saved result; no new request identifier will be used automatically.</p>
      <p class="break-all">Operation: {{ pendingOperation?.operation_id || 'Recovery identifier unavailable' }}</p>
      <p v-if="recoveryMessage">{{ recoveryMessage }}</p>
      <div class="flex flex-wrap gap-3"><button @click="recoverPending" :disabled="loading" class="underline">Check operation result</button>
      <button v-if="pendingOperation" @click="resubmitPending" :disabled="loading" class="underline">Resubmit same reviewed operation</button></div>
    </div>
    <p v-if="detailsLoading" role="status" class="text-sm">Loading student outcomes…</p>
    <p v-if="detailsError" role="alert" class="text-sm text-red-700">{{ detailsError }} <button @click="loadDetails" :disabled="detailsLoading" class="underline">Refresh student details</button></p>
    <div v-if="detailMode !== 'REMAINING'" class="space-y-2">
      <p v-if="detailMode === 'REVIEW_ALL'" class="text-sm">School-wide Needs Review, including identities outside the source cohort. No records are repaired here. <a href="/principal/students" class="underline">Open student management</a></p>
      <p v-if="!detailsLoading && !detailsLoaded && !detailsError" class="text-sm text-gray-500">Select source and destination years to load student outcomes.</p>
      <div v-if="!detailsError" class="portal-table-scroll overflow-x-auto border rounded" tabindex="0" role="region" aria-label="Student transition outcomes">
        <table class="w-full text-sm text-left"><thead class="bg-gray-50"><tr><th class="p-3">Student</th><th class="p-3">Outcome</th><th class="p-3">Source</th><th class="p-3">Transition destination</th><th class="p-3">Current / last recorded</th></tr></thead>
          <tbody><tr v-for="s in detailStudents" :key="s.student" class="border-t align-top"><th class="p-3 font-normal">{{ s.student_name }}<span class="block text-gray-500">{{ s.admission_number }}</span></th><td class="p-3">{{ outcomeText(s.outcome) }}<span class="block text-xs text-gray-500">{{ s.reason }}</span></td><td class="p-3">{{ s.source?.label || 'Not in source cohort' }}</td><td class="p-3">{{ s.destination?.label || '—' }}</td><td class="p-3">{{ s.current?.label || s.active_record?.label || s.last_recorded?.label || 'No reliable placement' }}<span class="block text-xs text-gray-500">{{ s.current ? 'Current' : s.active_record ? 'Inconsistent ACTIVE record; requires review' : 'Last recorded; not an active placement' }}</span></td></tr>
          <tr v-if="detailsLoaded && !detailStudents.length && !detailsLoading"><td colspan="5" class="p-4 text-gray-500">No students match this view.</td></tr></tbody></table>
      </div>
    </div>
    <div v-if="detailMode === 'REMAINING' && students.length && !rosterError">
      <p class="mb-2 text-xs text-gray-500">This roster includes consistent current placements. Students with placement inconsistencies remain in Needs Review.</p>
      <div class="flex justify-between mb-2">
        <h2 class="font-medium">{{ selectedStudents.length }} selected · {{ students.length }} eligible students in this class</h2>
        <button @click="toggleAll" :disabled="loading || studentsLoading || outcomeUncertain" class="text-blue-600 text-sm">
          {{ allSelected ? 'Deselect All' : `Select all ${students.length} eligible students` }}
        </button>
      </div>
      <div class="border rounded max-h-80 overflow-y-auto">
        <label v-for="s in students" :key="s.student" class="flex items-center px-3 py-2 border-b cursor-pointer">
          <input type="checkbox" :disabled="loading || studentsLoading || outcomeUncertain" :value="s.student" v-model="selectedStudents" class="mr-3" />
          <span class="mr-3 text-gray-500">{{ s.admission_number }}</span>
          <span>{{ s.student_name }}</span>
        </label>
      </div>
    </div>
    <p v-else-if="detailMode === 'REMAINING' && sourceClass && !studentsLoading && !rosterError" class="text-sm text-gray-500">No active students in this class.</p>

    <div v-if="detailMode === 'REMAINING'" class="flex flex-wrap gap-3">
      <button @click="run(true)" :disabled="!canSubmit || loading || studentsLoading || outcomeUncertain"
              class="border border-blue-600 text-blue-700 px-4 py-2 rounded disabled:opacity-50">
        {{ loading && !previewed ? 'Checking...' : 'Preview' }}
      </button>
    </div>

    <div v-if="previewed" aria-label="Operation preview" class="rounded border p-4 space-y-3">
      <p class="text-sm font-medium">{{ yearLabel(sourceYear) }} · {{ sourceInstance?.display_name }}<span v-if="requiresTarget"> → {{ yearLabel(targetYear) }} · {{ targetClasses.find(c => c.id === Number(targetClass))?.display_name }}</span></p>
      <p v-if="isLeaving" class="text-sm">Selected students will become inactive. Their identity, academic records, balances and parent relationships are retained.</p>
      <h3 class="font-medium">
        Preview: {{ previewed.success.length }} student(s) will be {{ outcomeLabel }}
      </h3>
      <ul class="max-h-60 overflow-y-auto divide-y text-sm">
        <li v-for="p in previewed.preview" :key="p.student_id" class="flex justify-between gap-3 py-1">
          <span>{{ p.admission_number }} · {{ p.name }}</span>
          <span class="text-gray-600">{{ p.from }} → {{ p.to }}</span>
        </li>
      </ul>
      <div v-if="previewed.failed.length" class="rounded border border-amber-200 bg-amber-50 p-3 text-sm">
        <p class="font-medium">{{ previewed.failed.length }} student(s) cannot be processed:</p>
        <ul class="mt-1 list-disc pl-5">
          <li v-for="f in previewed.failed" :key="f.student_id">{{ studentName(f.student_id) }}: {{ f.reason }}</li>
        </ul>
      </div>
      <button v-if="previewed.success.length" @click="run(false)" :disabled="loading || studentsLoading || outcomeUncertain"
              class="bg-blue-600 text-white px-4 py-2 rounded disabled:opacity-50">
        {{ loading ? 'Processing...' : `Confirm (${reviewedPayload?.student_ids.length || 0} selected)` }}
      </button>
    </div>

    <div v-if="result" ref="resultPanel" role="status" aria-live="polite" class="rounded border p-4 text-sm space-y-2" :class="result.failed.length ? 'border-amber-300 bg-amber-50' : 'border-green-200 bg-green-50'">
      <p v-if="result.context" class="font-medium">{{ outcomeText(result.payload.action) }} · {{ result.context.source?.label }} <span v-if="result.context.target">→ {{ result.context.target.label }}</span></p>
      <p class="font-medium">Last operation: {{ resultSelectedCount }} selected · {{ result.success.length }} succeeded · {{ result.failed.length }} failed.</p>
      <p v-if="Number(sourceClass) === resultSourceClass">Remaining eligible students: {{ students.length }}.</p>
      <div v-if="result.failed.length">
        <p class="font-medium text-amber-800">{{ result.failed.length }} could not be updated:</p>
        <ul class="list-disc pl-5">
          <li v-for="f in result.failed" :key="f.student_id">{{ studentName(f.student_id) }}: {{ f.reason }}</li>
        </ul>
        <button @click="selectFailed" :disabled="loading || studentsLoading || outcomeUncertain" class="underline">Select eligible failures for a new preview</button>
      </div>
      <p v-if="result.operation_id" class="text-xs break-all">Saved operation {{ result.operation_id }} · {{ result.status }}</p>
      <p v-if="result.completed_at" class="text-xs text-gray-600">Completed {{ new Date(result.completed_at).toLocaleString() }}. This saved result describes that operation; current transition progress may have changed.</p>
    </div>
    </section>

    <section aria-label="Recent operations" class="border-t pt-4 space-y-2">
      <div class="flex justify-between items-center"><h2 class="font-semibold">Recent operations</h2><button @click="loadRecentOperations" class="text-sm underline">Refresh results</button></div>
      <p v-if="recentError" role="alert" class="text-sm text-red-700">{{ recentError }}</p>
      <p v-if="!recentOperations.length" class="text-sm text-gray-500">Your latest 20 saved operations will appear here.</p>
      <ul class="divide-y text-sm"><li v-for="op in recentOperations" :key="op.operation_id" class="py-2 flex flex-wrap justify-between gap-2">
        <span>{{ outcomeText(op.action) }} · {{ op.submitted }} submitted · {{ op.succeeded }} succeeded · {{ op.failed }} failed <span class="text-gray-500">{{ op.status }}</span><span v-if="op.source" class="block text-xs text-gray-500">{{ op.source.label }} <span v-if="op.target">→ {{ op.target.label }}</span></span><span class="block text-xs text-gray-500">{{ new Date(op.created_at).toLocaleString() }}</span></span>
        <button @click="openOperation(op.operation_id)" :disabled="loading" class="underline text-blue-700">View result</button>
      </li></ul>
    </section>

    <div v-if="showGenerateModal" @keydown.esc="closeGenerateModal" class="portal-dialog-overlay fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center">
      <div ref="yearDialog" role="dialog" tabindex="-1" aria-modal="true" aria-label="Copy year structure" @keydown.tab="trapStructureFocus" class="portal-dialog bg-white p-6 rounded w-full max-w-md space-y-4">
        <h2 class="text-lg font-semibold">Generate Next Year</h2>
        <select v-model="generateForm.source_year" class="w-full border px-3 py-2 rounded">
          <option disabled value="">Source Year</option>
          <option v-for="y in academicYears" :key="y.id" :value="y.id">{{ y.name || y.year }}</option>
        </select>
        <select v-model="generateForm.target_year" class="w-full border px-3 py-2 rounded">
          <option disabled value="">Target Year</option>
          <option v-for="y in academicYears" :key="y.id" :value="y.id">{{ y.name || y.year }}</option>
        </select>
        <div class="flex justify-end gap-2">
          <button @click="closeGenerateModal" :disabled="loading" class="border px-4 py-2 rounded">Cancel</button>
          <button @click="generateStructure" :disabled="loading"
                  class="bg-purple-600 text-white px-4 py-2 rounded disabled:opacity-50">
            {{ loading ? 'Generating...' : 'Generate' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { operationalSchoolId } from '@/schoolContext/transport.js'
import { useToast } from 'vue-toastification'
import { useAuthStore } from '@/stores/authStore'
import { readLifecyclePending, saveLifecyclePending, clearLifecyclePending } from '@/utils/lifecycleRecovery.js'
import {
  fetchClassInstances,
  fetchEnrollments,
  promoteStudents,
  fetchAcademicYears,
  generateNextYearStructure,
  fetchTransitionOverview, fetchTransitionStudents, fetchLifecycleOperations, fetchLifecycleOperation,
} from '../api/promotions'

const unwrap = (d) => (Array.isArray(d) ? d : d?.results ?? [])

export default {
  name: 'Promotion',

  setup() {
    return { toast: useToast(), auth: useAuthStore() }
  },

  data() {
    return {
      academicYears: [],
      academicLoadId: 0, disposed: false,
      sourceYear: '',
      sourceClass: '',
      targetYear: '',
      transitionTargetYear: '',
      targetClass: '',
      action: 'PROMOTE',
      note: '',
      sourceClasses: [],
      targetClasses: [],
      students: [],
      selectedStudents: [],
      previewed: null,
      reviewedPayload: null,
      pageError: '',
      overview: null, overviewLoading: false, overviewError: '', overviewLoadId: 0,
      classFilter: 'ALL', detailMode: 'REMAINING', detailStudents: [], detailsLoading: false, detailsLoaded: false, detailsError: '', detailsLoadId: 0,
      recentOperations: [], recentError: '', recentLoadId: 0,
      pendingOperation: null, recoveryMessage: '',
      result: null,
      resultSelectedCount: 0,
      resultSourceClass: null,
      studentLabels: {},
      studentsLoading: false,
      rosterError: '',
      outcomeUncertain: false,
      sourceLoadId: 0,
      targetLoadId: 0,
      studentLoadId: 0,
      loading: false,
      showGenerateModal: false,
      generateForm: { source_year: '', target_year: '' },
    }
  },

  computed: {
    accountScope() { return `${this.auth.user?.id || ''}:${this.schoolId || ''}` },
    schoolId() { return operationalSchoolId(this.auth.user) },
    laterYears() {
      const source = this.academicYears.find(y => y.id === Number(this.sourceYear))
      return this.academicYears.filter(y => source && y.start_date > source.start_date).sort((a,b) => a.start_date.localeCompare(b.start_date))
    },
    visibleClasses() {
      return (this.overview?.classes || []).filter(c => this.classFilter === 'ALL' ||
        this.classFilter === 'REMAINING' && c.remaining > 0 || this.classFilter === 'COMPLETED' && c.total > 0 && c.processed === c.total || this.classFilter === 'REVIEW' && c.review > 0)
    },
    requiresTarget() {
      return ['PROMOTE', 'REPEAT', 'TRANSFER'].includes(this.action)
    },
    isLeaving() {
      return ['GRADUATE', 'WITHDRAW', 'TRANSFER_OUT'].includes(this.action)
    },
    actionHint() {
      return {
        PROMOTE: 'Move students to a different class level in a later year.',
        REPEAT: 'Keep students in the same class level in a later year.',
        TRANSFER: 'Move students to another class within the same year.',
        GRADUATE: 'Students finish school and become inactive.',
        WITHDRAW: 'Students leave the school and become inactive.',
        TRANSFER_OUT: 'Students leave for another school and become inactive. Their records are retained.',
      }[this.action]
    },
    outcomeLabel() {
      return {
        PROMOTE: 'promoted',
        REPEAT: 'set to repeat',
        TRANSFER: 'transferred',
        GRADUATE: 'graduated (they will become inactive)',
        WITHDRAW: 'withdrawn (they will become inactive)',
        TRANSFER_OUT: 'transferred to another school (they will become inactive)',
      }[this.action]
    },
    sourceYearObj() {
      return this.academicYears.find((y) => y.id === this.sourceYear)
    },
    targetYears() {
      const src = this.sourceYearObj
      if (!src) return []
      if (this.action === 'TRANSFER') return [src]
      return this.academicYears
        .filter((y) => y.start_date > src.start_date)
        .sort((a, b) => a.start_date.localeCompare(b.start_date))
    },
    sourceInstance() {
      return this.sourceClasses.find((c) => c.id === Number(this.sourceClass))
    },
    selectableTargetClasses() {
      const src = this.sourceInstance
      if (!src) return this.targetClasses
      if (this.action === 'REPEAT') return this.targetClasses.filter((c) => c.class_level === src.class_level)
      if (this.action === 'PROMOTE') return this.targetClasses.filter((c) => c.class_level !== src.class_level)
      return this.targetClasses.filter((c) => c.id !== src.id)
    },
    allSelected() {
      return this.students.length && this.selectedStudents.length === this.students.length
    },
    canSubmit() {
      if (!this.sourceYear || !this.sourceClass || !this.selectedStudents.length) return false
      if (this.requiresTarget && (!this.targetYear || !this.targetClass)) return false
      return true
    },
    payloadSignature() {
      return JSON.stringify([this.sourceClass, this.targetClass, this.action, this.note, [...this.selectedStudents].sort()])
    },
  },

  watch: {
    accountScope() {
      this.loading = false; this.studentsLoading = false; this.detailsLoading = false
      this.sourceLoadId++; this.targetLoadId++; this.academicLoadId++
      this.overviewLoadId++; this.studentLoadId++; this.detailsLoadId++; this.recentLoadId++
      this.detailsLoaded=false
      this.students = []; this.selectedStudents = []; this.detailStudents = []; this.overview = null
      this.result = null; this.previewed = null; this.reviewedPayload = null; this.recentOperations = []
      this.academicYears = []; this.sourceClasses = []; this.targetClasses = []; this.studentLabels = {}
      this.sourceYear = ''; this.sourceClass = ''; this.targetClass = ''; this.targetYear = ''; this.transitionTargetYear = ''
      this.pageError = ''; this.rosterError = ''; this.overviewError = ''; this.detailsError = ''; this.recentError = ''
      this.pendingOperation = readLifecyclePending(this.auth.user?.id, this.schoolId)
      this.outcomeUncertain = !!this.pendingOperation
      if (this.auth.user?.id && this.schoolId) this.initializeScope()
    },
    async sourceYear() {
      this.resetDetails();this.detailMode='REMAINING'
      this.sourceLoadId += 1
      this.studentLoadId += 1
      this.sourceClass = ''
      this.students = []
      this.selectedStudents = []
      this.overview = null
      this.rosterError = ''
      this.studentsLoading = false
      const year = this.sourceYear
      await this.loadSourceClasses()
      if (year !== this.sourceYear) return
      this.transitionTargetYear = this.laterYears.some(y => y.id === Number(this.transitionTargetYear)) ? this.transitionTargetYear : this.laterYears[0]?.id || ''
      this.applyDefaultTargetYear()
      this.loadOverview()
    },
    transitionTargetYear() {
      if (this.requiresTarget && this.action !== 'TRANSFER') this.targetYear = this.transitionTargetYear
      this.loadOverview()
      if (this.detailMode !== 'REMAINING') this.loadDetails()
    },
    action() {
      this.targetClass = ''
      this.applyDefaultTargetYear()
    },
    targetYear() {
      this.targetClass = ''
      this.loadTargetClasses()
    },
    payloadSignature() {
      this.previewed = null
      this.reviewedPayload = null
    },
  },

  methods: {
    async initializeScope() {
      const scope = this.accountScope
      this.loadRecentOperations()
      await this.loadAcademicYears()
      if (scope !== this.accountScope || this.disposed) return
      const current = this.academicYears.find(y => y.is_current) || this.academicYears[0]
      const latestSource=[...this.academicYears].filter(y=>this.academicYears.some(next=>next.start_date>y.start_date))
        .sort((a,b)=>b.start_date.localeCompare(a.start_date))[0]
      // Once the official year advances, still open the latest available
      // transition pair rather than an empty future transition. Filters only.
      if (current) this.sourceYear=(this.academicYears.some(y=>y.start_date>current.start_date)?current:latestSource||current).id
    },
    yearLabel(id) { return this.academicYears.find(y => y.id === Number(id))?.year || 'Selected year' },
    outcomeText(value) { return {PROMOTE:'Promotion',REPEAT:'Repetition',TRANSFER:'Internal transfer',TRANSFER_OUT:'External transfer',GRADUATE:'Graduation',WITHDRAW:'Withdrawal',PROMOTED:'Promoted',REPEATED:'Repeating',REINSTATED:'Returned',TRANSFERRED_OUT:'Transferred out',GRADUATED:'Graduated',WITHDRAWN:'Withdrawn',REMAINING:'Remaining',REVIEW:'Needs Review'}[value] || value },
    async loadOverview() {
      const generation = ++this.overviewLoadId, scope = this.accountScope
      this.overview = null; this.overviewError = ''
      if (!this.sourceYear || !this.transitionTargetYear) { this.overviewLoading = false; return }
      this.overviewLoading = true
      try {
        const data = await fetchTransitionOverview({source_year: this.sourceYear, target_year: this.transitionTargetYear})
        if (generation === this.overviewLoadId && scope === this.accountScope) this.overview = data
      } catch (e) { if (generation === this.overviewLoadId && scope === this.accountScope) this.overviewError = this.errorText(e) }
      finally { if (generation === this.overviewLoadId) this.overviewLoading = false }
    },
    async openClass(id) {
      this.resetDetails()
      this.sourceClass = Number(id); this.detailMode = 'REMAINING'; this.previewed = null; this.reviewedPayload = null
      this.$nextTick(()=>this.$refs.classManager?.scrollIntoView?.({block:'start'}))
      await this.loadStudents()
    },
    setDetailMode(mode) { this.detailMode = mode; this.previewed = null; this.reviewedPayload = null; if (mode !== 'REMAINING') this.loadDetails(); else this.resetDetails() },
    showReview() { this.setDetailMode('REVIEW_ALL') },
    resetDetails() {
      this.detailsLoadId++;this.detailsLoading=false;this.detailsLoaded=false;this.detailsError='';this.detailStudents=[]
    },
    async loadDetails() {
      const generation = ++this.detailsLoadId, scope = this.accountScope, mode = this.detailMode
      const sourceYear=this.sourceYear,targetYear=this.transitionTargetYear,sourceClass=this.sourceClass
      const current=()=>generation===this.detailsLoadId && scope===this.accountScope && mode===this.detailMode &&
        sourceYear===this.sourceYear && targetYear===this.transitionTargetYear && (mode==='REVIEW_ALL'||sourceClass===this.sourceClass)
      this.detailsLoading = false; this.detailsLoaded=false;this.detailStudents = []; this.detailsError = ''
      if (!this.sourceYear || !this.transitionTargetYear) return
      this.detailsLoading = true
      try {
        const data = await fetchTransitionStudents({source_year:sourceYear,target_year:targetYear,
          ...(mode !== 'REVIEW_ALL' && sourceClass ? {source_class:sourceClass} : {}), outcome:mode === 'COMPLETED' ? 'ALL' : mode})
        if (current()) {
          this.detailStudents = mode === 'COMPLETED' ? data.filter(s => !['REMAINING','REVIEW'].includes(s.outcome)) : data
          this.detailsLoaded=true
        }
      } catch(e) {
        if(current()) {
          this.detailsError='Student details could not be loaded. Refresh this view to try again.'
          if(import.meta.env?.DEV) console.warn('[Promotions] Detail loading failed',{
            view:mode,sourceYear,targetYear,sourceClass:mode==='REVIEW_ALL'?null:sourceClass,
            status:e.response?.status??e.httpStatus??null,code:e.code||'details_load_failed',
          })
        }
      }
      finally { if (generation === this.detailsLoadId) this.detailsLoading = false }
    },
    async loadRecentOperations() {
      const generation = ++this.recentLoadId, scope = this.accountScope
      this.recentError = ''
      try { const rows = await fetchLifecycleOperations(); if (generation === this.recentLoadId && scope === this.accountScope) this.recentOperations = rows || [] }
      catch(e) { if (generation === this.recentLoadId && scope === this.accountScope) this.recentError = this.errorText(e) }
    },
    showResult(res) {
      this.result = res; this.resultSelectedCount = res.payload?.student_ids.length || res.success.length + res.failed.length
      this.resultSourceClass = res.payload?.source_class_instance || Number(this.sourceClass)
      this.$nextTick(()=>this.$refs.resultPanel?.scrollIntoView?.({block:'nearest'}))
    },
    async openOperation(id) {
      if (this.loading) return
      const scope = this.accountScope
      try { const res = await fetchLifecycleOperation(id); if (scope === this.accountScope && !this.disposed) this.showResult(res) }
      catch(e) { if (scope === this.accountScope) this.pageError = this.errorText(e) }
    },
    async recoverPending() {
      if (!this.pendingOperation || this.loading) return
      const scope = this.accountScope, id = this.pendingOperation.operation_id
      this.loading = true
      try {
        const res = await fetchLifecycleOperation(id)
        if (scope !== this.accountScope || this.disposed) return
        this.showResult(res); clearLifecyclePending(this.auth.user.id, this.schoolId)
        this.pendingOperation = null; this.outcomeUncertain = false; this.recoveryMessage = ''
        await Promise.all([this.loadOverview(),this.loadStudents(),this.loadRecentOperations()])
      } catch(e) { if (scope === this.accountScope) this.recoveryMessage = e?.response?.status === 404 ? 'No committed result is visible yet. The request may still be running or may not have committed. You can check again or deliberately resubmit the same identifier.' : this.errorText(e) }
      finally { if (scope === this.accountScope) this.loading = false }
    },
    async resubmitPending() {
      if (this.loading || !this.pendingOperation) return
      if (!window.confirm('Resubmit exactly the saved operation? Existing committed outcomes will be returned without applying successful changes again.')) return
      await this.executeReviewed(this.pendingOperation)
    },
    async executeReviewed(payload) {
      const scope = this.accountScope, user = this.auth.user?.id, school = this.schoolId
      const recovering=this.outcomeUncertain
      this.loading = true; this.pageError = ''
      try {
        saveLifecyclePending(user, school, payload)
        this.pendingOperation = payload
        const res = await promoteStudents(payload)
        if (scope !== this.accountScope || this.disposed) return
        this.showResult(res); this.previewed = null; this.reviewedPayload = null
        clearLifecyclePending(user, school); this.pendingOperation = null; this.outcomeUncertain = false
        await Promise.all([this.loadStudents(),this.loadOverview(),this.loadRecentOperations()])
      } catch(e) {
        if (scope !== this.accountScope || this.disposed) return
        if (this.pendingOperation && (recovering || !e.response || e.response.status >= 500 || e.response.status === 409)) {
          this.outcomeUncertain = true; this.previewed = null; this.reviewedPayload = null
          this.recoveryMessage = e?.response?.status === 409 ? 'This identifier conflicts with recorded details. Retrieve its saved result before starting another operation.' : recovering && e.response ? `This resubmission was rejected: ${this.errorText(e)} The earlier outcome remains unconfirmed; keep this identifier and check its saved result.` : ''
          await Promise.all([this.loadStudents(),this.loadOverview(),this.loadRecentOperations()])
        } else {
          this.pageError = e.response ? this.errorText(e) : e.message
          this.previewed=null;this.reviewedPayload=null;this.outcomeUncertain=false
          clearLifecyclePending(user, school); this.pendingOperation = null
          if(e.response){this.targetClass='';await this.loadTargetClasses();await this.loadOverview()}
        }
      } finally { if (scope === this.accountScope) this.loading = false }
    },
    async selectFailed() {
      const receipt=this.result, scope=this.accountScope
      if (!receipt || this.loading) return
      const context=receipt.context
      if (context?.source) {
        this.sourceYear=context.source.year
        await this.$nextTick()
        await this.loadSourceClasses()
        if (scope !== this.accountScope || this.disposed) return
        if (context.target?.year && context.target.year !== context.source.year) this.transitionTargetYear=context.target.year
        this.action=receipt.payload.action
        this.note=receipt.payload.note || ''
        await this.$nextTick()
        this.sourceClass=context.source.id
        this.targetClass=context.target?.id || ''
      }
      await this.loadStudents()
      if (scope !== this.accountScope || this.disposed) return
      const failed=new Set(receipt.failed.map(f=>f.student_id))
      this.selectedStudents=this.students.filter(s=>failed.has(s.student)).map(s=>s.student)
      this.resetDetails()
      this.detailMode='REMAINING';this.previewed=null;this.reviewedPayload=null
      if (!this.selectedStudents.length) this.pageError='None of these failures is currently eligible in the reviewed source class. Review the current student placement before starting another operation.'
      this.$nextTick(()=>this.$refs.classManager?.scrollIntoView?.({block:'start'}))
    },
    errorText(e) {
      const d = e?.response?.data
      if (!d) return 'Something went wrong. Please try again.'
      if (typeof d === 'string') return d
      if (d.detail) return d.detail
      if (d.error) return d.error
      return Object.values(d).flat().join(' ')
    },

    studentName(id) {
      const s = this.students.find((x) => x.student === id)
      return s ? s.student_name : this.studentLabels[id] || `Student ${id}`
    },

    applyDefaultTargetYear() {
      if (!this.requiresTarget) {
        this.targetYear = ''
        return
      }
      const options = this.targetYears
      this.targetYear = !options.length ? '' : this.action === 'TRANSFER' ? this.sourceYear : this.transitionTargetYear || options[0].id
    },

    async loadAcademicYears() {
      const generation = ++this.academicLoadId, scope = this.accountScope
      try {
        const years = unwrap(await fetchAcademicYears())
        if (generation === this.academicLoadId && scope === this.accountScope) this.academicYears = years
      } catch (e) {
        if (generation === this.academicLoadId && scope === this.accountScope) this.pageError = this.errorText(e)
      }
    },

    async loadSourceClasses() {
      if (!this.sourceYear) return
      const generation = ++this.sourceLoadId
      const year = this.sourceYear
      this.sourceClasses = []
      try {
        const classes = unwrap(await fetchClassInstances({ academic_year: year }))
        if (generation === this.sourceLoadId && year === this.sourceYear) this.sourceClasses = classes
      } catch (e) {
        if (generation === this.sourceLoadId) this.pageError = this.errorText(e)
      }
    },

    async loadTargetClasses() {
      const generation = ++this.targetLoadId
      this.targetClasses = []
      if (!this.targetYear) {
        this.targetClasses = []
        return
      }
      try {
        const year = this.targetYear
        const classes = unwrap(await fetchClassInstances({ academic_year: year }))
        if (generation === this.targetLoadId && year === this.targetYear) this.targetClasses = classes
      } catch (e) {
        if (generation === this.targetLoadId) this.pageError = this.errorText(e)
      }
    },

    async loadStudents({ resetResult = false } = {}) {
      const id = Number(this.sourceClass)
      if (!id) return
      const generation = ++this.studentLoadId
      this.studentsLoading = true
      this.rosterError = ''
      this.students = []
      this.selectedStudents = []
      if (resetResult) this.result = null
      try {
        const data = await fetchEnrollments({ class_instance: id, active_only: true, placement_consistent: true, compact_roster: true })
        if (generation !== this.studentLoadId || id !== Number(this.sourceClass)) return
        this.students = unwrap(data)
        for (const student of this.students) this.studentLabels[student.student] = student.student_name
      } catch (e) {
        if (generation === this.studentLoadId) this.rosterError = e?.response ? this.errorText(e) : e.message || 'The complete roster could not be loaded. Refresh before selecting students.'
      } finally {
        if (generation === this.studentLoadId) this.studentsLoading = false
      }
    },

    toggleAll() {
      this.selectedStudents = this.allSelected ? [] : this.students.map((s) => s.student)
    },

    async run(dryRun) {
      if (!this.canSubmit || this.loading || this.studentsLoading || this.outcomeUncertain) return
      if (!dryRun) {
        if (!this.previewed || !this.reviewedPayload) return
        // Submit the exact reviewed IDs/intent, never rebuild from a refreshed roster.
        await this.executeReviewed({...this.reviewedPayload, operation_id: crypto.randomUUID(), dry_run: false})
        return
      }
      this.loading = true
      const signature = this.payloadSignature, scope = this.accountScope
      const selected = [...new Set(this.selectedStudents)]
      try {
        const payload = {
          source_class_instance: Number(this.sourceClass),
          student_ids: selected,
          expected_enrollment_ids: Object.fromEntries(selected.map((id) => [id, this.students.find((s) => s.student === id).id])),
          action: this.action,
          dry_run: dryRun,
        }
        if (this.requiresTarget) payload.target_class_instance = Number(this.targetClass)
        if (this.note.trim()) payload.note = this.note.trim()

        const res = await promoteStudents(payload)
        if (signature !== this.payloadSignature || scope !== this.accountScope) return
        if (this.requiresTarget) {
          const selectedTarget=this.targetClasses.find(c=>c.id===Number(this.targetClass))
          const identity=res.target_identity
          if (!identity || !selectedTarget || identity.academic_year!==Number(this.targetYear) ||
              identity.class_level!==selectedTarget.class_level || identity.stream!==selectedTarget.stream) {
            this.pageError='The destination changed since the class list loaded. Choose the refreshed destination and preview again.'
            this.targetClass='';await this.loadTargetClasses();return
          }
        }
        this.previewed = res
        this.reviewedPayload = JSON.parse(JSON.stringify({...payload, dry_run:false}))
        if (this.requiresTarget && res.target_identity) this.reviewedPayload.expected_target_identity=res.target_identity
      } catch (e) {
        if (scope === this.accountScope) this.pageError = this.errorText(e)
      } finally {
        if (scope === this.accountScope) this.loading = false
      }
    },

    openGenerateModal() {
      this.showGenerateModal = true
      this.$nextTick(()=>this.$refs.yearDialog?.focus?.())
    },
    closeGenerateModal() {
      if (this.loading) return
      this.showGenerateModal = false
      this.$nextTick(()=>this.$refs.structureButton?.focus?.())
    },
    trapStructureFocus(event) {
      const dialog=this.$refs.yearDialog
      const elements=dialog?.querySelectorAll('select:not(:disabled), button:not(:disabled)') || []
      if (!elements.length) return
      const first=elements[0],last=elements[elements.length-1],active=dialog.ownerDocument.activeElement
      if (event.shiftKey && (active===first || active===dialog)) {event.preventDefault();last.focus()}
      else if (!event.shiftKey && (active===last || active===dialog)) {event.preventDefault();first.focus()}
    },

    async generateStructure() {
      if (this.loading) return
      const { source_year, target_year } = this.generateForm
      if (!source_year || !target_year) return this.toast.error('Choose both years.')
      if (source_year === target_year) return this.toast.error('The two years must be different.')
      this.loading = true
      try {
        const res = await generateNextYearStructure({
          source_academic_year: source_year,
          target_academic_year: target_year,
        })
        this.toast.success(`Created ${res.created.length}, skipped ${res.skipped.length}`)
        this.showGenerateModal = false
        await this.loadSourceClasses()
        await this.loadTargetClasses()
      } catch (e) {
        this.toast.error(this.errorText(e))
      } finally {
        this.loading = false
      }
    },
  },

  async mounted() {
    this.pendingOperation = readLifecyclePending(this.auth.user?.id, this.schoolId)
    this.outcomeUncertain = !!this.pendingOperation
    await this.initializeScope()
  },
  beforeUnmount() {
    this.disposed = true
    this.academicLoadId++; this.sourceLoadId++; this.targetLoadId++; this.studentLoadId++
    this.overviewLoadId++; this.detailsLoadId++; this.recentLoadId++
  },
}
</script>

<style scoped>
.promotions-page { min-width: 0; }
.promotions-page section { scroll-margin-top: 5rem; }
.promotions-page select, .promotions-page input { min-width: 0; max-width: 100%; }
.promotions-page th, .promotions-page td { overflow-wrap: anywhere; }
.promotions-page .portal-table-scroll table { min-width: 620px; }
.promotions-page .portal-table-scroll { position: relative; border-color: #e5e7eb; }
.promotions-page tr { border-color: #e5e7eb; }
.promotions-page thead th { white-space: nowrap; overflow-wrap: normal; }
.promotions-page :is(select, input:not([type="checkbox"])) { border-color: #d1d5db; }
.portal-dialog-overlay { padding: 1rem; z-index: 70; }
.portal-dialog { max-height: calc(100dvh - 2rem); overflow-y: auto; }
</style>
