<template>
  <section class="institution-report" aria-label="Authorized school reporting" :aria-busy="loading">
    <div class="ins-page-heading"><div><p class="ins-eyebrow">{{ capability==='director'?'Institution overview':'Consolidated school reporting' }}</p><h1>{{ pages[section] }}</h1></div><div v-if="context.features.institutional_reporting" class="ins-heading-actions"><button class="ins-button secondary" :aria-expanded="controlsOpen" aria-controls="institution-report-settings" @click="controlsOpen=!controlsOpen"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 7h16M4 17h16M8 4v6M16 14v6"/></svg>{{ section==='reports'?'Report settings':'Change view' }}</button><button v-if="report&&section==='finance'" class="ins-button" :disabled="exporting" @click="exportCsv()">{{ exporting?'Preparing…':'Export CSV' }} ↓</button></div></div>
    <div v-if="context.features.institutional_reporting" class="ins-scope-bar"><span><i aria-hidden="true"/>{{ selected.length }} {{ selected.length===1?'school':'schools' }} selected</span><span v-if="section!=='schools'">{{ dateRange(report?.period.from||fromDate,report?.period.to||toDate) }} <span class="ins-scope-basis">· cash & attendance</span></span><span v-if="section==='schools'">Current school records · each school’s selected term</span><span v-if="report" class="ins-updated">Updated {{ generated }}</span></div>
    <section v-if="controlsOpen&&context.features.institutional_reporting" id="institution-report-settings" class="ins-panel institution-controls" aria-label="Report settings"><div class="ins-panel-heading"><div><h2>Choose your view</h2><p>Cash dates, school terms and salary periods are independent.</p></div><button class="ins-text-button" @click="controlsOpen=false">Close settings</button></div>
      <form class="institution-filters" @submit.prevent="loadReport">
        <fieldset v-if="schools.length>1" class="ins-school-filter"><legend>Schools to include</legend><label v-for="s in schools" :key="s.school_id"><input type="checkbox" v-model="selected" :value="s.school_id">{{ s.school_name }}</label></fieldset>
        <div class="ins-filter-grid"><label>Cash & attendance period<select :value="preset" @change="setPreset($event.target.value)"><option v-if="commonTerm&&commonTerm.start_date<=today" value="term">Selected term dates</option><option value="month">This month</option><option value="year">This year</option><option value="custom">Custom dates</option></select></label><label>From<input type="date" v-model="fromDate" required @input="preset='custom'"></label><label>Through<input type="date" v-model="toDate" :min="fromDate" required @input="preset='custom'"></label></div>
        <details class="ins-details"><summary>School terms</summary><p>Each school starts with its configured official or uniquely compatible term. Change a school’s term to review a different period.</p><div class="ins-filter-grid"><label v-for="s in chosen" :key="s.school_id">{{ s.school_name }}<select v-model="terms[s.school_id]"><option value="">Current configured term</option><option v-for="t in catalog.find(c=>c.school_id===s.school_id)?.terms||[]" :key="t.id" :value="t.id">{{ t.name }} · {{ t.year }} ({{ t.start_date }} – {{ t.end_date }})</option></select></label></div></details>
        <details v-if="['overview','finance','reports'].includes(section)" class="ins-details" :open="salaryOpen"><summary>Salary period</summary><p>Approved runs for this salary period. Settlement includes their confirmed payments regardless of cash dates.</p><div class="ins-filter-grid"><label>Salary year<input type="number" min="2000" max="9999" v-model="salaryYear" placeholder="All approved years"></label><label>Salary month<select v-model="salaryMonth"><option value="">All months</option><option v-for="month in 12" :key="month" :value="month">{{ monthName(month) }}</option></select></label><p class="ins-caption">Clear the year and choose all months to review all approved salary runs.</p></div></details>
        <div class="ins-filter-actions"><button class="ins-button" :disabled="loading||!selected.length">{{ loading?'Loading…':'Apply view' }}</button><p v-if="!selected.length" class="ins-caption">Select at least one school.</p><p v-else class="ins-caption">Current balances remain current when cash dates change.</p></div>
      </form>
    </section>
    <div v-if="error" class="ins-error" role="alert"><div><strong>We couldn’t load this view</strong><p>{{ error }}</p></div><button class="ins-button secondary" @click="loadReport">Try again</button></div>
    <div v-if="!schools.length" class="ins-panel ins-empty" role="status"><strong>No authorized schools</strong><p>Ask Quantum Ripple platform administration to review your school assignments.</p></div>
    <template v-else-if="!context.features.institutional_reporting"><p class="ins-note" role="status">Institutional reporting is awaiting platform activation. Your school workspaces are available below.</p><SchoolsView :schools="schools" :switching="context.switching" @manage="manage"/></template>
    <div v-else-if="loading" class="ins-loading" role="status"><span class="sr-only">Loading school reports…</span><div class="ins-stats"><div v-for="n in 4" :key="n" class="ins-skeleton ins-skeleton-stat"/></div><div class="ins-skeleton ins-skeleton-chart"/><p>Loading school reports…</p></div>
    <template v-else-if="report">
      <OverviewView v-if="section==='overview'" :report="report" :switching="context.switching" @manage="manage" @navigate="navigate" @payroll="openPayroll"/>
      <SchoolsView v-else-if="section==='schools'" :report="report" :schools="schools" :switching="context.switching" @manage="manage"/>
      <FinanceView v-else-if="section==='finance'" :report="report" :initial-view="financeView" @salary-period="openSalary"/>
      <AcademicsView v-else-if="section==='academics'" :report="report" :switching="context.switching" @manage="manageResults"/>
      <ReportsView v-else :report="report" :exporting="exporting" @export="exportCsv" @filters="controlsOpen=true"/>
      <details class="ins-definitions"><summary>About this report & metric definitions</summary><p>Current snapshots generated {{ generated }} (Nairobi time). Cash dates do not reconstruct past balances. Staff counts are employment records, not unique people across schools.</p><dl><template v-for="(d,key) in report.definitions" :key="key"><dt>{{ d.label }}</dt><dd>{{ d.basis }}</dd></template></dl><p>Definition {{ report.definition_version }} · Access verified when generated.</p></details>
    </template>
    <div v-else-if="!error" class="ins-panel ins-empty" role="status"><strong>Choose a reporting view</strong><p>Select at least one school and apply your view.</p><button class="ins-button secondary" @click="controlsOpen=true">Open settings</button></div>
  </section>
</template>
<script setup>
import { computed,ref } from 'vue'
import { useRouter } from 'vue-router'
import { useInstitutionalReport } from './useInstitutionalReport.js'
import { dateRange } from './format.js'
import OverviewView from './views/OverviewView.vue'
import SchoolsView from './views/SchoolsView.vue'
import FinanceView from './views/FinanceView.vue'
import AcademicsView from './views/AcademicsView.vue'
import ReportsView from './views/ReportsView.vue'
const props=defineProps({capability:{type:String,default:'director'},section:{type:String,default:'overview'}})
const {context,schools,selected,terms,catalog,fromDate,toDate,salaryYear,salaryMonth,report,loading,exporting,error,controlsOpen,preset,chosen,commonTerm,today,setPreset,loadReport,exportCsv,manage}=useInstitutionalReport(props)
const router=useRouter(),salaryOpen=ref(false),financeView=ref('collection')
const pages={overview:'Your schools, at a glance',schools:'Your schools',finance:'Financial overview',academics:'Academics & attendance',reports:'Reports'}
const generated=computed(()=>report.value?new Date(report.value.generated_at).toLocaleString('en-KE',{timeZone:'Africa/Nairobi',hour:'2-digit',minute:'2-digit',day:'numeric',month:'short'}):'')
const monthName=m=>new Date(2026,m-1).toLocaleString('en-KE',{month:'long'})
function navigate(section){return router.push({name:props.capability==='director'?'DirectorPortal':'PrincipalInstitutionalReports',params:{section}})}
function openPayroll(){financeView.value='payroll';void navigate('finance')}
function openSalary(){salaryOpen.value=true;controlsOpen.value=true}
async function manageResults(id){if(await context.enterWorkspace('principal',id))await router.push({name:'ClassResultsView'})}
</script>
