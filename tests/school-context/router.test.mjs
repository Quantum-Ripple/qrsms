// Exercise the actual registered application guard; view imports are inert here.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

async function navigate({ role = 'director', path = '/director', assignments = [{ school_id: 2 }], oversee = false, report = false, transition = true } = {}) {
  let guard, loggedOut = false
  const entered = [], user = { id: 7, role, school: 1 }
  const contextStore = { assignments, canOversee: oversee, canReport: report, workspace: 'principal',
    init: async () => {}, enterWorkspace: async value => { entered.push(value); return transition } }
  const context = vm.createContext({ console })
  const synthetic = exports => new vm.SyntheticModule(Object.keys(exports), function () {
    for (const [key, value] of Object.entries(exports)) this.setExport(key, value)
  }, { context })
  const transport = new vm.SourceTextModule(await readFile(new URL('../../src/schoolContext/transport.js', import.meta.url), 'utf8'), { context })
  await transport.link(() => { throw new Error('Unexpected transport dependency') })
  const module = new vm.SourceTextModule(await readFile(new URL('../../src/routers/index.js', import.meta.url), 'utf8'), { context })
  await module.link(name => {
    if (name === 'vue-router') return synthetic({ createWebHistory: () => ({}), createRouter: () => ({ beforeEach: fn => { guard = fn } }) })
    if (name.includes('api/Auth')) return synthetic({ default: { getUser: () => user, isAuthenticated: () => true, logout: () => { loggedOut = true } } })
    if (name.includes('schoolContextStore')) return synthetic({ useSchoolContextStore: () => contextStore })
    if (name.includes('communication/navigation')) return synthetic({ communicationAccess: () => true })
    if (name.includes('schoolContext/transport')) return transport
    return synthetic({ default: name.endsWith('.vue') ? {} : [] })
  })
  await module.evaluate()
  const results = []
  await guard({ path, meta: {}, params: {}, query: {} }, { path: '/principal' }, value => results.push(value))
  assert.equal(results.length, 1)
  return { target: results[0], entered, loggedOut, user }
}

test('Director with remaining Principal-only grants lands in authorized school operations', async () => {
  const result = await navigate()
  assert.equal(result.target, '/principal'); assert.equal(result.user.role, 'director'); assert.equal(result.loggedOut, false)
})
test('Director with no remaining grants sees access recovery without scalar fallback', async () => {
  const result = await navigate({ assignments: [] })
  assert.equal(result.target, '/access-unavailable'); assert.equal(result.loggedOut, false)
})
test('Principal without oversight cannot enter Director workspace', async () => {
  assert.equal((await navigate({ role: 'principal' })).target, '/principal')
})
test('Finance identity cannot borrow the Principal route tree', async () => {
  assert.equal((await navigate({ role: 'finance', path: '/principal' })).target, '/finance')
})
test('a canceled workspace transition cancels navigation without logging out', async () => {
  const result = await navigate({ oversee: true, transition: false })
  assert.equal(result.target, false); assert.equal(result.loggedOut, false)
})
test('a Principal with explicit oversight enters that workspace without role promotion', async () => {
  const result = await navigate({ role: 'principal', oversee: true })
  assert.equal(result.target, undefined); assert.deepEqual(result.entered, ['director']); assert.equal(result.user.role, 'principal')
})
