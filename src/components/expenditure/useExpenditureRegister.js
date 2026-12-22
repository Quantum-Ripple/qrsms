import { computed, onActivated, onDeactivated, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAcademicContextStore, academicIdentity } from '../../stores/academicContextStore'
import { listExpenditures, listExpenditureCategories, exportExpenditures } from '../../api/expenditures'
import { getErrorMessage } from '../../utils/apiError'
import { saveExpenseBlob } from '../../utils/expenditure'

export function useExpenditureRegister(props, emit = () => {}) {
  const route = useRoute(), router = useRouter(), academic = useAcademicContextStore()
  const defaults = () => ({ search: '', period: '', category: '', category_value: '', supplier_payee: '', supplier_exact: '', supplier_unspecified: '', payment_method: '', source: '', amount_min: '', amount_max: '', status: 'active', date_from: '', date_to: '' })
  const filters = reactive(defaults()), data = ref(null), categories = ref([]), categoriesReady = ref(false), categoryError = ref('')
  const page = ref(1), pageSize = ref(25), loading = ref(true), error = ref(''), notice = ref(''), moreFilters = ref(false)
  const exporting = ref(''), exportError = ref(''), recordOpen = ref(false), categoryOpen = ref(false)
  const rows = computed(() => data.value?.results || [])
  const lastPage = computed(() => Math.max(1, Math.ceil((data.value?.count || 0) / pageSize.value)))
  const previewId = computed(() => route.query.expenditure ? String(route.query.expenditure) : '')
  const extraFilters = computed(() => Object.entries(filters).some(([key, value]) => !['period', 'date_from', 'date_to', 'status'].includes(key) && value) || filters.status !== 'active')
  const periodProblem = computed(() => !filters.period || /^(term:|year:|custom)/.test(filters.period))
  let active = true, disposed = false, ready = false, hydrating = false, sequence = 0, categorySequence = 0, timer, controller
  let stale = false, appliedDrilldown = null
  const contextPeriod = () => academic.selectedTermId ? `term:${academic.selectedTermId}` : academic.selectedYearId ? `year:${academic.selectedYearId}` : ''

  function parameters() {
    const [mode, id] = filters.period.split(':')
    if (!mode) throw new Error('No valid academic period is selected. Choose a configured period, custom dates, or all expenditure dates.')
    const params = Object.fromEntries(Object.entries(filters).filter(([key, value]) => value !== '' && !['period', 'date_from', 'date_to'].includes(key)))
    params.period = mode
    if (mode === 'term') params.term = id
    if (mode === 'year') params.academic_year = id
    if (mode === 'custom') {
      if (!filters.date_from || !filters.date_to || filters.date_from > filters.date_to) throw new Error('Choose a valid custom date range.')
      params.date_from = filters.date_from; params.date_to = filters.date_to
    }
    return params
  }
  function invalidate() { ++sequence; controller?.abort(); data.value = null; error.value = ''; exportError.value = '' }
  function persist() {
    const query = Object.fromEntries(Object.entries(route.query).filter(([key]) => !key.startsWith('e_')))
    for (const [key, value] of Object.entries(filters)) if (value !== '') query[`e_${key}`] = String(value)
    Object.assign(query, { e_scope: academicIdentity(), e_page: String(page.value), e_size: String(pageSize.value) })
    router.replace({ query }).catch(() => {})
  }
  async function load(requestedPage = 1) {
    if (!active) { stale = true; return }
    stale = false
    invalidate(); const call = sequence, scope = academicIdentity(); page.value = requestedPage; loading.value = true
    try {
      const params = parameters(); controller = new AbortController()
      const result = await listExpenditures({ ...params, page: requestedPage, page_size: pageSize.value }, controller.signal)
      if (!active || call !== sequence || scope !== academicIdentity()) return
      data.value = result; persist()
    } catch (failure) {
      if (!active || call !== sequence || scope !== academicIdentity()) return
      if (requestedPage > 1 && failure.response?.status === 404) return load(1)
      error.value = failure.response ? getErrorMessage(failure, 'Could not load expenditures. Try again.') : failure.message || 'Could not load expenditures.'
    } finally { if (active && call === sequence && scope === academicIdentity()) loading.value = false }
  }
  function schedule() {
    if (!ready || hydrating) return
    clearTimeout(timer); invalidate(); loading.value = true; page.value = 1; timer = setTimeout(() => load(1), 250)
    if (!active) { clearTimeout(timer); stale = true }
  }
  function applyFilters() { clearTimeout(timer); return load(1) }
  function selectPeriod() {
    const [mode, id] = filters.period.split(':'), chosen = filters.period
    if (mode === 'term') academic.setTerm(id)
    if (mode === 'year') academic.setYear(id)
    filters.period = chosen
  }
  function clearFilters() {
    hydrating = true; Object.assign(filters, defaults(), { period: contextPeriod() }); hydrating = false
    moreFilters.value = false; return applyFilters()
  }
  async function loadCategories() {
    const call = ++categorySequence, scope = academicIdentity(); categoryError.value = ''
    try {
      const result = await listExpenditureCategories()
      if (active && call === categorySequence && scope === academicIdentity()) { categories.value = result; categoriesReady.value = true }
    } catch (failure) {
      if (active && call === categorySequence && scope === academicIdentity()) { categoriesReady.value = false; categoryError.value = getErrorMessage(failure, 'Expenditure categories could not be loaded.') }
    }
  }
  async function categoriesChanged() { emit('changed'); await loadCategories(); await load(page.value) }
  async function saved(expense) {
    emit('changed')
    const period = data.value?.period
    const outside = period && ((period.from && expense.date < period.from) || (period.to && expense.date > period.to))
    notice.value = outside ? 'Expense recorded successfully. Its date is outside the current reporting period; choose broader dates to view it.' : 'Expense recorded successfully.'
    await load(1)
  }
  function view(expense) {
    if (props.readOnly) router.replace({ query: { ...route.query, expenditure: String(expense.id) } })
    else router.push({ name: 'ExpenseDetails', params: { id: expense.id }, query: route.query })
  }
  function viewAll() { const query = { ...route.query }; delete query.expenditure; router.replace({ query }) }
  function acceptDrilldown() {
    if (!props.drilldown || props.drilldown === appliedDrilldown) return false
    appliedDrilldown = props.drilldown
    hydrating = true
    Object.assign(filters, defaults(), props.drilldown.filters)
    page.value = 1; notice.value = props.drilldown.label
    hydrating = false
    clearTimeout(timer)
    return true
  }
  watch(() => props.drilldown, () => { if (ready && active && acceptDrilldown()) load(1) })
  onActivated(() => {
    active = true
    if (!ready) return
    const changed = acceptDrilldown()
    if (!categoriesReady.value) loadCategories()
    if (changed || stale) load(changed ? 1 : page.value)
  })
  onDeactivated(() => { active = false; clearTimeout(timer); if (loading.value) stale = true; ++sequence; controller?.abort(); ++categorySequence })
  async function exportReport(format) {
    if (exporting.value || !data.value) return
    const call = sequence, scope = academicIdentity(); exporting.value = format; exportError.value = ''
    try {
      const blob = await exportExpenditures(parameters(), format)
      if (active && call === sequence && scope === academicIdentity()) saveExpenseBlob(blob, `expenditure-register.${format}`)
    } catch (failure) {
      if (active && call === sequence && scope === academicIdentity()) exportError.value = getErrorMessage(failure, 'The report could not be exported. Refresh the register and retry.')
    } finally { exporting.value = '' }
  }
  watch(filters, schedule, { deep: true, flush: 'sync' })
  watch(pageSize, schedule)
  watch(() => [academicIdentity(), academic.selectedTermId, academic.selectedYearId], (current, previous) => {
    if (!ready) return
    if (current[0] !== previous[0]) {
      hydrating = true; invalidate(); recordOpen.value = false; categoryOpen.value = false; notice.value = ''
      categories.value = []; categoriesReady.value = false; Object.assign(filters, defaults(), { period: contextPeriod() }); hydrating = false
      const query = { ...route.query }; delete query.expenditure; router.replace({ query }); loadCategories(); applyFilters()
    } else filters.period = contextPeriod()
  }, { flush: 'sync' })
  onMounted(async () => {
    try { await academic.init() } catch { /* Explicit custom/all dates remain available. */ }
    if (disposed) return
    hydrating = true; filters.period = contextPeriod()
    if (route.query.e_scope === academicIdentity()) {
      for (const key of Object.keys(filters)) if (typeof route.query[`e_${key}`] === 'string') filters[key] = route.query[`e_${key}`]
      page.value = Math.max(1, Number(route.query.e_page) || 1)
      pageSize.value = [25, 50, 100].includes(Number(route.query.e_size)) ? Number(route.query.e_size) : 25
    }
    hydrating = false; ready = true; acceptDrilldown()
    await Promise.all([loadCategories(), load(page.value)])
  })
  onBeforeUnmount(() => { disposed = true; active = false; ready = false; clearTimeout(timer); invalidate(); categorySequence++ })
  return { academic, filters, data, categories, categoriesReady, categoryError, page, pageSize, loading, error, notice, moreFilters,
    exporting, exportError, recordOpen, categoryOpen, rows, lastPage, previewId, extraFilters, periodProblem,
    load, applyFilters, selectPeriod, clearFilters, loadCategories, categoriesChanged, saved, view, viewAll, exportReport }
}
