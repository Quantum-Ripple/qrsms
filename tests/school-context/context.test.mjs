// Real Pinia store and Axios interceptors, isolated module instance per tab.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import axios from 'axios'
import * as pinia from 'pinia'
import * as vue from 'vue'

const row = id => ({ school_id: id, school_name: `Campus ${id}`, role: 'principal', assignment_id: id, revision: 1 })
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }
const tick = () => new Promise(r => setImmediate(r))

async function tab({ saved = new Map(), rows = [row(10), row(20)], role = 'principal', oversight = [], features = {} } = {}) {
  let api, store, transport, allowDiscard = false, handler = null
  const calls = [], resets = { queries: 0, academic: 0, classes: 0, inbox: 0, chat: 0 }
  const auth = vue.reactive({ user: { id: 1, role, school: 10 }, accessToken: 'healthy-fixture-token', sessionGeneration: 0,
    refreshAccessToken: async () => 'refreshed-token', forceLogout() { this.user = null; this.accessToken = null } })
  const storage = { getItem: k => saved.get(k), setItem: (k,v) => saved.set(k,v) }
  const context = vm.createContext({ console, Date, atob, AbortController, sessionStorage: storage, window: { confirm: () => allowDiscard } })
  const modules = new Map()
  const loading = new Map()
  function synthetic(key, exports) {
    if (!modules.has(key)) modules.set(key, new vm.SyntheticModule(Object.keys(exports), function () {
      for (const [k,v] of Object.entries(exports)) this.setExport(k,v)
    }, { context }))
    return modules.get(key)
  }
  function load(file) {
    if (!loading.has(file)) loading.set(file, loadModule(file))
    return loading.get(file)
  }
  async function loadModule(file) {
    if (modules.has(file)) return modules.get(file)
    const module = new vm.SourceTextModule(await readFile(new URL('../../src/' + file, import.meta.url), 'utf8'), { context })
    modules.set(file, module)
    await module.link(name => {
      if (name === 'axios') return synthetic('axios', { default: axios })
      if (name === 'pinia') return synthetic('pinia', pinia)
      if (name === 'vue') return synthetic('vue', vue)
      if (name.includes('authStore')) return synthetic('auth', { useAuthStore: () => auth })
      if (name.includes('academicContextStore')) return synthetic('academic', { useAcademicContextStore: () => ({ clear() { resets.academic++ } }) })
      if (name.includes('classStore')) return synthetic('classes', { useClassStore: () => ({ clearClass() { resets.classes++ } }) })
      if (name.includes('notificationInbox')) return synthetic('inbox', { resetNotificationInbox() { resets.inbox++ } })
      if (name.includes('privateChat')) return synthetic('chat', { resetPrivateChat() { resets.chat++ } })
      if (name.includes('schoolContext/transport')) return load('schoolContext/transport.js')
      if (name === '@/api/axios') return load('api/axios.js')
      throw new Error('Unexpected dependency ' + name)
    })
    return module
  }
  const mod = await load('stores/schoolContextStore.js'); await mod.evaluate()
  pinia.setActivePinia(pinia.createPinia())
  store = mod.namespace.configureSchoolWorkspace({ cancelQueries: async () => {}, clear() { resets.queries++ } })
  api = modules.get('api/axios.js').namespace.default
  transport = modules.get('schoolContext/transport.js').namespace
  api.defaults.adapter = async config => {
    calls.push(config)
    const custom = await handler?.(config)
    const targetId = Number(config.headers['X-School-ID']), workspace = config.headers['X-School-Workspace'] || 'principal'
    const result = custom || { data: config.url === 'school-access/contexts/' ? { assignments: rows, oversight_assignments: oversight, features, default_school_id: 10 }
      : config.url === 'school-access/context/' ? { ...((workspace === 'director' ? oversight : rows).find(row => Number(row.school_id) === targetId) || row(targetId)), capability: workspace, workspace } : { school: targetId } }
    const response = { status: 200, headers: {}, statusText: 'OK', ...result, config }
    if (response.status >= 400) throw new axios.AxiosError('Fixture HTTP failure', 'ERR_BAD_REQUEST', config, null, response)
    return response
  }
  await store.init()
  return { api, auth, store, transport, calls, resets, saved,
    discard(value) { allowDiscard = value }, respond(callback) { handler = callback },
    setRows(value) { rows = value } }
}

test('catalog selects and validates default while keeping identity fields unchanged', async () => {
  const t = await tab()
  assert.equal(t.store.schoolId, 10)
  assert.equal(t.calls[0].headers['X-School-ID'], undefined)
  assert.equal(t.calls[1].headers['X-School-ID'], '10')
  assert.equal(t.auth.user.school, 10)
  await t.store.init()
  assert.equal(t.calls.length, 2)
})

test('identity password and device actions remain usable with no operational school', async () => {
  const t = await tab()
  t.store.generation++; t.store.selected = null
  for (const path of ['password-change/', 'fcm/register/', 'fcm/deactivate/']) {
    await t.api.post(path, {})
    assert.equal(t.calls.at(-1).headers['X-School-ID'], undefined)
  }
})

test('request captures synchronously before the first asynchronous interceptor', async () => {
  const t = await tab()
  const pending = t.api.get('students/')
  t.store.generation++; t.store.selected = row(20)
  await assert.rejects(pending, { code: 'ERR_SCHOOL_CONTEXT_CHANGED' })
  assert.equal(t.calls.filter(c => c.url === 'students/').length, 0)
  assert.equal(t.transport.pendingSchoolWrites(), 0)
})

test('switching during proactive token refresh never retargets the old request', async () => {
  const t = await tab(), entered = deferred(), release = deferred()
  t.auth.accessToken = `header.${Buffer.from(JSON.stringify({ exp: 1 })).toString('base64url')}.signature`
  t.auth.refreshAccessToken = async () => { entered.resolve(); await release.promise; return 'fresh' }
  const pending = t.api.get('students/'); await entered.promise
  t.store.generation++; t.store.selected = row(20)
  release.resolve()
  await assert.rejects(pending, { code: 'ERR_SCHOOL_CONTEXT_CHANGED' })
  assert.equal(t.calls.filter(c => c.url === 'students/').length, 0)
})

test('an old 401 retry cannot run in a newly selected school', async () => {
  const t = await tab(), entered = deferred(), release = deferred()
  t.respond(config => config.url === 'students/' ? { status: 401, data: {} } : undefined)
  t.auth.refreshAccessToken = async () => { entered.resolve(); await release.promise; return 'fresh' }
  const pending = t.api.get('students/'); await entered.promise
  t.store.generation++; t.store.selected = row(20); release.resolve()
  await assert.rejects(pending, { code: 'ERR_SCHOOL_CONTEXT_CHANGED' })
  const requests = t.calls.filter(c => c.url === 'students/')
  assert.equal(requests.length, 1); assert.equal(requests[0].headers['X-School-ID'], '10')
})

test('late old-school responses are rejected even if a transport ignores cancellation', async () => {
  const t = await tab(), entered = deferred(), release = deferred()
  t.respond(async c => { if (c.url === 'students/') { entered.resolve(); await release.promise; return { data: { private: 'old-school' } } } })
  const pending = t.api.get('students/'); await entered.promise
  await t.store.switchSchool(20); release.resolve()
  await assert.rejects(pending)
  assert.equal(t.store.schoolId, 20)
})

test('payment and campaign submissions block switching until their original request finishes', async () => {
  for (const path of ['mpesa/staff-stk-push/', 'sms/campaigns/']) {
    const t = await tab(), entered = deferred(), release = deferred()
    t.respond(async c => { if (c.url === path) { entered.resolve(); await release.promise; return { data: { school: 10, accepted: true } } } })
    const pending = t.api.post(path, { client_request_id: 'original-intent' }); await entered.promise
    assert.equal(await t.store.switchSchool(20), false)
    assert.equal(t.store.schoolId, 10)
    release.resolve(); assert.equal((await pending).data.school, 10)
    assert.equal(await t.store.switchSchool(20), true)
  }
})

test('unsaved forms require discard confirmation and switching clears workspace caches', async () => {
  const t = await tab(); t.store.dirty = true
  const count = t.calls.length, resetCount = t.resets.queries, scope = t.store.scopeKey
  assert.equal(await t.store.switchSchool(20), false)
  assert.equal(t.calls.length, count)
  t.discard(true)
  assert.equal(await t.store.switchSchool(20), true)
  assert.notEqual(t.store.scopeKey, scope)
  assert.equal(t.store.dirty, false)
  assert.equal(t.resets.queries, resetCount + 1)
  assert.ok(t.resets.academic && t.resets.classes && t.resets.chat && t.resets.inbox)
})

test('two tabs keep independent school state, request headers and tab storage', async () => {
  const a = await tab(), b = await tab()
  await a.store.switchSchool(20)
  assert.equal(b.store.schoolId, 10)
  assert.equal((await a.api.get('students/')).data.school, 20)
  assert.equal((await b.api.get('students/')).data.school, 10)
  assert.equal([...a.saved.values()][0], '20'); assert.equal([...b.saved.values()][0], '10')
})

test('remembered school is revalidated and a revoked remembered choice is ignored', async () => {
  const saved = new Map([['qrsms:school-context:1:principal', '20']])
  const restored = await tab({ saved })
  assert.equal(restored.store.schoolId, 20)
  const revoked = await tab({ saved, rows: [row(10)] })
  assert.equal(revoked.store.schoolId, 10)
})

test('open-tab revocation clears context and refreshes catalog without replay or logout', async () => {
  const t = await tab(); await t.store.switchSchool(20); t.setRows([row(10)])
  t.respond(c => c.url === 'students/' ? { status: 403, data: { code: 'school_access_revoked', detail: 'Revoked' } } : undefined)
  await assert.rejects(t.api.get('students/')); await tick()
  assert.equal(t.store.selected, null)
  assert.deepEqual([...t.store.assignments].map(r => r.school_id), [10])
  assert.equal(t.auth.user.id, 1)
  assert.equal(t.calls.filter(c => c.url === 'students/').length, 1)
  await assert.rejects(async () => t.api.post('payments/', {}), { code: 'ERR_SCHOOL_CONTEXT_CHANGED' })
})

test('a failed target validation keeps the previous authorized context', async () => {
  const t = await tab()
  t.respond(c => c.url === 'school-access/context/' ? { status: 403, data: { detail: 'Unavailable' } } : undefined)
  assert.equal(await t.store.switchSchool(20), false)
  assert.equal(t.store.schoolId, 10)
})

test('lost submission response releases switching lock and preserves original intent payload', async () => {
  const t = await tab()
  t.respond(c => { if (c.url === 'sms/campaigns/') throw new Error('Response lost after acceptance') })
  const intent = { client_request_id: 'stable-recovery-id', school: 10 }
  await assert.rejects(t.api.post('sms/campaigns/', intent))
  assert.equal(t.transport.pendingSchoolWrites(), 0)
  await t.store.switchSchool(20)
  assert.equal(intent.school, 10); assert.equal(intent.client_request_id, 'stable-recovery-id')
  assert.equal(t.calls.filter(c => c.url === 'sms/campaigns/').length, 1)
})

const directorTab = options => tab({ role: 'director', rows: [10,20].map(id => ({ ...row(id), role: 'director', capability: 'principal' })),
  oversight: [10,20].map(id => ({ ...row(id), role: 'director', capability: 'director' })), features: { director: true, institutional_reporting: true }, ...options })

test('Director operations use the existing context while actual identity remains Director', async () => {
  const t = await directorTab()
  assert.equal(t.transport.operationalRole(t.auth.user), 'principal')
  assert.equal(t.store.schoolId, 10)
  await t.store.switchSchool(20)
  assert.equal(t.auth.user.role, 'director'); assert.equal(t.auth.user.school, 10)
  assert.equal(t.calls.at(-1).headers['X-School-Workspace'], 'principal')
})

test('oversight removes operational selection and rejects financial writes without retargeting', async () => {
  const t = await directorTab()
  assert.equal(await t.store.enterWorkspace('director'), true)
  assert.equal(t.store.schoolId, null); assert.equal(t.store.selected.school_id, 10)
  assert.equal(t.transport.operationalSchoolId(t.auth.user), null)
  assert.throws(() => t.api.post('payments/', {}), { code: 'ERR_SCHOOL_CONTEXT_CHANGED' })
  await t.api.get('institutional/report/', { _schoolReport: true })
  assert.equal(t.calls.at(-1).headers['X-School-ID'], undefined)
  assert.equal(await t.store.enterWorkspace('principal', 20), true)
  assert.equal(t.store.schoolId, 20)
})

test('pending writes and dirty forms guard both directions of a workspace change', async () => {
  const t = await directorTab(), entered = deferred(), release = deferred()
  t.respond(async c => { if (c.url === 'payments/') { entered.resolve(); await release.promise; return { data: {} } } })
  const pending = t.api.post('payments/', {}); await entered.promise
  assert.equal(await t.store.enterWorkspace('director'), false)
  release.resolve(); await pending
  t.store.dirty = true
  assert.equal(await t.store.enterWorkspace('director'), false)
  t.discard(true); assert.equal(await t.store.enterWorkspace('director'), true)
  assert.equal(t.store.dirty, false)
})

test('late institutional reads cannot enter a newly opened school workspace', async () => {
  const t = await directorTab(), entered = deferred(), release = deferred()
  await t.store.enterWorkspace('director')
  t.respond(async c => { if (c.url === 'institutional/report/') { entered.resolve(); await release.promise; return { data: { old: true } } } })
  const pending = t.api.get('institutional/report/', { _schoolReport: true }); await entered.promise
  await t.store.enterWorkspace('principal', 20); release.resolve()
  await assert.rejects(pending)
  assert.equal(t.store.schoolId, 20)
})

test('multi-school Principal reporting is gated separately from Director oversight', async () => {
  const t = await tab({ features: { institutional_reporting: true } })
  assert.equal(t.store.canReport, true); assert.equal(t.store.canOversee, false)
  assert.equal(await t.store.enterWorkspace('director'), false)
  assert.equal(await t.store.enterWorkspace('principal-reports'), true)
  assert.equal(t.store.schoolId, null)
  const single = await tab({ rows: [row(10)], features: { institutional_reporting: true } })
  assert.equal(single.store.canReport, false)
})

test('a failed oversight validation retains the preceding school and generation', async () => {
  const t = await directorTab(), generation = t.store.generation
  t.respond(c => c.url === 'school-access/context/' ? { status: 403, data: { detail: 'Revoked' } } : undefined)
  assert.equal(await t.store.enterWorkspace('director'), false)
  assert.equal(t.store.workspace, 'principal'); assert.equal(t.store.schoolId, 10); assert.equal(t.store.generation, generation)
})
