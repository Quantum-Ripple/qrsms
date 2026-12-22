<template>
  <div class="expense-analysis portal-page min-w-0 space-y-4">
    <header class="portal-toolbar flex flex-wrap items-start justify-between gap-3">
      <div><h1 class="text-xl font-semibold">Expenditure Analysis</h1><p class="mt-1 text-sm text-slate-500">Understand recorded spending and actual fee collections.</p></div>
      <div class="flex flex-wrap gap-2"><button class="ea-button" :disabled="!report || loading || Boolean(exporting)" @click="exportReport('xlsx')">{{ exporting === 'xlsx' ? 'Preparing Excel…' : 'Export analysis Excel' }}</button><button class="ea-button" :disabled="!report || loading || Boolean(exporting)" @click="exportReport('pdf')">{{ exporting === 'pdf' ? 'Preparing PDF…' : 'Export analysis PDF' }}</button></div>
    </header>
    <form class="ea-panel" @submit.prevent="load()">
      <div class="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label class="ea-label">Reporting period<select v-model="filters.period" class="ea-input" @change="selectPeriod"><option v-for="option in periodOptions" :key="option.value" :value="option.value">{{ option.label }}</option><option value="custom">Custom dates</option><option value="all">All available dates</option></select></label>
        <label class="ea-label">Compare with<select v-model="filters.comparison" class="ea-input"><option value="none">No comparison</option><option v-for="option in comparisonOptions" :key="option.value" :value="option.value">{{ comparisonNames[option.value] }} · {{ option.period.label }}</option><option value="selected">Choose a comparison period</option></select></label>
        <label class="ea-label">Trend grouping<select v-model="filters.grouping" class="ea-input"><option value="">Automatic</option><option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option><option value="term">Academic terms</option><option value="year">Academic years</option></select></label>
        <button class="ea-button" :disabled="loading">Refresh analysis</button>
      </div>
      <div v-if="filters.period === 'custom'" class="mt-3 grid gap-3 sm:grid-cols-2"><label class="ea-label">Reporting from<input v-model="filters.date_from" class="ea-input" type="date" required /></label><label class="ea-label">Reporting through<input v-model="filters.date_to" class="ea-input" type="date" :min="filters.date_from" required /></label></div>
      <div v-if="filters.comparison === 'selected'" class="mt-3 grid gap-3 border-t pt-3 sm:grid-cols-3"><label class="ea-label">Comparison period<select v-model="filters.compare_period" class="ea-input"><option disabled value="">Select comparison</option><option v-for="option in periodOptions" :key="option.value" :value="option.value">{{ option.label }}</option><option value="custom">Custom comparison dates</option></select></label><template v-if="filters.compare_period === 'custom'"><label class="ea-label">Comparison from<input v-model="filters.compare_date_from" class="ea-input" type="date" required /></label><label class="ea-label">Comparison through<input v-model="filters.compare_date_to" class="ea-input" type="date" :min="filters.compare_date_from" required /></label></template></div>
    </form>
    <p v-if="exportError" role="alert" class="rounded bg-red-50 p-3 text-sm text-red-700">{{ exportError }}</p>
    <div v-if="loading" role="status" class="ea-panel py-12 text-center text-sm text-slate-500">Loading expenditure analysis…</div>
    <div v-else-if="error" role="alert" class="ea-panel bg-red-50 text-sm text-red-700"><p class="whitespace-pre-line">{{ error }}</p><button class="mt-3 underline" @click="load()">Retry</button> <button class="ml-4 underline" @click="filters.period = 'all'; selectPeriod()">Show all dates</button></div>
    <template v-else-if="report">
      <div class="rounded-lg border border-blue-100 bg-blue-50 p-4 text-sm text-slate-700">
        <p class="font-medium">{{ periodText(report.period) }}</p>
        <p class="mt-1 text-xs text-slate-500">Figures as of {{ new Date(report.generated_at).toLocaleString() }}. Use Refresh analysis to update.</p>
        <p v-if="report.comparison" class="mt-1">Compared with {{ periodText(report.comparison.period) }}</p>
        <p class="mt-2 text-xs">{{ report.definitions.difference }}</p>
        <p v-for="warning in report.warnings" :key="warning" class="mt-2 text-xs">{{ warning }}</p>
      </div>
      <section aria-label="Financial overview" class="grid gap-3 min-[440px]:grid-cols-2 xl:grid-cols-4">
        <article v-for="card in cards" :key="card.key" class="ea-panel">
          <h2 class="text-xs font-medium text-slate-500">{{ card.label }}</h2>
          <button v-if="card.key === 'expenditure'" class="ea-value text-left text-blue-700 underline decoration-blue-200 underline-offset-4" @click="drilldown()">{{ expenseMoney(report.overview[card.key]) }}</button>
          <p v-else class="ea-value">{{ card.ratio ? ratio(report.overview[card.key]) : expenseMoney(report.overview[card.key]) }}</p>
          <p class="mt-2 text-xs text-slate-500">{{ card.note }}</p>
          <p v-if="report.comparison" class="mt-2 text-xs text-slate-600">Comparison: {{ card.ratio ? ratio(report.comparison.overview[card.key]) : expenseMoney(report.comparison.overview[card.key]) }}</p>
        </article>
      </section>
      <section v-if="report.comparison" class="ea-panel">
        <h2 class="ea-title">Overall expenditure comparison</h2>
        <div class="ea-table-wrap"><table><thead><tr><th>Comparison expenditure</th><th>Selected expenditure</th><th>Difference (KES)</th><th>Change</th></tr></thead><tbody><tr><td><button class="ea-link" @click="drilldown({}, true)">{{ expenseMoney(report.comparison.overview.expenditure) }}</button></td><td><button class="ea-link" @click="drilldown()">{{ expenseMoney(report.overview.expenditure) }}</button></td><td>{{ expenseMoney(report.comparison.change.difference) }}</td><td>{{ changeText(report.comparison.change) }}</td></tr></tbody></table></div>
        <p class="ea-hint">A positive change means higher recorded spending. Changes do not indicate whether spending was beneficial.</p>
      </section>
      <section id="expense-category-analysis" class="ea-panel">
        <div class="flex flex-wrap items-center justify-between gap-3"><div><h2 class="ea-title">Where the money goes</h2><p class="ea-hint">All recorded categories, including archived and school-defined categories. Select an amount to inspect its records.</p></div><label class="ea-label">Order categories<select v-model="categorySort" class="ea-input"><option value="amount">Highest expenditure</option><template v-if="report.comparison"><option value="increase">Largest increase</option><option value="decrease">Largest decrease</option></template></select></label></div>
        <div v-if="categoryChart.length" class="mx-auto my-4 max-w-xl"><ReportChart title="Expenditure by category" type="doughnut" :labels="categoryChart.map(r => r.name)" :series="[{ label: 'Recorded expenditure', values: categoryChart.map(r => r.amount) }]" selectable @select="index => drilldown(categoryChart[index].drilldown, false, null, categoryChart[index].name)" /></div>
        <p v-else class="py-6 text-sm text-slate-500">No active expenditure was recorded for the selected dates.</p>
        <div class="ea-table-wrap" tabindex="0" aria-label="Category expenditure and comparison"><table><thead><tr><th>Category</th><th>Selected (KES)</th><th>Share</th><th>Records</th><template v-if="report.comparison"><th>Comparison (KES)</th><th>Difference (KES)</th><th>Change</th></template><th>School-wide KES / student</th></tr></thead><tbody><tr v-for="row in categories" :key="row.key"><th>{{ row.name }}</th><td><button class="ea-link" @click="drilldown(row.drilldown, false, null, row.name)">{{ expenseMoney(row.amount) }}</button></td><td>{{ ratio(row.percentage) }}</td><td>{{ row.record_count }}</td><template v-if="report.comparison"><td><button class="ea-link" @click="drilldown(row.drilldown, true, null, row.name + ' · comparison')">{{ expenseMoney(row.previous_amount) }}</button></td><td>{{ expenseMoney(row.change.difference) }}</td><td>{{ changeText(row.change) }}</td></template><td>{{ row.per_student == null ? 'Unavailable' : expenseMoney(row.per_student) }}</td></tr></tbody><tfoot><tr><th>Total</th><td><button class="ea-link" @click="drilldown()">{{ expenseMoney(report.overview.expenditure) }}</button></td><td>{{ Number(report.overview.expenditure) ? '100%' : 'N/A' }}</td><td>{{ report.overview.record_count }}</td><template v-if="report.comparison"><td>{{ expenseMoney(report.comparison.overview.expenditure) }}</td><td>{{ expenseMoney(report.comparison.change.difference) }}</td><td>{{ changeText(report.comparison.change) }}</td></template><td>{{ report.population.available ? expenseMoney(report.population.per_student) : 'Unavailable' }}</td></tr></tfoot></table></div>
      </section>
      <section class="ea-panel">
        <h2 class="ea-title">Expenditure over time</h2><p class="ea-hint">{{ groupingNames[report.grouping] }} · Select an interval to open its expenditure records. Partial intervals use the reporting date boundaries.</p>
        <ReportChart v-if="report.trends.length" title="Expenditure over time" type="line" :labels="trendLabels" :series="[{ label: 'Recorded expenditure', values: report.trends.map(r => r.expenditure) }]" selectable @select="openInterval" />
        <p v-else class="ea-hint py-6">No dated records are available.</p>
      </section>
      <section class="ea-panel">
        <h2 class="ea-title">Actual collections versus expenditure</h2><p class="ea-hint">Posted fee receipts by receipt date and active expenses by expenditure date. Both series use the same intervals.</p>
        <ReportChart v-if="report.trends.length" title="Actual collections versus expenditure" :labels="trendLabels" :series="[{ label: 'Actual collections', values: report.trends.map(r => r.collections), color: '#2563eb' }, { label: 'Recorded expenditure', values: report.trends.map(r => r.expenditure), color: '#f97316' }]" selectable @select="openInterval" />
        <div class="ea-table-wrap" tabindex="0" aria-label="Collections and expenditure intervals"><table><thead><tr><th>Interval</th><th>Dates</th><th>Collections (KES)</th><th>Expenditure (KES)</th><th>Difference (KES)</th><th>Expense / collections</th></tr></thead><tbody><tr v-for="row in report.trends" :key="row.key"><th><button class="ea-link text-left" @click="drilldown({}, false, row, row.label)">{{ row.label }}</button></th><td>{{ expenseDate(row.from) }} – {{ expenseDate(row.to) }}</td><td>{{ expenseMoney(row.collections) }}</td><td>{{ expenseMoney(row.expenditure) }}</td><td>{{ expenseMoney(row.difference) }}</td><td>{{ ratio(row.ratio) }}</td></tr></tbody><tfoot><tr><th>Total</th><td>{{ report.period.label }}</td><td>{{ expenseMoney(report.overview.collections) }}</td><td>{{ expenseMoney(report.overview.expenditure) }}</td><td>{{ expenseMoney(report.overview.collections_less_expenditure) }}</td><td>{{ ratio(report.overview.expenditure_collection_ratio) }}</td></tr></tfoot></table></div>
      </section>
      <section class="ea-panel">
        <h2 class="ea-title">School-wide expenditure per student</h2>
        <div class="mt-4 grid gap-4 sm:grid-cols-3"><div><p class="ea-hint">Recorded expenditure</p><p class="ea-value">{{ expenseMoney(report.overview.expenditure) }}</p></div><div><p class="ea-hint">Distinct retained {{ report.population.academic_year?.label || 'year' }} cohort</p><p class="ea-value">{{ report.population.count ?? 'Unavailable' }}</p></div><div><p class="ea-hint">Average per student</p><p class="ea-value">{{ report.population.available ? expenseMoney(report.population.per_student) : 'Unavailable' }}</p></div></div>
        <p class="ea-hint mt-4">{{ report.population.basis }}</p><p v-if="report.population.reason" class="ea-hint mt-2">{{ report.population.reason }}</p>
        <div v-if="report.comparison" class="mt-3 border-t pt-3 text-sm text-slate-600"><p>Comparison school-wide average: {{ report.comparison.population.available ? expenseMoney(report.comparison.population.per_student) : 'Unavailable' }} · Distinct {{ report.comparison.population.academic_year?.label || 'year' }} cohort: {{ report.comparison.population.count ?? 'Unavailable' }}.</p><p v-if="report.comparison.population.reason" class="mt-1 text-xs">{{ report.comparison.population.reason }}</p></div>
      </section>
      <section class="ea-panel">
        <div class="flex flex-wrap items-end justify-between gap-3"><div><h2 class="ea-title">Suppliers and payees</h2><p class="ea-hint">{{ report.definitions.suppliers }}</p></div><div class="flex flex-wrap gap-3"><label class="ea-label">Search suppliers<input v-model="filters.supplier_search" class="ea-input" type="search" maxlength="200" placeholder="Supplier / payee" /></label><label class="ea-label">Order suppliers<select v-model="filters.supplier_order" class="ea-input"><option value="amount">Highest expenditure</option><option value="count">Most transactions</option></select></label></div></div>
        <div v-if="leadingSuppliers.length" class="my-4"><ReportChart title="Leading suppliers by expenditure" :labels="leadingSuppliers.map(r => r.name)" :series="[{ label: 'Recorded expenditure', values: leadingSuppliers.map(r => r.amount) }]" selectable @select="index => drilldown(leadingSuppliers[index].drilldown, false, null, leadingSuppliers[index].name)" /><p class="ea-hint">Leading {{ leadingSuppliers.length }} suppliers in the selected order. The full matching breakdown appears below.</p></div>
        <p v-else class="py-6 text-sm text-slate-500">{{ filters.supplier_search ? 'No suppliers match this search.' : 'No supplier expenditure in this period.' }}</p>
        <div v-if="report.suppliers.length" class="ea-table-wrap" tabindex="0" aria-label="Supplier expenditure"><table><thead><tr><th>Supplier / payee</th><th>Total (KES)</th><th>Transactions</th><th>Average (KES)</th><th>Share of all expenditure</th><th>Most recent date</th></tr></thead><tbody><tr v-for="row in report.suppliers" :key="row.key"><th><button class="ea-link text-left" @click="drilldown(row.drilldown, false, null, row.name)">{{ row.name }}</button></th><td>{{ expenseMoney(row.amount) }}</td><td>{{ row.record_count }}</td><td>{{ expenseMoney(row.average) }}</td><td>{{ ratio(row.percentage) }}</td><td>{{ expenseDate(row.latest_date) }}</td></tr></tbody></table></div>
      </section>
      <details class="ea-panel text-sm text-slate-600"><summary class="cursor-pointer font-medium">Calculation definitions</summary><p v-for="(definition, key) in report.definitions" :key="key" class="mt-3">{{ definition }}</p><p class="mt-3 text-xs">Generated {{ new Date(report.generated_at).toLocaleString() }}. Refresh after changes made elsewhere.</p></details>
    </template>
  </div>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import { useExpenditureAnalysis } from './useExpenditureAnalysis'
import { expenseDate, expenseMoney } from '../../utils/expenditure'
import ReportChart from '../../institutional/components/ReportChart.vue'
const props = defineProps({ revision: { type: Number, default: 0 } })
const emit = defineEmits(['drilldown'])
const { filters, report, loading, error, exporting, exportError, categorySort, periodOptions, categories, load, selectPeriod, drilldown, exportReport } = useExpenditureAnalysis(props, emit)
const comparisonNames = { previous_term: 'Previous term', same_term_previous_year: 'Same term in previous academic year', previous_year: 'Previous academic year' }
const groupingNames = { day: 'Daily intervals', week: 'Weekly intervals', month: 'Monthly intervals', term: 'Configured academic term intervals', year: 'Configured academic year intervals' }
const comparisonOptions = ref([])
// Keep valid options visible while a comparison request is loading.
watch(report, value => { if (value) comparisonOptions.value = value.comparison_options })
watch(() => filters.period, () => { comparisonOptions.value = [] })
const cards = [
  { key: 'expenditure', label: 'Total recorded expenditure', note: 'Active expenditure records · Inspect records' },
  { key: 'collections', label: 'Actual fee collections', note: 'Posted receipts within the reporting dates' },
  { key: 'collections_less_expenditure', label: 'Collections less expenditure', note: 'Difference between the two recorded totals' },
  { key: 'expenditure_collection_ratio', label: 'Expenditure-to-collection ratio', note: 'N/A when actual collections are zero', ratio: true },
]
const categoryChart = computed(() => (report.value?.categories || []).filter(row => Number(row.amount) > 0))
const leadingSuppliers = computed(() => (report.value?.suppliers || []).slice(0, 8))
const trendLabels = computed(() => (report.value?.trends || []).map(row => `${row.label} (${row.from} – ${row.to})`))
const ratio = value => value == null ? 'N/A' : `${value}%`
const changeText = value => value?.label || (value?.percent == null ? 'N/A' : `${Number(value.percent) > 0 ? '+' : ''}${value.percent}%`)
const periodText = period => `${period.label}${period.from ? ` · ${expenseDate(period.from)} – ${expenseDate(period.to)}` : ''} · ${{ in_progress: 'In progress', upcoming: 'Upcoming', completed: 'Completed', all_dates: 'All available dates' }[period.state] || ''}`
function openInterval(index) { const row = report.value?.trends[index]; if (row) drilldown({}, false, row, row.label) }
</script>
<style scoped>
.ea-panel { min-width: 0; border: 1px solid #e2e8f0; border-radius: .65rem; padding: 1rem; background: white; }
.ea-title { font-size: 1rem; font-weight: 600; color: #1e293b; }
.ea-hint { margin-top: .3rem; font-size: .75rem; color: #64748b; line-height: 1.6; }
.ea-value { display: block; margin-top: .65rem; font-size: 1.2rem; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.ea-button { border: 1px solid #cbd5e1; border-radius: .375rem; padding: .55rem .75rem; font-size: .8125rem; background: white; color: #334155; }
.ea-button:disabled { opacity: .5; cursor: not-allowed; }
.ea-label { display: block; min-width: 0; font-size: .75rem; font-weight: 500; color: #475569; }
.ea-input { display: block; width: 100%; min-width: 0; margin-top: .35rem; border: 1px solid #cbd5e1; border-radius: .375rem; padding: .55rem .65rem; background: white; font-size: .8125rem; font-weight: 400; }
.ea-table-wrap { margin-top: 1rem; overflow: auto; }
.ea-table-wrap table, :deep(.ins-chart-values table) { width: 100%; border-collapse: collapse; text-align: left; font-size: .8rem; }
.ea-table-wrap th, .ea-table-wrap td, :deep(.ins-chart-values td), :deep(.ins-chart-values th) { border-bottom: 1px solid #e2e8f0; padding: .75rem; vertical-align: top; font-variant-numeric: tabular-nums; }
.ea-table-wrap thead, .ea-table-wrap tfoot { background: #f8fafc; }
.ea-table-wrap tbody th { max-width: 20rem; min-width: 10rem; overflow-wrap: anywhere; font-weight: 500; }
.ea-link { color: #1d4ed8; text-decoration: underline; text-underline-offset: 3px; }
:deep(.ins-chart) { position: relative; height: 290px; min-width: 0; margin-top: 1rem; }
:deep(.ins-chart--ring) { height: 250px; }
:deep(.ins-chart-legend) { max-height: 130px; overflow: auto; margin-top: 1rem; font-size: .75rem; }
:deep(.ins-chart-legend ul) { display: flex; flex-wrap: wrap; justify-content: center; gap: .5rem 1rem; }
:deep(.ins-chart-legend li) { display: flex; align-items: center; gap: .4rem; }
:deep(.ins-chart-legend i) { display: inline-block; width: .55rem; height: .55rem; border-radius: 50%; flex-shrink: 0; }
:deep(.ins-chart-values) { margin-top: .75rem; font-size: .75rem; color: #64748b; }
:deep(.ins-chart-values summary) { cursor: pointer; }
@media (max-width: 500px) { .ea-panel { padding: .8rem; } .ea-value { font-size: 1.05rem; } }
</style>
