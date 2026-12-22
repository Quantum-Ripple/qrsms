import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { academicIdentity, useAcademicContextStore } from '../../stores/academicContextStore'
import { exportExpenditureAnalysis, getExpenditureAnalysis } from '../../api/expenditures'
import { getErrorMessage } from '../../utils/apiError'
import { saveExpenseBlob } from '../../utils/expenditure'

export function useExpenditureAnalysis(props, emit) {
  const academic = useAcademicContextStore(), route = useRoute(), router = useRouter()
  const defaults = () => ({ period: '', date_from: '', date_to: '', grouping: '', comparison: 'none', compare_period: '', compare_date_from: '', compare_date_to: '', supplier_search: '', supplier_order: 'amount' })
  const filters = reactive(defaults()), report = ref(null), loading = ref(true), error = ref(''), exportError = ref(''), exporting = ref('')
  const categorySort = ref('amount'), periodOptions = computed(() => academic.availableYears.flatMap(y => [
    { value: `year:${y.id}`, label: `Entire academic year · ${y.year}` }, ...y.terms.map(t => ({ value: `term:${t.id}`, label: `${t.name} · ${y.year}` }))]))
  const contextPeriod = () => academic.selectedTermId ? `term:${academic.selectedTermId}` : academic.selectedYearId ? `year:${academic.selectedYearId}` : 'all'
  let active = true, disposed = false, ready = false, hydrating = false, sequence = 0, timer, controller, lastSignature = '', lastRevision = -1
  function parameters() {
    const [mode, id] = filters.period.split(':')
    const p = { period: mode, comparison: filters.comparison, supplier_search: filters.supplier_search, supplier_order: filters.supplier_order }
    if (mode === 'term') p.term = id
    if (mode === 'year') p.academic_year = id
    if (mode === 'custom') {
      if (!filters.date_from || !filters.date_to || filters.date_from > filters.date_to) throw new Error('Choose both reporting dates in chronological order.')
      Object.assign(p, { date_from: filters.date_from, date_to: filters.date_to })
    }
    if (filters.grouping) p.grouping = filters.grouping
    if (filters.comparison === 'selected') {
      const [comparison, previousId] = filters.compare_period.split(':')
      if (!comparison) throw new Error('Choose a comparison period.')
      p.comparison = comparison
      if (comparison === 'term') p.compare_term = previousId
      if (comparison === 'year') p.compare_academic_year = previousId
      if (comparison === 'custom') {
        if (!filters.compare_date_from || !filters.compare_date_to || filters.compare_date_from > filters.compare_date_to) throw new Error('Choose both comparison dates in chronological order.')
        Object.assign(p, { compare_date_from: filters.compare_date_from, compare_date_to: filters.compare_date_to })
      }
    }
    return p
  }
  function persist() {
    const query = Object.fromEntries(Object.entries(route.query).filter(([key]) => !key.startsWith('a_')))
    for (const [key, value] of Object.entries(filters)) if (value !== '') query[`a_${key}`] = String(value)
    query.a_scope = academicIdentity()
    router.replace({ query }).catch(() => {})
  }
  async function load(force = true) {
    if (!active || !ready) return
    clearTimeout(timer)
    let params
    try { params = parameters() } catch (failure) { error.value = failure.message; loading.value = false; report.value = null; return }
    const signature = JSON.stringify(params)
    if (!force && report.value && lastSignature === signature && lastRevision === props.revision) return
    const call = ++sequence, scope = academicIdentity()
    controller?.abort(); controller = new AbortController(); loading.value = true; error.value = ''; exportError.value = ''; report.value = null
    try {
      const result = await getExpenditureAnalysis(params, controller.signal)
      if (!active || call !== sequence || scope !== academicIdentity()) return
      report.value = result; lastSignature = signature; lastRevision = props.revision; persist()
    } catch (failure) {
      if (active && call === sequence && scope === academicIdentity()) error.value = getErrorMessage(failure, 'Expenditure analysis could not be loaded. Retry.')
    } finally { if (active && call === sequence) loading.value = false }
  }
  function schedule() {
    if (!ready || hydrating) return
    clearTimeout(timer); ++sequence; controller?.abort(); report.value = null; error.value = ''; loading.value = true
    if (active) timer = setTimeout(() => load(), 250)
  }
  function selectPeriod() {
    hydrating = true
    const chosen = filters.period, [mode, id] = chosen.split(':')
    if (mode === 'term') academic.setTerm(id)
    if (mode === 'year') academic.setYear(id)
    filters.period = chosen; filters.comparison = 'none'; filters.grouping = ''
    hydrating = false; schedule()
  }
  function registerFilters(period) {
    return { period: period.mode === 'term' ? `term:${period.term}` : period.mode === 'year' ? `year:${period.academic_year}` : period.mode,
      date_from: period.mode === 'custom' ? period.from : '', date_to: period.mode === 'custom' ? period.to : '', status: 'active' }
  }
  function drilldown(extra = {}, previous = false, interval = null, label = '') {
    if (!report.value) return
    const period = previous ? report.value.comparison.period : report.value.period
    const values = interval ? { period: 'custom', date_from: interval.from, date_to: interval.to, status: 'active' } : registerFilters(period)
    emit('drilldown', { filters: { ...values, ...extra }, label: `Analysis: ${label || period.label}. Active underlying expenditure records.` })
  }
  async function exportReport(format) {
    if (!report.value || loading.value || exporting.value) return
    const scope = academicIdentity(), call = sequence
    exporting.value = format; exportError.value = ''
    try {
      const blob = await exportExpenditureAnalysis(parameters(), format)
      if (scope === academicIdentity() && call === sequence && active) saveExpenseBlob(blob, `expenditure-analysis.${format}`)
    } catch (failure) {
      if (scope === academicIdentity() && call === sequence && active) exportError.value = getErrorMessage(failure, 'The analytical report could not be exported. Retry.')
    } finally { exporting.value = '' }
  }
  watch(filters, schedule, { deep: true, flush: 'sync' })
  watch(() => [academicIdentity(), academic.selectedTermId, academic.selectedYearId], (value, old) => {
    if (!ready) return
    hydrating = true
    if (value[0] !== old[0]) Object.assign(filters, defaults())
    filters.period = contextPeriod(); filters.comparison = 'none'; filters.grouping = ''
    hydrating = false; schedule()
  }, { flush: 'sync' })
  watch(() => props.revision, () => { if (active && ready) load() })
  onMounted(async () => {
    try { await academic.init() } catch { /* All dates and explicit dates remain available. */ }
    if (disposed) return
    hydrating = true; filters.period = contextPeriod()
    if (route.query.a_scope === academicIdentity()) for (const key of Object.keys(filters)) {
      if (typeof route.query[`a_${key}`] === 'string') filters[key] = route.query[`a_${key}`]
    }
    hydrating = false; ready = true; load()
  })
  onActivated(() => { active = true; if (ready) load(false) })
  onDeactivated(() => { active = false; clearTimeout(timer); ++sequence; controller?.abort() })
  onBeforeUnmount(() => { disposed = true; active = false; ready = false; clearTimeout(timer); ++sequence; controller?.abort() })
  const categories = computed(() => [...(report.value?.categories || [])].sort((a, b) => {
    if (categorySort.value === 'increase') return Number(b.change?.difference || 0) - Number(a.change?.difference || 0)
    if (categorySort.value === 'decrease') return Number(a.change?.difference || 0) - Number(b.change?.difference || 0)
    return Number(b.amount) - Number(a.amount)
  }))
  return { academic, filters, report, loading, error, exporting, exportError, categorySort, periodOptions, categories, load, selectPeriod, drilldown, exportReport }
}
