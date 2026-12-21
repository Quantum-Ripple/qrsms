<template>
  <div class="ins-stats">
    <StatCard label="Payments received" :value="money(report.totals.receipts)" hint="Receipt dates" tone="green" symbol="↙" />
    <StatCard label="Outstanding term fees" :value="money(report.totals.term.outstanding)" :hint="report.comparability.term?'School and transport fees · selected terms':'See each school’s term below'" tone="orange" symbol="◷" />
    <StatCard label="Active students" :value="number(report.totals.learners)" :hint="report.schools.length+' schools · current active records'" symbol="♧" />
    <StatCard label="Active staff" :value="number(report.totals.employment)" hint="Teaching and non-teaching employment records" tone="purple" symbol="♧" />
  </div>
  <div class="ins-grid ins-grid--wide">
    <article class="ins-panel"><div class="ins-panel-heading"><div><h2>Payments over time</h2><p>KES</p></div><button class="ins-text-button" @click="$emit('navigate','finance')">View finance →</button></div>
      <ReportChart v-if="report.trend.length" title="Monthly payments received" :labels="months" :series="[{label:'Payments received',values:report.trend.map(t=>t.receipts),color:'#10b981'}]" type="line" />
      <div v-else class="ins-empty"><strong>No payments in these dates</strong><p>Choose another period to review recorded payments.</p></div>
    </article>
    <article class="ins-panel ins-collection-summary"><div class="ins-panel-heading"><div><h2>Term collection</h2></div></div>
      <template v-if="report.comparability.term"><div class="ins-ring" :style="{'--collection':clampRate(report.totals.term.rate)+'%'}"><div><strong>{{ report.totals.term.rate==null?'—':percentage(report.totals.term.rate) }}</strong><span>{{ report.totals.term.rate==null?'No fees billed':'collected' }}</span></div></div><dl class="ins-key-values"><div><dt>Total fees billed</dt><dd>{{ money(report.totals.term.invoiced) }}</dd></div><div><dt>Payments toward term fees</dt><dd>{{ money(report.totals.term.applied) }}</dd></div></dl></template>
      <div v-else class="ins-empty"><strong>School terms differ</strong><p>Review collection school by school below.</p></div>
    </article>
  </div>
  <article class="ins-panel"><div class="ins-panel-heading"><div><h2>How your schools are doing</h2></div><button class="ins-text-button" @click="$emit('navigate','schools')">All schools →</button></div>
    <div class="ins-school-overview"><article v-for="s in report.schools" :key="s.school_id"><div class="ins-school-title"><span class="ins-school-avatar">{{ initials(s.school_name) }}</span><div><h3>{{ s.school_name }}</h3><p>{{ termLabel(s.period) }} · {{ number(s.metrics.learners) }} students</p></div></div><div class="ins-school-collection"><strong>{{ percentage(s.metrics.term.rate) }} <small>collected</small></strong><span class="ins-progress" aria-hidden="true"><i :style="{width:clampRate(s.metrics.term.rate)+'%'}" /></span><p>{{ money(s.metrics.term.outstanding) }} outstanding</p></div><button class="ins-button secondary" :disabled="switching" @click="$emit('manage',s.school_id)">Manage school <span class="sr-only">{{ s.school_name }}</span> →</button></article></div>
  </article>
  <div v-if="Number(report.totals.payroll_outstanding)>0" class="ins-attention"><span class="ins-attention-icon" aria-hidden="true">!</span><div><strong>{{ money(report.totals.payroll_outstanding) }} in approved salary payments outstanding</strong><p>{{ salaryLabel }}</p></div><button class="ins-text-button" @click="$emit('payroll')">Review payroll →</button></div>
</template>
<script setup>
import { computed } from 'vue'
import StatCard from '../components/StatCard.vue'
import ReportChart from '../components/ReportChart.vue'
import { money,number,percentage,termLabel,clampRate,initials } from '../format.js'
const props=defineProps({report:Object,switching:Boolean});defineEmits(['manage','navigate','payroll'])
const salaryLabel=computed(()=>{const p=props.report.period;return `${p.salary_month?new Date(2026,p.salary_month-1).toLocaleString('en-KE',{month:'long'}):'All months'} ${p.salary_year||'· all years'}`})
const months=computed(()=>props.report.trend.map(t=>new Date(t.month+'-01T12:00:00').toLocaleDateString('en-KE',{month:'short',year:'2-digit'})))
</script>
