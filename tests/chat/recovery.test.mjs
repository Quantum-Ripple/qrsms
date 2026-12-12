import test from 'node:test'
import assert from 'node:assert/strict'
import { componentHarness } from './component-harness.mjs'

const base = 'auth/password-reset/'
const input = (ui, id) => ui.all(node => node.props.id === id)[0]
const form = ui => ui.all(node => node.type === 'form')[0]
const submit = ui => form(ui).props.onSubmit({ preventDefault() {} })
const edit = (ui, id, value) => input(ui, id).props['onUpdate:modelValue'](value)
function clock() {
  let now = 1000000, id = 0
  const intervals = new Map()
  return { intervals, Date: { now: () => now }, setInterval: fn => { intervals.set(++id, fn); return id },
    clearInterval: key => intervals.delete(key), advance(ms) { now += ms; for (const fn of [...intervals.values()]) fn() } }
}
async function setup() {
  const timers = clock(), ui = await componentHarness({ recovery: true, timers })
  let sequence = 0
  ui.fixture.respond = call => {
    if (call.path === base+'request/') return { data: { challenge_id: 'challenge-'+(++sequence), expires_in: 300, resend_after: 60, masked_phone: 'your registered phone' } }
    if (call.path === base+'verify/') return { data: { reset_token: 'synthetic-reset-token', username: 'existing-login', expires_in: 600 } }
    if (call.path === base+'confirm/') return { data: { detail: 'Password saved.' } }
  }
  ui.mount(); await ui.settle()
  return { ui, timers }
}
async function request(ui) {
  edit(ui, 'identifier', 'shared@example.test'); await ui.settle()
  await submit(ui); await ui.settle()
}

test('one recovery form sends only registered identity and optional unique login, then completes verification and reset', async () => {
  const { ui } = await setup()
  try {
    edit(ui, 'recoveryLogin', 'unique-login')
    await request(ui)
    assert.match(ui.text(ui.root), /If your details identify an eligible account/)
    assert.equal(ui.all(node => node.type === 'select').length, 0)
    assert.deepEqual(ui.fixture.calls[0].body, { identifier: 'shared@example.test', login: 'unique-login' })
    input(ui, 'otp').props.onInput({ target: { value: '123456' } }); await ui.settle()
    await submit(ui); await ui.settle()
    assert.equal(input(ui, 'setupUsername').value, 'existing-login')
    edit(ui, 'setupUsername', 'updated-login')
    edit(ui, 'newPassword', 'Synthetic!New7392'); edit(ui, 'confirmPassword', 'Synthetic!New7392'); await ui.settle()
    await submit(ui); await ui.settle()
    assert.deepEqual(ui.fixture.calls.map(call => call.path), [base+'request/', base+'verify/', base+'confirm/'])
    assert.equal(ui.fixture.calls.at(-1).body.username, 'updated-login')
    assert.equal(ui.router.currentRoute.value.fullPath, '/login?password_updated=1')
  } finally { await ui.unmount() }
})

test('login displays a clear success notice after password setup', async () => {
  const ui = await componentHarness({ recovery: true })
  try {
    const page = await ui.load(new URL('../../src/views/LoginPage.vue', import.meta.url))
    await page.evaluate()
    await ui.router.push('/login?password_updated=1')
    ui.mount(page.namespace.default); await ui.settle()
    assert.match(ui.text(ui.root), /password has been set successfully/)
    assert.equal(ui.all(node => node.props.role === 'status').length, 1)
    await ui.router.replace('/login'); await ui.settle()
    assert.doesNotMatch(ui.text(ui.root), /password has been set successfully/)
  } finally { await ui.unmount() }
})

test('username validation errors keep the verified form and edits available for correction', async () => {
  const { ui } = await setup()
  try {
    await request(ui)
    input(ui, 'otp').props.onInput({ target: { value: '123456' } }); await ui.settle()
    await submit(ui); await ui.settle()
    edit(ui, 'setupUsername', ''); await ui.settle()
    edit(ui, 'newPassword', 'Synthetic!New7392'); edit(ui, 'confirmPassword', 'Synthetic!New7392'); await ui.settle()
    await submit(ui); await ui.settle()
    assert.equal(ui.fixture.calls.some(call => call.path === base+'confirm/'), false)
    edit(ui, 'setupUsername', 'taken-login'); await ui.settle()
    ui.fixture.respond = call => {
      if (call.path === base+'confirm/') throw { response: { data: { username: ['This username is already taken.'] } } }
    }
    await submit(ui); await ui.settle()
    assert.match(ui.text(ui.root), /This username is already taken/)
    assert.equal(input(ui, 'setupUsername').value, 'taken-login')
    assert.ok(input(ui, 'newPassword'))
  } finally { await ui.unmount() }
})

test('resend uses elapsed time after a background pause and replaces the challenge used for verification', async () => {
  const { ui, timers } = await setup()
  try {
    await request(ui)
    assert.equal(ui.button('Resend in 60s').props.disabled, true)
    timers.advance(61000); await ui.settle()
    await ui.button('Resend code').props.onClick(); await ui.settle()
    assert.equal(ui.button('Resend in 60s').props.disabled, true)
    assert.match(ui.text(ui.root), /Use only the latest code/)
    input(ui, 'otp').props.onInput({ target: { value: '654321' } }); await ui.settle()
    await submit(ui); await ui.settle()
    assert.equal(ui.fixture.calls.at(-1).body.challenge_id, 'challenge-2')
  } finally { await ui.unmount() }
})

test('an in-flight request and resend reject duplicate clicks and verification while resending', async () => {
  const { ui, timers } = await setup()
  try {
    let release
    ui.fixture.hold = call => call.path === base+'request/' ? new Promise(resolve => { release = resolve }) : null
    edit(ui, 'identifier', 'test@example.test'); await ui.settle()
    const first = submit(ui); const duplicate = submit(ui)
    assert.equal(ui.fixture.calls.length, 1)
    release({ data: { challenge_id: 'original', expires_in: 300, resend_after: 60 } })
    await Promise.all([first, duplicate]); await ui.settle()
    timers.advance(61000); await ui.settle()
    input(ui, 'otp').props.onInput({ target: { value: '123456' } }); await ui.settle()
    const resend = ui.button('Resend code').props.onClick()
    await submit(ui)
    assert.equal(ui.fixture.calls.length, 2)
    release({ data: { challenge_id: 'replacement', expires_in: 300, resend_after: 60 } })
    await resend; await ui.settle()
  } finally { await ui.unmount() }
})

test('a 429 retry deadline remains accurate across Back and code expiry blocks verification', async () => {
  const { ui, timers } = await setup()
  try {
    await request(ui); timers.advance(61000); await ui.settle()
    ui.fixture.respond = call => { if (call.path === base+'request/') throw { response: { status: 429, headers: { 'retry-after': '120' }, data: { detail: 'Please wait.' } } } }
    await ui.button('Resend code').props.onClick(); await ui.settle()
    assert.ok(ui.button('Resend in 120s'))
    await ui.button('Back').props.onClick(); await ui.settle()
    assert.equal(ui.button('Try again in 120s').props.disabled, true)
    timers.advance(121000); await ui.settle()
    assert.equal(ui.button('Send verification code').props.disabled, false)
  } finally { await ui.unmount() }
  const second = await setup()
  try {
    await request(second.ui); second.timers.advance(301000); await second.ui.settle()
    input(second.ui, 'otp').props.onInput({ target: { value: '123456' } }); await second.ui.settle()
    assert.equal(second.ui.button('Verify code').props.disabled, true)
    assert.match(second.ui.text(second.ui.root), /code has expired/)
  } finally { await second.ui.unmount() }
})

test('late responses after leaving recovery cannot recreate timers or retain a new challenge', async () => {
  const { ui, timers } = await setup()
  let release
  ui.fixture.hold = () => new Promise(resolve => { release = resolve })
  edit(ui, 'identifier', 'test@example.test'); await ui.settle()
  const pending = submit(ui)
  await ui.unmount()
  release({ data: { challenge_id: 'late', expires_in: 300, resend_after: 60 } })
  await pending
  assert.equal(timers.intervals.size, 0)
})
