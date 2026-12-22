<template>
  <div class="portal-page min-w-0 space-y-4">
    <header class="portal-toolbar flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0"><h1 class="text-xl font-semibold">{{ readOnly ? 'Expenditure Summary' : 'Expenditures' }}</h1><p class="mt-1 break-words text-xs text-slate-500">{{ data?.period?.label || 'Choose a reporting period' }}<span v-if="data?.period?.from"> · {{ expenseDate(data.period.from) }} – {{ expenseDate(data.period.to) }}</span></p></div>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="exp-button" :disabled="!data || loading || Boolean(exporting)" @click="exportReport('xlsx')">{{ exporting === 'xlsx' ? 'Preparing Excel…' : 'Export Excel' }}</button>
        <button type="button" class="exp-button" :disabled="!data || loading || Boolean(exporting)" @click="exportReport('pdf')">{{ exporting === 'pdf' ? 'Preparing PDF…' : 'Export PDF' }}</button>
        <template v-if="!readOnly"><button type="button" class="exp-button" :disabled="!categoriesReady" @click="categoryOpen = true">Manage Categories</button><button type="button" class="exp-button exp-primary" :disabled="!categoriesReady" @click="recordOpen = true">Record Expense</button></template>
      </div>
    </header>
    <div v-if="notice" role="status" class="flex items-start justify-between gap-3 rounded border border-green-200 bg-green-50 p-3 text-sm text-green-800"><p>{{ notice }}</p><button type="button" class="shrink-0 underline" @click="notice = ''">Dismiss</button></div>
    <div v-if="categoryError" role="alert" class="rounded bg-red-50 p-3 text-sm text-red-700">{{ categoryError }} <button class="underline" @click="loadCategories">Retry categories</button></div>
    <p v-if="exportError" role="alert" class="rounded bg-red-50 p-3 text-sm text-red-700">{{ exportError }}</p>
    <section aria-label="Expenditure register summary" class="grid grid-cols-1 gap-3 min-[390px]:grid-cols-2 xl:grid-cols-4">
      <article class="exp-stat"><h2>Total expenditure</h2><p>{{ data ? expenseMoney(data.summary.total_expenditure) : '—' }}</p><span>Active records · KES</span></article>
      <article class="exp-stat"><h2>Expenditure records</h2><p>{{ data?.summary?.record_count ?? '—' }}</p><span v-if="data">{{ data.summary.active_count }} active · {{ data.summary.voided_count }} voided</span><span v-else>Matching records</span></article>
      <article class="exp-stat"><h2>Highest spending category</h2><p class="exp-category-stat">{{ data?.summary?.highest_category?.name || (data ? 'No active expenditure' : '—') }}</p><span>{{ data?.summary?.highest_category ? expenseMoney(data.summary.highest_category.amount) : 'Active records' }}</span></article>
      <article class="exp-stat"><h2>Average per expense</h2><p>{{ data ? expenseMoney(data.summary.average_expenditure) : '—' }}</p><span>Active records only</span></article>
    </section>
    <section class="min-w-0 rounded-lg border bg-white">
      <form class="border-b p-3 sm:p-4" @submit.prevent="applyFilters">
        <p v-if="filters.supplier_exact || filters.supplier_unspecified || filters.category_value" class="mb-3 text-xs text-slate-600">Analysis filter: {{ filters.supplier_unspecified ? 'Unspecified supplier' : filters.supplier_exact ? `Exact supplier: ${filters.supplier_exact}` : `Historical category: ${filters.category_value}` }}. <button type="button" class="text-blue-700 underline" @click="clearFilters">Clear analysis filters</button></p>
        <div class="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(10rem,1.2fr)_minmax(12rem,1.2fr)_minmax(9rem,1fr)_auto]">
          <label class="exp-label">Search<input v-model="filters.search" type="search" placeholder="Description, payee, reference or expense #" maxlength="200" class="exp-input" /></label>
          <label class="exp-label">Reporting period<select v-model="filters.period" class="exp-input" @change="selectPeriod"><option disabled value="">Select a reporting period</option><optgroup v-for="year in academic.availableYears" :key="year.id" :label="String(year.year)"><option :value="`year:${year.id}`">Entire academic year · {{ year.year }}</option><option v-for="term in year.terms" :key="term.id" :value="`term:${term.id}`">{{ term.name }} · {{ year.year }}</option></optgroup><option value="custom">Custom date range</option><option value="all">All expenditure dates</option></select></label>
          <label class="exp-label">Category<select v-model="filters.category" class="exp-input"><option value="">All categories</option><option v-for="category in categories" :key="category.id" :value="String(category.id)">{{ category.name }}{{ category.is_archived ? ' (Archived)' : '' }}</option></select></label>
          <div class="flex flex-wrap gap-2"><button type="button" class="exp-button" :aria-expanded="moreFilters" aria-controls="expense-additional-filters" @click="moreFilters = !moreFilters">{{ moreFilters ? 'Fewer filters' : 'Additional filters' }}</button><button type="button" class="exp-button" @click="clearFilters">Clear filters</button></div>
        </div>
        <div v-if="filters.period === 'custom'" class="mt-3 grid gap-3 sm:grid-cols-2"><label class="exp-label">From<input v-model="filters.date_from" type="date" class="exp-input" required /></label><label class="exp-label">Through<input v-model="filters.date_to" type="date" :min="filters.date_from" class="exp-input" required /></label></div>
        <div v-if="moreFilters" id="expense-additional-filters" class="mt-3 grid gap-3 border-t pt-3 sm:grid-cols-2 xl:grid-cols-3">
          <label class="exp-label">Supplier / Payee<input v-model="filters.supplier_payee" maxlength="200" class="exp-input" placeholder="Any supplier/payee" /></label>
          <label class="exp-label">Recorded payment method<select v-model="filters.payment_method" class="exp-input"><option value="">All methods</option><option v-for="method in EXPENDITURE_METHODS" :key="method.value" :value="method.value">{{ method.label }}</option></select></label>
          <label class="exp-label">Record source<select v-model="filters.source" class="exp-input"><option value="">All sources</option><option v-for="(label, value) in EXPENDITURE_SOURCES" :key="value" :value="value">{{ label }}</option></select></label>
          <label class="exp-label">Minimum amount (KES)<input v-model="filters.amount_min" type="number" min="0" step="0.01" class="exp-input" /></label>
          <label class="exp-label">Maximum amount (KES)<input v-model="filters.amount_max" type="number" min="0" step="0.01" class="exp-input" /></label>
          <label class="exp-label">Records<select v-model="filters.status" class="exp-input"><option value="active">Active records</option><option value="all">Active and voided records</option><option value="voided">Voided records</option></select></label>
        </div>
        <div class="mt-3 flex flex-wrap items-center justify-between gap-3"><p class="text-xs text-slate-500">{{ filters.status === 'active' ? 'Voided amounts are excluded.' : 'Voided records are retained; their amounts never contribute to active totals.' }}</p><button class="exp-button" :disabled="loading">Apply filters</button></div>
      </form>
      <div v-if="loading" role="status" class="py-12 text-center text-sm text-slate-500">Loading expenditures…</div>
      <div v-else-if="error" role="alert" class="m-4 rounded bg-red-50 p-4 text-sm text-red-700"><p class="whitespace-pre-line">{{ error }}</p><div class="mt-3 flex flex-wrap gap-3"><button type="button" class="underline" @click="load(page)">Retry</button><button v-if="periodProblem" type="button" class="underline" @click="filters.period = 'all'">Show all expenditure dates</button><button v-if="periodProblem" type="button" class="underline" @click="filters.period = 'custom'">Use custom dates</button></div></div>
      <div v-else-if="!rows.length" class="px-4 py-12 text-center"><p class="text-sm text-slate-600">{{ extraFilters ? 'No expenditures match these filters.' : 'No expenditures in this reporting period.' }}</p><button v-if="extraFilters" type="button" class="mt-3 text-sm text-blue-700 underline" @click="clearFilters">Clear filters</button></div>
      <template v-else>
        <div class="portal-table-scroll hidden md:block" tabindex="0" role="region" aria-label="Expenditure register">
          <table class="w-full text-left text-sm"><thead class="bg-slate-50 text-xs text-slate-600"><tr><th class="p-3 whitespace-nowrap">Date</th><th class="p-3">Description</th><th class="p-3">Category</th><th class="hidden p-3 xl:table-cell">Supplier / Payee</th><th class="hidden p-3 2xl:table-cell">Method</th><th class="p-3 text-right whitespace-nowrap">Amount (KES)</th><th class="p-3">Source / Record</th><th class="p-3"><span class="sr-only">Actions</span></th></tr></thead><tbody class="divide-y"><tr v-for="expense in rows" :key="expense.id" :class="expense.is_void ? 'bg-amber-50/50' : 'hover:bg-slate-50'"><td class="p-3 align-top whitespace-nowrap">{{ expenseDate(expense.date) }}</td><td class="max-w-72 break-words p-3 align-top"><p class="line-clamp-2">{{ expense.description }}</p><span v-if="expense.supporting_document" class="mt-1 block text-xs text-slate-500">Document attached</span></td><td class="max-w-48 break-words p-3 align-top">{{ expense.category_name }}</td><td class="hidden max-w-48 break-words p-3 align-top xl:table-cell">{{ expense.supplier_payee || '—' }}</td><td class="hidden p-3 align-top 2xl:table-cell">{{ methodLabel(expense.payment_method) }}</td><td class="p-3 text-right align-top whitespace-nowrap font-medium tabular-nums">{{ expenseMoney(expense.amount) }}</td><td class="p-3 align-top"><span class="block text-xs">{{ EXPENDITURE_SOURCES[expense.source] }}</span><span v-if="expense.is_void" class="mt-1 inline-block rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-900">Voided</span></td><td class="p-3 text-right align-top"><button type="button" class="text-blue-700 underline" @click="view(expense)">View</button></td></tr></tbody></table>
        </div>
        <ul class="divide-y md:hidden"><li v-for="expense in rows" :key="expense.id" class="p-4" :class="expense.is_void ? 'bg-amber-50/50' : ''"><div class="flex flex-wrap items-start justify-between gap-2"><div class="min-w-0"><p class="break-words text-sm font-medium">{{ expense.category_name }}</p><p class="mt-1 text-xs text-slate-500">{{ expenseDate(expense.date) }} · {{ EXPENDITURE_SOURCES[expense.source] }}</p></div><span v-if="expense.is_void" class="rounded bg-amber-100 px-2 py-1 text-xs text-amber-900">Voided</span></div><p class="mt-3 line-clamp-3 break-words text-sm">{{ expense.description }}</p><p v-if="expense.supplier_payee" class="mt-1 break-words text-xs text-slate-500">{{ expense.supplier_payee }}</p><div class="mt-3 flex flex-wrap items-center justify-between gap-2"><p class="break-words font-semibold tabular-nums">{{ expenseMoney(expense.amount) }}</p><button type="button" class="exp-button" @click="view(expense)">View expense</button></div></li></ul>
      </template>
      <footer v-if="data && !error" class="flex flex-wrap items-center justify-between gap-3 border-t p-3 text-sm sm:p-4"><p>{{ data.count }} matching {{ data.count === 1 ? 'record' : 'records' }}<span v-if="data.count"> · Page {{ page }} of {{ lastPage }}</span></p><div class="flex flex-wrap items-center gap-2"><label class="flex items-center gap-2 text-xs">Rows<select v-model.number="pageSize" class="rounded border px-2 py-1" :disabled="loading"><option :value="25">25</option><option :value="50">50</option><option :value="100">100</option></select></label><button type="button" class="exp-button" :disabled="loading || page <= 1" @click="load(page - 1)">Previous</button><button type="button" class="exp-button" :disabled="loading || page >= lastPage" @click="load(page + 1)">Next</button></div></footer>
    </section>
    <ExpenseForm v-if="recordOpen && !readOnly" :categories="categories" @close="recordOpen = false" @saved="saved" @categories-changed="loadCategories" />
    <CategoryManager v-if="categoryOpen && !readOnly" :categories="categories" @close="categoryOpen = false" @changed="categoriesChanged" />
    <Dialog v-if="previewId" title="Expenditure record" wide @close="viewAll"><ExpenseDetail :id="previewId" read-only embedded @close="viewAll" /></Dialog>
  </div>
</template>

<script setup>
import { useExpenditureRegister } from './useExpenditureRegister'
import { expenseMoney, expenseDate, methodLabel, EXPENDITURE_METHODS, EXPENDITURE_SOURCES } from '../../utils/expenditure'
import ExpenseForm from './ExpenseForm.vue'
import ExpenseDetail from './ExpenseDetail.vue'
import CategoryManager from './CategoryManager.vue'
import Dialog from '../payproof/ProofDialog.vue'
const props = defineProps({ readOnly: Boolean, drilldown: Object })
const emit = defineEmits(['changed'])
const { academic, filters, data, categories, categoriesReady, categoryError, page, pageSize, loading, error, notice, moreFilters,
  exporting, exportError, recordOpen, categoryOpen, rows, lastPage, previewId, extraFilters, periodProblem, load, applyFilters,
  selectPeriod, clearFilters, loadCategories, categoriesChanged, saved, view, viewAll, exportReport } = useExpenditureRegister(props, emit)
</script>

<style scoped>
.exp-button { border: 1px solid #cbd5e1; border-radius: .375rem; padding: .5rem .75rem; font-size: .8125rem; background: white; color: #334155; white-space: nowrap; }
.exp-button:disabled { opacity: .5; cursor: not-allowed; }
.exp-primary { background: #2563eb; color: white; border-color: #2563eb; }
.exp-stat { min-width: 0; border: 1px solid #e2e8f0; border-radius: .5rem; background: white; padding: .85rem 1rem; }
.exp-stat h2 { font-size: .75rem; color: #64748b; font-weight: 500; }
.exp-stat p { margin-top: .45rem; font-size: 1.125rem; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.exp-stat p.exp-category-stat { font-size: .9375rem; }
.exp-stat span { margin-top: .3rem; display: block; font-size: .6875rem; color: #64748b; overflow-wrap: anywhere; }
.exp-label { display: block; min-width: 0; font-size: .75rem; font-weight: 500; color: #475569; }
.exp-input { width: 100%; min-width: 0; display: block; margin-top: .35rem; border: 1px solid #cbd5e1; border-radius: .375rem; padding: .55rem .65rem; font-size: .8125rem; font-weight: 400; background: white; }
</style>
