// Real Chromium/Vue interactions with a closed, synthetic HTTP boundary.
// Backend financial/storage behavior is verified by finance.tests.test_expenditures.
import assert from 'node:assert/strict'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createServer } from 'vite'
import { launchBrowser } from '../responsive/browser.js'
import { fixture } from '../responsive/fixtures.js'

process.env.VITE_API_BASE_URL = '/api/v1/'
const vite = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0 } })
await vite.listen()
const base = new URL(vite.resolvedUrls.local[0]).origin
const browser = await launchBrowser()
const directory = await mkdtemp(path.join(tmpdir(), 'qrsms-expense-browser-'))
const calls = [], errors = [], downloads = [], widths = [1920, 1440, 1366, 1280, 1024, 768, 390, 360]
let role = 'finance', listState = 'normal', nextId = 1000
const categories = [{ id: 1, name: 'Utilities', is_system: true }, { id: 2, name: 'Salaries', is_system: true }, { id: 3, name: 'Supplies', is_system: true }]
const expense = (id, values = {}) => ({ id, date: '2026-12-01', amount: '1234567890.25', category: 1, category_name: 'Utilities',
  description: `Browser fixture expense ${id} — recorded school operating costs with a readable description`, supplier_payee: 'Local school supplier',
  payment_method: 'bank', transaction_reference: `EXP-${id}`, notes: 'External expense, already incurred', source: id === 2 ? 'payroll' : 'manual',
  can_edit: id !== 2, can_void: id !== 2, is_void: false, recorded_by_name: 'finance@synthetic.test', recorded_at: '2026-12-22T08:00:00Z',
  updated_at: null, supporting_document: null, ...values })
let records = Array.from({ length: 67 }, (_, index) => expense(index + 1))
const history = new Map()
const school = { school_id: 1, school_name: 'Expense Test School', role: 'principal', capability: 'principal', workspace: 'principal', assignment_id: 1, revision: 1 }
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
async function wait(expression) {
  for (let attempt = 0; attempt < 200; attempt++) { if (await browser.evaluate(expression)) return; await delay(100) }
  throw new Error('Timed out: ' + expression + '\n' + await browser.evaluate('document.body.innerText.slice(0,1800)') + '\n' + JSON.stringify(browser.errors))
}
const click = async text => {
  await wait(`[...document.querySelectorAll('button')].some(b=>b.innerText.trim()===${JSON.stringify(text)}&&!b.disabled)`)
  return browser.evaluate(`(()=>{const button=[...document.querySelectorAll('button')].find(b=>b.innerText.trim()===${JSON.stringify(text)});button.click()})()`)
}
async function setField(label, value, root = 'dialog[open] .expense-form') {
  await browser.evaluate(`(()=>{const root=document.querySelector(${JSON.stringify(root)});const label=[...root.querySelectorAll('label')].find(l=>l.textContent.trim().startsWith(${JSON.stringify(label)}));const e=label.querySelector('input,select,textarea');const proto=e.tagName==='SELECT'?HTMLSelectElement.prototype:e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))})()`)
}
function report(params) {
  let rows = [...records].reverse()
  const search = (params.get('search') || '').toLowerCase()
  if (search) rows = rows.filter(row => [row.description, row.supplier_payee, row.transaction_reference].some(value => value.toLowerCase().includes(search)))
  const status = params.get('status') || 'active'
  if (status !== 'all') rows = rows.filter(row => row.is_void === (status === 'voided'))
  if (params.get('category')) rows = rows.filter(row => String(row.category) === params.get('category'))
  if (params.get('period') === 'year' && params.get('academic_year') === '2') rows = []
  if (listState === 'empty') rows = []
  const active = rows.filter(row => !row.is_void), count = rows.length, size = Number(params.get('page_size') || 25), page = Number(params.get('page') || 1)
  const total = active.reduce((sum, row) => sum + Number(row.amount), 0).toFixed(2)
  return { count, next: page * size < count ? 'next' : null, previous: page > 1 ? 'previous' : null,
    results: rows.slice((page - 1) * size, page * size), currency: 'KES', school: { id: 1, name: school.school_name },
    period: { mode: params.get('period'), label: params.get('period') === 'all' ? 'All expenditure dates' : 'Term 3 · 2026', from: params.get('period') === 'all' ? null : '2026-09-01', to: params.get('period') === 'all' ? null : '2026-12-31' },
    summary: { record_count: count, active_count: active.length, voided_count: count - active.length, total_expenditure: total,
      average_expenditure: active.length ? (Number(total) / active.length).toFixed(2) : '0.00', highest_category: active.length ? { name: 'Utilities', amount: total } : null } }
}
browser.on('Fetch.requestPaused', async ({ requestId, request }) => {
  try {
    const url = new URL(request.url)
    if (url.origin === base && !url.pathname.startsWith('/api/')) return await browser.command('Fetch.continueRequest', { requestId })
    if (url.origin !== base) return await browser.command('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
    const endpoint = url.pathname.replace('/api/v1/', ''), method = request.method
    calls.push({ endpoint, method, query: Object.fromEntries(url.searchParams), headers: request.headers })
    let data = fixture(request.url, role), status = 200, type = 'application/json'
    const body = request.postData?.startsWith('{') ? JSON.parse(request.postData) : {}
    if (endpoint === 'users/me/') data = { id: 1, role, school: 1, school_name: school.school_name, first_name: 'Finance', last_name: 'Tester' }
    if (endpoint === 'school-access/contexts/') data = { mode: 'authoritative', multi_school_enabled: true, default_school_id: 1, assignments: [school], oversight_assignments: [], features: { director: false, institutional_reporting: false } }
    if (endpoint === 'school-access/context/') data = school
    if (endpoint === 'academic-context/') data = { current_year_id: 1, current_term_id: 1, years: [
      { id: 1, year: '2026', start_date: '2026-09-01', end_date: '2027-07-31', terms: [{ id: 1, name: 'Term 3', start_date: '2026-09-01', end_date: '2026-12-31' }] },
      { id: 2, year: '2025', start_date: '2025-09-01', end_date: '2026-07-31', terms: [{ id: 2, name: 'Term 2', start_date: '2026-01-01', end_date: '2026-04-01' }] },
    ] }
    if (endpoint === 'expenditure-categories/') {
      if (method === 'POST') { data = { id: 50, name: body.name, is_system: false, is_archived: false }; categories.push(data); status = 201 }
      else data = categories
    }
    if (endpoint === 'expenditures/') {
      if (method === 'POST') { data = expense(nextId++, { ...body, category_name: categories.find(row => row.id === Number(body.category))?.name }); records.push(data); status = 201 }
      else if (listState === 'error') { status = 503; data = { detail: 'Synthetic register request unavailable.' } }
      else { if (listState === 'loading') await delay(600); data = report(url.searchParams) }
    }
    if (/^expenditures\/\d+\/$/.test(endpoint)) {
      const row = records.find(row => row.id === Number(endpoint.split('/')[1]))
      if (method === 'PATCH') { history.set(row.id, [{ id: 1, action: 'CORRECT', at: '2026-12-22T09:00:00Z', actor_name: 'finance@synthetic.test', reason: body.correction_reason, before: { amount: row.amount }, after: { amount: body.amount || row.amount } }]); Object.assign(row, body) }
      data = row
    }
    if (/\/history\/$/.test(endpoint)) data = history.get(Number(endpoint.split('/')[1])) || []
    if (/\/documents\/$/.test(endpoint)) data = []
    if (/\/void\/$/.test(endpoint)) { const row = records.find(row => row.id === Number(endpoint.split('/')[1])); Object.assign(row, { is_void: true, can_edit: false, can_void: false, void_reason: body.reason, voided_by_name: 'finance@synthetic.test', voided_at: '2026-12-22T09:00:00Z' }); data = row }
    if (endpoint === 'expenditures/export/') { type = url.searchParams.get('file_format') === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'; data = 'Synthetic browser download; real report contents are tested in Django.' }
    await browser.command('Fetch.fulfillRequest', { requestId, responseCode: status, responseHeaders: [{ name: 'Content-Type', value: type }], body: Buffer.from(type === 'application/json' ? JSON.stringify(data) : data).toString('base64') })
  } catch (error) { if (!error.message.includes('Invalid InterceptionId')) errors.push(error.message) }
})
await browser.command('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] })
await browser.command('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: directory, eventsEnabled: true })
browser.on('Browser.downloadWillBegin', event => downloads.push(event.suggestedFilename))
try {
  await browser.command('Page.navigate', { url: base + '/finance/expenditures' })
  await wait(`document.body.innerText.includes('67 matching records')`)
  for (const width of widths) {
    await browser.viewport(width, 900); await delay(150)
    const metrics = await browser.evaluate(`(()=>{const main=document.querySelector('main');return {document:document.documentElement.scrollWidth-innerWidth,main:main.scrollWidth-main.clientWidth,summary:[...document.querySelectorAll('.exp-stat')].some(e=>e.scrollWidth>e.clientWidth+1)}})()`)
    assert.ok(metrics.document <= 1 && metrics.main <= 1 && !metrics.summary, `${width}px register overflow: ${JSON.stringify(metrics)}`)
    await click('Record Expense'); await wait(`!!document.querySelector('dialog[open] .expense-form')`)
    const dialog = await browser.evaluate(`(()=>{const d=document.querySelector('dialog[open]'),r=d.getBoundingClientRect();return {left:r.left,right:r.right,height:r.height,overflow:d.scrollWidth-d.clientWidth}})()`)
    assert.ok(dialog.left >= 0 && dialog.right <= width + 1 && dialog.height <= 900 && dialog.overflow <= 1, `${width}px form overflow`)
    await click('Cancel'); await wait(`!document.querySelector('dialog[open]')`)
  }
  await browser.viewport(1366, 900)
  await click('Next'); await wait(`document.body.innerText.includes('Page 2 of 3')`)
  await click('Record Expense'); await wait(`!!document.querySelector('dialog[open] .expense-form')`)
  await setField('Amount', '12.50'); await setField('Expense category', '3'); await setField('Description', 'Browser recorded expense')
  await click('Add a school category'); await wait(`document.querySelectorAll('dialog[open]').length===2`)
  await browser.evaluate(`(()=>{const e=document.querySelector('#expense-new-category');e.value='Browser category';e.dispatchEvent(new Event('input',{bubbles:true}));e.form.requestSubmit()})()`)
  await wait(`document.querySelectorAll('dialog[open]').length===1 && [...document.querySelectorAll('.expense-form option')].some(e=>e.textContent==='Browser category')`)
  assert.equal(await browser.evaluate(`document.querySelector('.expense-form textarea').value`), 'Browser recorded expense')
  await browser.evaluate(`(()=>{const b=[...document.querySelectorAll('dialog[open] button')].find(b=>b.innerText==='Save and add another');b.click();b.click()})()`)
  await wait(`document.body.innerText.includes('Ready for the next expense')`)
  assert.equal(calls.filter(call => call.endpoint === 'expenditures/' && call.method === 'POST').length, 1)
  assert.equal(await browser.evaluate(`document.querySelector('.expense-form input[type=number]').value`), '')
  assert.equal(await browser.evaluate(`document.querySelector('.expense-form textarea').value`), '')
  await click('Cancel'); await wait(`!document.querySelector('dialog[open]')`)
  await wait(`document.body.innerText.includes('68 matching records')`)
  await click('View'); await wait(`location.pathname.includes('expense-details/') && document.body.innerText.includes('Record history')`)
  await click('Edit expense'); await wait(`!!document.querySelector('dialog[open] .expense-form')`)
  await setField('Amount', '13.75'); await setField('Correction reason', 'Correct browser receipt amount')
  await click('Save correction'); await wait(`!document.querySelector('dialog[open]') && document.body.innerText.includes('Correct browser receipt amount')`)
  await click('Void expense'); await wait(`document.querySelector('dialog[open] textarea')`)
  await browser.evaluate(`(()=>{const e=document.querySelector('dialog[open] textarea');e.value='Wrong browser receipt recorded';e.dispatchEvent(new Event('input',{bubbles:true}));e.form.requestSubmit()})()`)
  await wait(`!document.querySelector('dialog[open]') && document.body.innerText.includes('Voided expenditure')`)
  await click('Back to expenditure register'); await wait(`location.pathname==='/finance/expenditures' && document.body.innerText.includes('matching records')`)
  await click('Export Excel'); await click('Export PDF')
  await wait(`!document.body.innerText.includes('Preparing')`)
  assert.equal(calls.filter(call => call.endpoint === 'expenditures/export/').length, 2)
  assert.ok(calls.filter(call => call.endpoint === 'expenditures/export/').every(call => !call.query.page))
  await browser.command('Page.navigate', { url: base + '/finance/expense-details/2' })
  await wait(`document.body.innerText.includes('existing payroll functionality')`)
  assert.equal(await browser.evaluate(`[...document.querySelectorAll('button')].some(b=>['Edit expense','Void expense'].includes(b.innerText))`), false)
  role = 'principal'
  await browser.command('Page.navigate', { url: base + '/principal/principal/finance/expenditure?expenditure=1' })
  await wait(`document.querySelector('dialog[open]') && document.body.innerText.includes('Browser fixture expense 1')`)
  assert.equal(await browser.evaluate(`[...document.querySelectorAll('button')].some(b=>['Record Expense','Manage Categories','Edit expense','Void expense'].includes(b.innerText))`), false)
  await click('View all expenditures'); await wait(`!location.search.includes('expenditure=') && !document.querySelector('dialog[open]')`)
  listState = 'error'; await click('Apply filters'); await wait(`document.body.innerText.includes('Synthetic register request unavailable')`)
  listState = 'empty'; await click('Retry'); await wait(`document.body.innerText.includes('No expenditures in this reporting period')`)
  listState = 'normal'; await click('Apply filters'); await wait(`document.body.innerText.includes('67 matching records')`)
  const files = await readdir(directory)
  assert.ok(files.some(name => name.endsWith('.xlsx')) && files.some(name => name.endsWith('.pdf')), 'Both exports downloaded to the isolated directory')
  assert.deepEqual(errors, []); assert.deepEqual(browser.errors, [])
  console.log(JSON.stringify({ widths, checked: ['register', 'modal', 'pagination', 'record-once', 'save-and-add-another', 'custom-category', 'correction', 'void', 'payroll-protection', 'principal-review', 'deep-link-reset', 'exports', 'error-retry', 'empty-state'], downloads: files }))
} finally {
  await browser.close(); await vite.close()
  const relative = path.relative(path.resolve(tmpdir()), path.resolve(directory))
  if (!relative.startsWith('qrsms-expense-browser-') || relative.includes(path.sep)) throw new Error('Unexpected browser artifact directory')
  await rm(directory, { recursive: true, force: true, maxRetries: 4 })
}
