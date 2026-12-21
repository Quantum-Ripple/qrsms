<template>
  <div class="ins-section-toolbar"><p>{{ rows.length }} {{ rows.length===1?'school':'schools' }} <span v-if="report">· {{ number(report.totals.learners) }} active students · {{ number(report.totals.employment) }} active staff</span></p><label v-if="schools.length>1" class="ins-search"><span class="sr-only">Find a school</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input v-model="search" type="search" placeholder="Find a school…"></label></div>
  <div class="ins-school-grid institution-directory">
    <article v-for="s in rows" :key="s.school_id" class="ins-panel ins-school-card"><div class="ins-school-card-heading"><span class="ins-school-avatar">{{ initials(s.school_name) }}</span><span class="ins-tag">{{ s.group?.name || 'Independent school' }}</span></div><h2>{{ s.school_name }}</h2><p class="ins-caption">{{ [s.city,s.county!==s.city?s.county:''].filter(Boolean).join(', ') || 'Location not recorded' }}</p>
      <template v-if="s.metrics"><div class="ins-school-counts"><div><strong>{{ number(s.metrics.learners) }}</strong><span>Active students</span></div><div><strong>{{ number(s.metrics.employment) }}</strong><span>Active staff</span></div></div><div class="ins-school-fees"><div><span>Term collection</span><strong>{{ percentage(s.metrics.term.rate) }}</strong></div><span class="ins-progress" aria-hidden="true"><i :style="{width:clampRate(s.metrics.term.rate)+'%'}" /></span><p>{{ termLabel(s.period) }}</p></div><dl class="ins-key-values"><div><dt>Outstanding term fees</dt><dd>{{ money(s.metrics.term.outstanding) }}</dd></div><div><dt>All-term invoice balance</dt><dd>{{ money(s.metrics.invoice_balance) }}</dd></div><div><dt>Released exams in term</dt><dd>{{ s.metrics.released_exams ?? 'Unavailable' }}</dd></div></dl></template>
      <button class="ins-button" :disabled="switching" @click="$emit('manage',s.school_id)">Manage school <span class="sr-only">{{ s.school_name }}</span> →</button>
    </article>
  </div>
  <p v-if="!rows.length" class="ins-empty">No schools match “{{ search }}”. Try another name or location.</p>
</template>
<script setup>
import { computed,ref } from 'vue'
import { money,number,percentage,termLabel,clampRate,initials } from '../format.js'
const props=defineProps({report:Object,schools:Array,switching:Boolean});defineEmits(['manage'])
const search=ref('')
const rows=computed(()=>(props.report?.schools||props.schools).filter(s=>[s.school_name,s.city,s.county].join(' ').toLowerCase().includes(search.value.toLowerCase())))
</script>
