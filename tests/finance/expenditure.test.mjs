import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { h, reactive, ref } from 'vue'
import * as vueRouter from 'vue-router'
import * as expenseUtils from '../../src/utils/expenditure.js'
import { componentHarness } from '../chat/component-harness.mjs'

const categoryRows = [{ id: 1, name: 'Utilities', is_system: true, is_archived: false },
  { id: 2, name: 'Supplies', is_system: true, is_archived: false }, { id: 3, name: 'Garden', is_system: false, is_archived: false }]
const record = (id = 7, values = {}) => ({ id, date: '2026-10-01', amount: '10.25', category: 1, category_name: 'Utilities', description: `Recorded expense ${id}`,
  supplier_payee: 'Local Store', payment_method: 'cash', transaction_reference: 'REF-1', notes: '', source: 'manual',
  recorded_by_name: 'finance@school.test', recorded_at: '2026-12-22T08:00:00Z', updated_at: null,
  is_void: false, supporting_document: null, can_edit: true, can_void: true, ...values })
const registerData = (values = {}) => ({ count: 71, next: 'next', previous: null, results: [record()], currency: 'KES',
  summary: { record_count: 71, active_count: 70, voided_count: 1, total_expenditure: '727.75', average_expenditure: '10.40', highest_category: { name: 'Supplies', amount: '600.00' } },
  period: { mode: 'term', label: 'Term 3 · 2026', from: '2026-09-01', to: '2026-12-31' }, ...values })
const analysisData = () => ({ school: { id: 1, name: 'School One' }, generated_at: '2026-12-22T10:00:00Z',
  period: { mode: 'term', term: 3, label: 'Term 3 · 2026', from: '2026-09-01', to: '2026-12-31', state: 'in_progress' },
  overview: { expenditure: '12.34', collections: '0.00', collections_less_expenditure: '-12.34', expenditure_collection_ratio: null, record_count: 1 },
  categories: [{ key: '1', id: 1, name: 'Utilities', amount: '12.34', percentage: '100.00', record_count: 1, per_student: null, drilldown: { category: 1 } }],
  comparison: null, comparison_options: [], grouping: 'week', warnings: [], trends: [],
  population: { available: false, count: null, per_student: null, reason: 'No retained enrolment cohort.', basis: 'School-wide cohort average.' },
  suppliers: [{ key: 'acme', name: 'Acme', amount: '12.34', average: '12.34', percentage: '100.00', record_count: 1, latest_date: '2026-10-01', drilldown: { supplier_exact: 'acme' } }],
  definitions: { expenditure: 'Active expenditure.', collections: 'Posted receipts by receipt date.', difference: 'Collections less expenditure.', suppliers: 'Trimmed names.' } })
const Dialog = { props: ['title', 'busy', 'wide'], setup: (props, { slots }) => () => h('section', { 'data-dialog': props.title }, slots.default?.()) }
async function harness(extra = {}) {
  const writes = [], reads = [], downloads = [], route = reactive({ query: {}, params: {}, ...extra.route }), scope = ref('user:school-one:1')
  const academic = reactive({ selectedYearId: 2026, selectedTermId: 3,
    availableYears: [{ id: 2026, year: '2026', terms: [{ id: 3, name: 'Term 3' }] }, { id: 2025, year: '2025', terms: [{ id: 2, name: 'Term 2' }] }],
    async init() {}, setYear(id) { this.selectedYearId = Number(id); this.selectedTermId = Number(id) === 2025 ? 2 : 3 },
    setTerm(id) { this.selectedTermId = Number(id); this.selectedYearId = Number(id) === 2 ? 2025 : 2026 } })
  const router = { async replace({ query }) { route.query = { ...query } }, async push(to) { writes.push({ navigate: to }) } }
  const api = {
    listExpenditures: async params => { reads.push({ list: params }); return registerData() },
    listExpenditureCategories: async () => structuredClone(categoryRows),
    createExpenditure: async (form, key) => { writes.push({ form: { ...form }, key }); return record(99, form) },
    correctExpenditure: async (id, form) => { writes.push({ id, form: { ...form } }); return record(id, form) },
    getExpenditure: async id => { reads.push({ detail: id }); return record(Number(id)) },
    getExpenditureHistory: async () => [], getExpenditureDocuments: async () => [],
    voidExpenditure: async (id, reason) => { writes.push({ void: id, reason }); return record(id, { is_void: true }) },
    getExpenditureDocument: async () => new Blob(['receipt'], { type: 'application/pdf' }),
    exportExpenditures: async (params, format) => { reads.push({ export: params, format }); return new Blob(['complete export']) },
    getExpenditureAnalysis: async params => { reads.push({ analysis: params }); return analysisData() },
    exportExpenditureAnalysis: async (params, format) => { reads.push({ analysisExport: params, format }); return new Blob(['aggregate report']) },
    createExpenditureCategory: async name => { writes.push({ category: name }); return { id: 44, name, is_system: false } },
    changeExpenditureCategory: async (id, values) => { writes.push({ category: id, values }); return { id, ...values } },
    ...extra.api,
  }
  const ui = await componentHarness({ role: extra.role || 'finance', moduleMocks: {
    '../payproof/ProofDialog.vue': { default: Dialog },
    '../../institutional/components/ReportChart.vue': { default: { render: () => h('div', 'Chart') } },
    'vue-router': { ...vueRouter, useRoute: () => route, useRouter: () => router },
    '../../stores/academicContextStore': { useAcademicContextStore: () => academic, academicIdentity: () => scope.value },
    '../../api/expenditures': api,
    '../../utils/expenditure': { ...expenseUtils, saveExpenseBlob: (blob, filename) => downloads.push({ blob, filename }) },
  } })
  ui.window.confirm = () => true
  ui.window.prompt = () => 'Renamed category'
  async function mount(file, props = {}) {
    // Link shared SFC dependencies sequentially, as in the existing harness's
    // priming step, to avoid racing vm.SourceTextModule links to the same module.
    if (['ExpenditureRegister.vue', 'ExpenditureWorkspace.vue'].includes(file)) {
      for (const child of ['CategoryManager.vue', 'ExpenseForm.vue', 'ExpenseDetail.vue']) {
        const dependency = await ui.load(new URL('../../src/components/expenditure/' + child, import.meta.url))
        if (dependency.status !== 'evaluated') await dependency.evaluate()
      }
    }
    if (file === 'ExpenditureWorkspace.vue') {
      for (const child of ['ExpenditureRegister.vue', 'ExpenditureAnalysis.vue']) {
        const dependency = await ui.load(new URL('../../src/components/expenditure/' + child, import.meta.url))
        if (dependency.status !== 'evaluated') await dependency.evaluate()
      }
    }
    const module = await ui.load(new URL('../../src/components/expenditure/' + file, import.meta.url)); await module.evaluate()
    ui.mount({ render: () => h(module.namespace.default, props) }); await ui.settle(); await ui.settle()
  }
  return { ui, writes, reads, route, academic, scope, downloads, api, mount }
}
const model = (node, value) => node.props['onUpdate:modelValue'](value)
const input = (ui, type) => ui.all(node => node.type === 'input' && node.props.type === type)[0]
async function fillForm(ui) {
  model(input(ui, 'number'), '12.50')
  model(ui.all(node => node.type === 'select')[0], 1)
  model(ui.all(node => node.type === 'textarea')[0], 'Utilities already incurred')
  await ui.settle()
}
const click = async (ui, label) => {
  const button = ui.button(label); assert.ok(button, `Missing button ${label}`)
  if (button.props.onClick) await button.props.onClick({})
  else {
    let form = button.parent
    while (form && form.type !== 'form') form = form.parent
    assert.ok(form?.props.onSubmit, `Missing submit handler for ${label}`)
    await form.props.onSubmit({ preventDefault() {} })
  }
  await ui.settle()
}

test('Phase 2 keeps analysis cached across tabs and opens exact supplier records with the same period', async () => {
  const t = await harness({ route: { query: { expense_tab: 'analysis' } } })
  try {
    await t.mount('ExpenditureWorkspace.vue', { readOnly: true })
    assert.match(t.ui.text(t.ui.root), /KES 12.34/)
    assert.match(t.ui.text(t.ui.root), /N\/A/)
    assert.match(t.ui.text(t.ui.root), /No retained enrolment cohort/)
    await click(t.ui, 'Export analysis Excel')
    assert.equal(t.reads.find(row => row.analysisExport).analysisExport.term, '3')
    assert.equal(t.downloads[0].filename, 'expenditure-analysis.xlsx')
    await click(t.ui, 'Acme')
    await t.ui.settle()
    const list = t.reads.find(row => row.list).list
    assert.equal(list.supplier_exact, 'acme')
    assert.equal(list.period, 'term')
    assert.equal(list.term, '3')
    assert.equal(t.ui.button('Record Expense'), undefined)
    await click(t.ui, 'Expenditure Analysis')
    assert.equal(t.reads.filter(row => row.analysis).length, 1)
    assert.equal(t.route.query.expense_tab, 'analysis')
    assert.match(t.ui.text(t.ui.root), /KES 12.34/)
  } finally { await t.ui.unmount() }
})

test('monetary display keeps decimal strings exact and input validation permits optional blanks', () => {
  assert.equal(expenseUtils.expenseMoney('9007199254740993.25'), 'KES 9,007,199,254,740,993.25')
  assert.equal(expenseUtils.expenseMoney('0'), 'KES 0.00')
  assert.deepEqual(expenseUtils.validateExpense({ date: expenseUtils.schoolToday(), amount: '1.25', category: 1, description: 'Receipt', attachment: null }), {})
  assert.ok(expenseUtils.validateExpense({ date: '2099-01-01', amount: '1.001', category: '', description: ' ' }).amount)
  assert.ok(expenseUtils.validateExpenseFile({ name: 'receipt.exe', size: 100 }))
})

test('form records once during concurrent clicks and save-and-add-another clears sensitive carry-over', async () => {
  let release, calls = 0
  const t = await harness({ api: { createExpenditure: (form, key) => { calls++; t.writes.push({ form: { ...form }, key }); return new Promise(resolve => { release = resolve }) } } })
  try {
    await t.mount('ExpenseForm.vue', { categories: categoryRows })
    assert.equal(input(t.ui, 'date').value, expenseUtils.schoolToday())
    await fillForm(t.ui)
    const first = t.ui.button('Save and add another').props.onClick()
    const second = t.ui.button('Save and add another').props.onClick()
    assert.equal(calls, 1)
    await t.ui.settle(); assert.equal(t.ui.button('Saving…').props.disabled, true)
    release(record(99)); await Promise.all([first, second]); await t.ui.settle()
    assert.equal(input(t.ui, 'number').value, '')
    assert.equal(t.ui.all(node => node.type === 'textarea')[0].value, '')
    await fillForm(t.ui)
    const next = t.ui.button('Save and add another').props.onClick(); release(record(100)); await next
    assert.notEqual(t.writes[0].key, t.writes[1].key)
  } finally { await t.ui.unmount() }
})

test('failed submission preserves inputs and reuses the same idempotency key for retry', async () => {
  const t = await harness({ api: { createExpenditure: async (form, key) => { t.writes.push({ form: { ...form }, key }); throw { response: { data: { description: ['Check the receipt description.'] } } } } } })
  try {
    await t.mount('ExpenseForm.vue', { categories: categoryRows }); await fillForm(t.ui)
    await t.ui.all(node => node.type === 'form')[0].props.onSubmit({ preventDefault() {} }); await t.ui.settle()
    assert.match(t.ui.text(t.ui.root), /Check the receipt description/)
    assert.equal(input(t.ui, 'number').value, '12.50')
    await t.ui.all(node => node.type === 'form')[0].props.onSubmit({ preventDefault() {} })
    assert.equal(t.writes[0].key, t.writes[1].key)
    assert.equal(t.ui.all(node => node.type === 'textarea')[0].value, 'Utilities already incurred')
  } finally { await t.ui.unmount() }
})

test('corrections require a reason and leave protected server fields out of the API payload', async () => {
  const t = await harness()
  try {
    await t.mount('ExpenseForm.vue', { expense: record(), categories: categoryRows })
    await t.ui.all(node => node.type === 'form')[0].props.onSubmit({ preventDefault() {} }); await t.ui.settle()
    assert.equal(t.writes.length, 0)
    assert.match(t.ui.text(t.ui.root), /Explain the correction/)
    model(t.ui.all(node => node.type === 'textarea').at(-1), 'Correct receipt information')
    await t.ui.all(node => node.type === 'form')[0].props.onSubmit({ preventDefault() {} })
    assert.equal(t.writes[0].id, 7)
    assert.equal(Object.hasOwn(t.writes[0].form, 'recorded_by_name'), false)
  } finally { await t.ui.unmount() }
})

test('register uses backend totals, requests real pages, and keeps principal controls review-only', async () => {
  const t = await harness({ role: 'principal' })
  try {
    await t.mount('ExpenditureRegister.vue', { readOnly: true })
    assert.equal(t.reads[0].list.period, 'term')
    assert.equal(t.reads[0].list.term, '3')
    assert.match(t.ui.text(t.ui.root), /KES 727.75/)
    assert.match(t.ui.text(t.ui.root), /71 matching records/)
    assert.equal(t.ui.button('Export Excel').props.disabled, false)
    assert.equal(t.ui.button('Export PDF').props.disabled, false)
    assert.equal(t.ui.button('Record Expense'), undefined)
    assert.equal(t.ui.button('Manage Categories'), undefined)
    await click(t.ui, 'Next')
    assert.equal(t.reads.at(-1).list.page, 2)
    assert.equal(t.route.query.e_page, '2')
  } finally { await t.ui.unmount() }
})

test('historical term/year and custom/all controls reset pagination and exports share the full filter', async () => {
  const t = await harness()
  try {
    await t.mount('ExpenditureRegister.vue')
    const period = t.ui.all(node => node.type === 'select')[0]
    model(period, 'year:2025'); await period.props.onChange?.({ target: { value: 'year:2025' } }); await click(t.ui, 'Apply filters')
    assert.equal(t.reads.at(-1).list.period, 'year')
    assert.equal(t.reads.at(-1).list.academic_year, '2025')
    await click(t.ui, 'Export Excel')
    assert.equal(t.reads.at(-1).format, 'xlsx')
    assert.equal(t.reads.at(-1).export.academic_year, '2025')
    assert.equal(Object.hasOwn(t.reads.at(-1).export, 'page'), false)
    assert.equal(t.downloads[0].filename, 'expenditure-register.xlsx')
    model(period, 'all'); await click(t.ui, 'Apply filters'); assert.equal(t.reads.at(-1).list.period, 'all')
    await click(t.ui, 'Export PDF'); assert.equal(t.downloads[1].filename, 'expenditure-register.pdf')
  } finally { await t.ui.unmount() }
})

test('authorized deep links retrieve detail beyond page one and View All removes the ID restriction', async () => {
  const t = await harness({ role: 'principal', route: { query: { expenditure: '104' } } })
  try {
    await t.mount('ExpenditureRegister.vue', { readOnly: true })
    assert.ok(t.reads.some(call => call.detail === '104'))
    assert.match(t.ui.text(t.ui.root), /Recorded expense 104/)
    assert.equal(t.ui.button('Edit expense'), undefined)
    await click(t.ui, 'View all expenditures')
    assert.equal(t.route.query.expenditure, undefined)
    assert.match(t.ui.text(t.ui.root), /71 matching records/)
  } finally { await t.ui.unmount() }
})

test('payroll and voided details never show ordinary edit or void actions', async () => {
  for (const values of [{ source: 'payroll', can_edit: false, can_void: false }, { is_void: true, can_edit: false, can_void: false }]) {
    const t = await harness({ api: { getExpenditure: async () => record(7, values) } })
    try {
      await t.mount('ExpenseDetail.vue', { id: 7 })
      assert.equal(t.ui.button('Edit expense'), undefined); assert.equal(t.ui.button('Void expense'), undefined)
      assert.doesNotMatch(t.ui.text(t.ui.root), /Approved [Bb]y/)
      if (values.source === 'payroll') assert.match(t.ui.text(t.ui.root), /existing payroll functionality/)
    } finally { await t.ui.unmount() }
  }
})

test('void action records a reason and preserves the detail/history screen', async () => {
  const t = await harness()
  try {
    await t.mount('ExpenseDetail.vue', { id: 7 })
    await click(t.ui, 'Void expense')
    model(t.ui.all(node => node.type === 'textarea')[0], 'Wrong receipt recorded')
    await t.ui.all(node => node.type === 'form')[0].props.onSubmit({ preventDefault() {} }); await t.ui.settle()
    assert.deepEqual(t.writes[0], { void: 7, reason: 'Wrong receipt recorded' })
    assert.match(t.ui.text(t.ui.root), /record and supporting documents are retained/)
  } finally { await t.ui.unmount() }
})

test('school changes discard old records and late responses cannot restore the previous school', async () => {
  let resolveOld, count = 0
  const t = await harness({ api: { listExpenditures: async params => { count++; if (count === 1) return new Promise(resolve => { resolveOld = resolve }); return registerData({ results: [record(8, { description: 'New school expense' })] }) } } })
  try {
    await t.mount('ExpenditureRegister.vue')
    t.scope.value = 'user:school-two:2'; await t.ui.settle(); await t.ui.settle()
    assert.match(t.ui.text(t.ui.root), /New school expense/)
    resolveOld(registerData({ results: [record(7, { description: 'Previous school private expense' })] })); await t.ui.settle()
    assert.doesNotMatch(t.ui.text(t.ui.root), /Previous school private expense/)
  } finally { await t.ui.unmount() }
})

test('loading/error recovery and no-results states are distinct', async () => {
  let fail = true
  const t = await harness({ api: { listExpenditures: async () => { if (fail) throw { response: { data: { detail: 'Check reporting dates.' } } }; return registerData({ count: 0, results: [] }) } } })
  try {
    await t.mount('ExpenditureRegister.vue')
    assert.match(t.ui.text(t.ui.root), /Check reporting dates/)
    fail = false; await click(t.ui, 'Retry')
    assert.match(t.ui.text(t.ui.root), /No expenditures in this reporting period/)
  } finally { await t.ui.unmount() }
})

test('category management retains default categories and supports custom rename/archive/restore', async () => {
  const t = await harness()
  try {
    await t.mount('CategoryManager.vue', { categories: categoryRows })
    assert.equal(t.ui.all(node => node.type === 'button' && t.ui.text(node) === 'Rename').length, 1)
    model(t.ui.all(node => node.type === 'input')[0], 'School Garden')
    await t.ui.all(node => node.type === 'form')[0].props.onSubmit({ preventDefault() {} }); await t.ui.settle()
    assert.equal(t.writes[0].category, 'School Garden')
    await click(t.ui, 'Rename'); assert.equal(t.writes[1].values.name, 'Renamed category')
    await click(t.ui, 'Archive'); assert.equal(t.writes[2].values.is_archived, true)
  } finally { await t.ui.unmount() }
})

test('API sends only writable values, keeps idempotency header, and downloads server exports', async () => {
  const calls = [], api = Object.fromEntries(['get', 'post', 'patch'].map(method => [method, async (...args) => { calls.push({ method, args }); return { data: { id: 7 } } }]))
  const context = vm.createContext({ FormData, Blob })
  const module = new vm.SourceTextModule(await readFile(new URL('../../src/api/expenditures.js', import.meta.url), 'utf8'), { context })
  await module.link(() => new vm.SyntheticModule(['default'], function () { this.setExport('default', api) }, { context })); await module.evaluate()
  await module.namespace.createExpenditure({ date: '2026-01-01', amount: '1.25', category: 1, description: 'Receipt', school: 99, recorded_by: 88, is_void: true }, 'retry-same-operation')
  assert.deepEqual(Object.keys(calls[0].args[1]), ['date', 'amount', 'category', 'description'])
  assert.equal(calls[0].args[2].headers['Idempotency-Key'], 'retry-same-operation')
  await module.namespace.exportExpenditures({ period: 'all', supplier_payee: 'School Store' }, 'pdf')
  assert.equal(calls[1].args[1].params.file_format, 'pdf')
  assert.equal(calls[1].args[1].responseType, 'blob')
})
