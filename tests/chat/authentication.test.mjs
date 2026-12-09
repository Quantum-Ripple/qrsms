// Real Axios interceptors and Pinia auth actions, with an in-memory HTTP adapter.
// node --experimental-vm-modules tests/chat/authentication.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import axios from 'axios'
import * as pinia from 'pinia'

const token = seconds => `header.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + seconds })).toString('base64url')}.signature`

async function fixture(handler) {
  const context = vm.createContext({ atob, Date, console })
  let auth, api
  const navigations = [], calls = []
  const synthetic = exports => new vm.SyntheticModule(Object.keys(exports), function () {
    for (const [key, value] of Object.entries(exports)) this.setExport(key, value)
  }, { context })
  const apiModule = new vm.SourceTextModule(await readFile(new URL('../../src/api/axios.js', import.meta.url), 'utf8'), { context })
  await apiModule.link(name => synthetic(name === 'axios' ? { default: axios } : { useAuthStore: () => auth }))
  await apiModule.evaluate()
  api = apiModule.namespace.default
  const storeModule = new vm.SourceTextModule(await readFile(new URL('../../src/stores/authStore.js', import.meta.url), 'utf8'), { context })
  await storeModule.link(name => {
    if (name === 'pinia') return synthetic(pinia)
    if (name === '@/api/axios') return synthetic({ default: api })
    if (name === '../routers') return synthetic({ default: { push: path => navigations.push(path) } })
    return synthetic({ clearAllPendingCompose() {}, clearUserPendingCompose() {}, resetNotificationInbox() {}, resetPrivateChat() {} })
  })
  await storeModule.evaluate()
  pinia.setActivePinia(pinia.createPinia())
  auth = storeModule.namespace.useAuthStore()
  auth.accessToken = token(300)
  auth.user = { id: 1, role: 'principal' }
  api.defaults.adapter = async config => {
    calls.push({ url: config.url, authorization: config.headers.Authorization, retry: config._retry })
    const { data = {}, status = 200 } = await handler(config)
    const response = { data, status, config, headers: {}, statusText: String(status) }
    if (status >= 400) throw new axios.AxiosError('HTTP failure', 'ERR_BAD_REQUEST', config, null, response)
    return response
  }
  return { auth, api, calls, navigations }
}

test('concurrent communication requests refresh once before sending an expiring token', async () => {
  const fresh = token(900)
  const ui = await fixture(config => ({ data: config.url === 'token/refresh/' ? { access: fresh } : { count: 0 } }))
  ui.auth.accessToken = token(10)
  await Promise.all(['notifications/', 'chat/unread-count/', 'chat/conversations/'].map(path => ui.api.get(path)))
  assert.equal(ui.calls.filter(call => call.url === 'token/refresh/').length, 1)
  assert.ok(ui.calls.filter(call => call.url !== 'token/refresh/').every(call => call.authorization === `Bearer ${fresh}`))
})

test('healthy access tokens do not cause extra refresh requests', async () => {
  const ui = await fixture(() => ({ data: { count: 0 } }))
  await ui.api.get('notifications/')
  assert.equal(ui.calls.length, 1)
})

test('public recovery bypasses expired sessions and never refreshes on its own 401', async () => {
  const ui = await fixture(() => ({ status: 401 }))
  ui.auth.accessToken = token(-5)
  for (const path of ['auth/password-reset/request/', 'auth/password-reset/verify/', 'auth/password-reset/confirm/',
    'auth/staff/request-otp/', 'auth/parent/verify-otp/']) {
    await assert.rejects(ui.api.post(path, {}, { headers: { Authorization: 'Bearer stale' } }))
  }
  assert.equal(ui.calls.length, 5)
  assert.ok(ui.calls.every(call => !call.authorization && call.url !== 'token/refresh/'))
  assert.equal(ui.navigations.length, 0)
})

test('concurrent server 401 responses share refresh and retry once with the latest token', async () => {
  const fresh = token(900)
  const ui = await fixture(config => {
    if (config.url === 'token/refresh/') return { data: { access: fresh } }
    return config.headers.Authorization === `Bearer ${fresh}` ? { data: { count: 0 } } : { status: 401 }
  })
  await Promise.all(['notifications/', 'chat/conversations/', 'chat/unread-count/'].map(path => ui.api.get(path)))
  assert.equal(ui.calls.filter(call => call.url === 'token/refresh/').length, 1)
  assert.equal(ui.calls.filter(call => call.retry).length, 3)
  assert.equal(ui.navigations.length, 0)
})

test('failed sign-in does not refresh an old session or enter a retry loop', async () => {
  const ui = await fixture(() => ({ status: 401 }))
  ui.auth.accessToken = token(-5)
  await assert.rejects(ui.auth.login('unknown', 'wrong'))
  assert.deepEqual(ui.calls.map(call => call.url), ['token/'])
  assert.equal(ui.navigations.length, 0)
})

test('rejected refresh clears the session and never sends the protected request', async () => {
  const ui = await fixture(() => ({ status: 401 }))
  ui.auth.accessToken = token(-5)
  await assert.rejects(ui.api.get('notifications/'))
  assert.deepEqual(ui.calls.map(call => call.url), ['token/refresh/'])
  assert.equal(ui.auth.accessToken, null)
  assert.equal(ui.auth.user, null)
  assert.deepEqual(ui.navigations, ['/login'])
})

test('temporary refresh failures preserve the session and allow a later retry', async () => {
  let fail = true
  const fresh = token(900)
  const ui = await fixture(config => config.url === 'token/refresh/'
    ? fail ? { status: 503 } : { data: { access: fresh } } : { data: {} })
  const expired = token(-5)
  ui.auth.accessToken = expired
  await assert.rejects(ui.api.get('notifications/'))
  assert.equal(ui.auth.accessToken, expired)
  assert.equal(ui.navigations.length, 0)
  fail = false
  await ui.api.get('notifications/')
  assert.equal(ui.auth.accessToken, fresh)
})

test('a rejected retry ends the session without starting another refresh', async () => {
  const ui = await fixture(config => config.url === 'token/refresh/'
    ? { data: { access: token(900) } } : { status: 401 })
  await assert.rejects(ui.api.get('notifications/'))
  assert.equal(ui.calls.filter(call => call.url === 'token/refresh/').length, 1)
  assert.equal(ui.calls.filter(call => call.url === 'notifications/').length, 2)
  assert.equal(ui.auth.accessToken, null)
  assert.deepEqual(ui.navigations, ['/login'])
})

test('a late refresh cannot restore a logged-out session', async () => {
  let release
  const ui = await fixture(() => new Promise(resolve => { release = resolve }))
  const refresh = ui.auth.refreshAccessToken()
  await new Promise(resolve => setImmediate(resolve))
  ui.auth.forceLogout()
  release({ data: { access: token(900) } })
  await assert.rejects(refresh, /session changed/)
  assert.equal(ui.auth.accessToken, null)
})

test('a delayed 401 cannot replay an old request under another account', async () => {
  let release
  const ui = await fixture(() => new Promise(resolve => { release = resolve }))
  const request = ui.api.get('chat/conversations/')
  await new Promise(resolve => setImmediate(resolve))
  ui.auth.forceLogout()
  ui.auth.user = { id: 2, role: 'finance' }
  ui.auth.accessToken = token(900)
  release({ status: 401 })
  await assert.rejects(request)
  assert.equal(ui.calls.length, 1)
  assert.equal(ui.auth.user.id, 2)
})
