<template>
  <p v-if="!report.comparability.term" class="ins-note">Term dates differ or are missing. Collection is shown for each school; a combined term total is unavailable.</p>
  <div class="portal-table-scroll" tabindex="0" role="region" aria-label="Term fee collection by school">
    <table><thead><tr><th>School / term</th><th>Total fees billed</th><th>Payments toward term fees</th><th>Outstanding term fees</th><th>Collection</th></tr></thead>
      <tbody><tr v-for="s in report.schools" :key="s.school_id"><th>{{ s.school_name }}<small>{{ termLabel(s.period) }}</small></th><td>{{ money(s.metrics.term.invoiced) }}</td><td>{{ money(s.metrics.term.applied) }}</td><td class="ins-outstanding">{{ money(s.metrics.term.outstanding) }}</td><td><span class="ins-rate">{{ percentage(s.metrics.term.rate) }}</span><span class="ins-progress" aria-hidden="true"><i :style="{width:clampRate(s.metrics.term.rate)+'%'}" /></span></td></tr></tbody>
      <tfoot v-if="report.comparability.term"><tr><th>All selected schools</th><td>{{ money(report.totals.term.invoiced) }}</td><td>{{ money(report.totals.term.applied) }}</td><td>{{ money(report.totals.term.outstanding) }}</td><td>{{ percentage(report.totals.term.rate) }}</td></tr></tfoot>
    </table>
  </div>
</template>
<script setup>
import { money,percentage,termLabel,clampRate } from '../format.js'
defineProps({report:Object})
</script>
