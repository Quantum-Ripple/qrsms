import test from 'node:test'
import assert from 'node:assert/strict'
import { componentHarness } from './component-harness.mjs'

const input = (ui, id) => ui.all(node => node.props.id === id)[0]
const edit = (ui, id, value) => input(ui, id).props['onUpdate:modelValue'](value)
const submit = ui => ui.all(node => node.type === 'form')[0].props.onSubmit({ preventDefault() {} })
function clock() {
  let now = 1000000, id = 0
  const intervals = new Map()
  return { intervals, Date: { now: () => now }, setInterval: fn => { intervals.set(++id, fn); return id },
    clearInterval: key => intervals.delete(key), advance(ms) { now += ms; for (const fn of [...intervals.values()]) fn() } }
}
async function setup({ demo = false } = {}) {
  const timers = clock(), ui = await componentHarness({ recovery: true, timers })
  const calls = []
  ui.auth.user = null; ui.auth.isAuthenticated = false
  ui.auth.login = async (...args) => { calls.push(['login', ...args]); return {
    requires_2fa: true, challenge_id: 'original', expires_in: 300, resend_after: 60,
    masked_phone: '071*****70',
    ...(demo ? { delivery_mode: 'demo', demo_code: '012345', masked_phone: '' } : {}),
  } }
  ui.auth.verifyLoginOTP = async (...args) => { calls.push(['verify', ...args]); return { id: 7, role: 'finance' } }
  ui.auth.resendLoginOTP = async (...args) => { calls.push(['resend', ...args]); return {
    requires_2fa: true, challenge_id: 'replacement', expires_in: 300, resend_after: 60,
    masked_phone: '071*****70',
    ...(demo ? { delivery_mode: 'demo', demo_code: '654321', masked_phone: '' } : {}),
  } }
  const page = await ui.load(new URL('../../src/views/LoginPage.vue', import.meta.url))
  await page.evaluate()
  await ui.router.push('/login')
  ui.mount(page.namespace.default); await ui.settle()
  return { ui, timers, calls }
}
async function login(ui) {
  edit(ui, 'loginUsername', 'principal@example.test')
  edit(ui, 'loginPassword', 'Synthetic!Password298')
  edit(ui, 'acceptPolicies', true)
  await ui.settle(); await submit(ui); await ui.settle()
}

test('password stage transitions to OTP, enforces cooldown, and verifies the latest challenge', async () => {
  const { ui, timers, calls } = await setup()
  try {
    await login(ui)
    assert.ok(input(ui, 'loginOtp'))
    assert.equal(input(ui, 'loginPassword'), undefined)
    assert.match(ui.text(ui.root), /Enter the verification code/)
    assert.match(ui.text(ui.root), /SMS destination:.*071\*{5}70/)
    assert.doesNotMatch(ui.text(ui.root), /Demo school access/)
    assert.equal(ui.button('Resend in 60s').props.disabled, true)
    assert.equal(ui.router.currentRoute.value.path, '/login')
    timers.advance(61000); await ui.settle()
    await ui.button('Resend code').props.onClick(); await ui.settle()
    input(ui, 'loginOtp').props.onInput({ target: { value: '123456' } }); await ui.settle()
    await submit(ui); await ui.settle()
    assert.deepEqual(calls.map(call => call[0]), ['login', 'resend', 'verify'])
    assert.deepEqual(calls.at(-1), ['verify', 'replacement', '123456'])
    assert.equal(ui.router.currentRoute.value.path, '/finance')
  } finally { await ui.unmount() }
  assert.equal(timers.intervals.size, 0)
})

test('invalid OTP errors clear the code and expired codes cannot be submitted', async () => {
  const { ui, timers, calls } = await setup()
  try {
    await login(ui)
    ui.auth.verifyLoginOTP = async () => { throw { response: { data: { detail: 'That code is incorrect or has expired.' } } } }
    input(ui, 'loginOtp').props.onInput({ target: { value: '12a3456' } }); await ui.settle()
    assert.equal(input(ui, 'loginOtp').value, '123456')
    await submit(ui); await ui.settle()
    assert.match(ui.text(ui.root), /incorrect or has expired/)
    assert.equal(input(ui, 'loginOtp').value, '')
    timers.advance(301000); await ui.settle()
    input(ui, 'loginOtp').props.onInput({ target: { value: '123456' } }); await ui.settle()
    await submit(ui); await ui.settle()
    assert.equal(ui.button('Verify code').props.disabled, true)
    assert.match(ui.text(ui.root), /This code has expired/)
    assert.equal(calls.length, 1)
  } finally { await ui.unmount() }
})

test('delivery errors remain recoverable and Back discards credentials and the challenge', async () => {
  const { ui, timers } = await setup()
  try {
    ui.auth.login = async () => ({ requires_2fa: true, challenge_id: 'uncertain', expires_in: 300,
      resend_after: 60, delivery_failed: true, detail: "We couldn't confirm SMS delivery." })
    await login(ui)
    assert.match(ui.text(ui.root), /couldn't confirm SMS delivery/)
    await ui.button('Back to sign in').props.onClick(); await ui.settle()
    assert.equal(input(ui, 'loginOtp'), undefined)
    assert.equal(input(ui, 'loginPassword').value, '')
    assert.equal(timers.intervals.size, 0)
  } finally { await ui.unmount() }
})

test('other roles still navigate immediately after password authentication', async () => {
  const { ui } = await setup()
  try {
    ui.auth.login = async () => ({ id: 3, role: 'teacher' })
    await login(ui)
    assert.equal(ui.router.currentRoute.value.path, '/teachers')
    assert.equal(input(ui, 'loginOtp'), undefined)
  } finally { await ui.unmount() }
})

test('a rejected submission never displays an expired-code form and a successful resend restores it', async () => {
  const { ui, timers } = await setup()
  try {
    ui.auth.login = async () => ({ requires_2fa: true, challenge_id: 'failed', expires_in: 0,
      resend_after: 60, delivery_status: 'failed', delivery_failed: true, retry_allowed: true,
      detail: 'The SMS could not be sent. You can try again after the resend countdown.' })
    await login(ui)
    assert.equal(input(ui, 'loginOtp'), undefined)
    assert.equal(ui.button('Verify code'), undefined)
    assert.doesNotMatch(ui.text(ui.root), /code has expired/)
    timers.advance(61000); await ui.settle()
    await ui.button('Resend code').props.onClick(); await ui.settle()
    assert.ok(input(ui, 'loginOtp'))
    assert.doesNotMatch(ui.text(ui.root), /SMS could not be sent/)
  } finally { await ui.unmount() }
})

test('recipient and configuration rejections show the required action without offering futile resends', async () => {
  const { ui } = await setup()
  try {
    ui.auth.login = async () => ({ requires_2fa: true, challenge_id: 'rejected', expires_in: 0,
      resend_after: 60, delivery_status: 'failed', retry_allowed: false,
      detail: 'SMS could not be sent to your registered number. Please contact your school to check the number and SMS permissions.' })
    await login(ui)
    assert.match(ui.text(ui.root), /contact your school/)
    assert.equal(input(ui, 'loginOtp'), undefined)
    assert.equal(ui.button('Resend in 60s'), undefined)
    assert.doesNotMatch(ui.text(ui.root), /code has expired/)
    assert.ok(ui.button('Back to sign in'))
  } finally { await ui.unmount() }
})

test('late password responses after unmount cannot recreate OTP state or timers', async () => {
  const { ui, timers } = await setup()
  let release
  ui.auth.login = () => new Promise(resolve => { release = resolve })
  edit(ui, 'loginUsername', 'principal'); edit(ui, 'loginPassword', 'Synthetic!Password298')
  edit(ui, 'acceptPolicies', true); await ui.settle()
  const pending = submit(ui)
  await ui.unmount()
  release({ requires_2fa: true, challenge_id: 'late', expires_in: 300, resend_after: 60 })
  await pending; await ui.settle()
  assert.equal(timers.intervals.size, 0)
})

test('demo codes appear above the empty input and resend replaces the displayed code', async () => {
  const { ui, timers, calls } = await setup({ demo: true })
  try {
    await login(ui)
    const text = ui.text(ui.root)
    assert.match(text, /Demo school access/)
    assert.match(text, /You are accessing a demonstration school\. Use the verification code below instead of receiving an SMS\./)
    assert.doesNotMatch(text, /SMS destination:|from your SMS/)
    assert.equal(input(ui, 'loginOtp').value, '')
    const code = ui.all(node => node.props['data-demo-code'] !== undefined)[0]
    assert.equal(ui.text(code), '012345')
    assert.match(code.props.class, /text-blue-600/)
    assert.match(code.parent.props.class, /bg-blue-50/)
    assert.ok(text.indexOf('012345') < text.indexOf('Verification code'))
    assert.equal(ui.button('Verify code').props.disabled, true)
    timers.advance(61000); await ui.settle()
    await ui.button('Resend code').props.onClick(); await ui.settle()
    assert.match(ui.text(ui.root), /654321/)
    assert.doesNotMatch(ui.text(ui.root), /012345/)
    input(ui, 'loginOtp').props.onInput({ target: { value: '654321' } }); await ui.settle()
    await submit(ui); await ui.settle()
    assert.deepEqual(calls.at(-1), ['verify', 'replacement', '654321'])
    assert.equal(ui.router.currentRoute.value.path, '/finance')
    assert.doesNotMatch(ui.text(ui.root), /654321/)
  } finally { await ui.unmount() }
})

test('demo expiry and cancellation discard the displayed code', async () => {
  const { ui, timers } = await setup({ demo: true })
  try {
    await login(ui)
    timers.advance(301000); await ui.settle()
    assert.doesNotMatch(ui.text(ui.root), /012345/)
    assert.equal(ui.button('Verify code').props.disabled, true)
    await ui.button('Resend code').props.onClick(); await ui.settle()
    assert.match(ui.text(ui.root), /654321/)
    await ui.button('Back to sign in').props.onClick(); await ui.settle()
    assert.doesNotMatch(ui.text(ui.root), /Demo school access|654321/)
    assert.equal(timers.intervals.size, 0)
  } finally { await ui.unmount() }
})
