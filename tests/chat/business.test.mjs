// Real Vue components with synthetic HTTP; financial and delivery logic is covered by Django tests.
import test from 'node:test'
import assert from 'node:assert/strict'
import { componentHarness } from './component-harness.mjs'
import { settingsFixture, controlledTimers } from './settings-fixture.mjs'

const input = (ui, id) => ui.all(node => node.props.id === id)[0]
const submit = ui => ui.all(node => node.type === 'button' && node.props.type === 'submit')[0]
const writes = ui => ui.fixture.calls.filter(call => call.method !== 'get')
async function update(ui, id, value) { input(ui, id).props['onUpdate:modelValue'](value); await ui.settle() }
async function change(ui, id, value) { input(ui, id).props.onChange({ target: { value } }); await ui.settle() }
async function check(ui, id) { input(ui, id).props.onChange({ target: { checked: true } }); await ui.settle() }
async function setup(path = 'compose') {
  const timers = controlledTimers()
  const ui = await componentHarness({ routed: true, role: 'principal', initialPath: `/principal/communication/${path}`, timers })
  const api = settingsFixture(ui)
  ui.mount(); await ui.settle()
  return { ui, api, timers }
}
async function feeMode(ui, timers) {
  await update(ui, 'compose-message-type', 'fee_balance_reminder')
  timers.flush(); await ui.settle()
}
async function send(ui) {
  await ui.all(node => node.type === 'form')[0].props.onSubmit({ preventDefault() {} })
  await ui.settle()
}

test('Academic SMS switches default off and save without changing payment policies or templates', async () => {
  const { ui, api } = await setup('settings')
  try {
    assert.equal(input(ui, 'results_sms_enabled').props['aria-label'], 'Results published SMS')
    assert.equal(input(ui, 'results_sms_enabled').checked, false)
    assert.equal(input(ui, 'absence_sms_enabled').checked, false)
    await update(ui, 'results_sms_enabled', true)
    await update(ui, 'absence_sms_enabled', true)
    await ui.button('Save alerts').props.onClick(); await ui.settle()
    assert.deepEqual(api.businessPolicies.get(10), { results_sms_enabled: true, absence_sms_enabled: true })
    assert.equal(api.policies.size, 0); assert.equal(api.overrides.size, 0)
    assert.equal(writes(ui).length, 1)
    assert.match(ui.text(ui.root), /settings saved/)
    assert.match(ui.text(ui.root), /Switching it on applies to new events/)
  } finally { await ui.unmount() }
})

test('Personalized Compose shows actual samples and credits, requires confirmation, and sends only filters and quote', async () => {
  const { ui, timers } = await setup()
  try {
    await feeMode(ui, timers)
    await change(ui, 'sms-parent-selection', 'academic')
    await check(ui, 'sms-stream-8')
    await change(ui, 'sms-fee-term', '10')
    timers.flush(); await ui.settle()
    assert.match(ui.text(ui.root), /Brian Kamau owes KES 3,500.00/)
    assert.match(ui.text(ui.root), /Mary Kamau owes KES 7,200.00/)
    assert.match(ui.text(ui.root), /Credits required: 3/)
    assert.doesNotMatch(ui.text(ui.root), /Choose channels|App audience/)
    assert.equal(submit(ui).props.disabled, true)
    await send(ui)
    assert.equal(ui.fixture.calls.some(call => call.path === 'compose/'), false)
    await update(ui, 'fee-reminder-confirm', true)
    assert.equal(submit(ui).props.disabled, false)
    await send(ui)
    const call = ui.fixture.calls.find(call => call.path === 'compose/')
    assert.deepEqual(Object.keys(call.body).sort(), ['fee_reminder', 'request_id'])
    assert.deepEqual(call.body.fee_reminder, { filters: { selection: 'academic', class_level_ids: [], stream_ids: [8], fee_condition: 'outstanding', term: 10 }, consent_confirmed: true, quote_hash: 'a'.repeat(64) })
    assert.match(call.body.request_id, /^[a-f0-9-]{36}$/)
    assert.ok(ui.button('View SMS outcomes'))
    assert.match(ui.text(ui.root), /Accepted. SMS campaign 12 has 2 recipients/)
    assert.equal(ui.fixture.calls.some(call => /announcements/.test(call.path) && call.method === 'post'), false)
  } finally { await ui.unmount() }
})

test('Lost fee-send response preserves UUID and snapshots across navigation, irrespective of later previews', async () => {
  const { ui, timers } = await setup()
  try {
    await feeMode(ui, timers)
    await change(ui, 'sms-parent-selection', 'academic')
    await check(ui, 'sms-grade-4')
    await check(ui, 'sms-stream-9')
    timers.flush(); await ui.settle()
    await update(ui, 'fee-reminder-confirm', true)
    ui.fixture.hold = call => call.path === 'compose/' ? Promise.reject(new Error('Lost after commit')) : null
    await send(ui)
    const original = ui.fixture.calls.find(call => call.path === 'compose/').body
    assert.equal(input(ui, 'compose-message-type').props.disabled, true)
    await ui.router.push({ name: 'PrincipalEvents' }); await ui.settle()
    await ui.router.push({ name: 'EventCreate' }); await ui.settle()
    assert.deepEqual(original.fee_reminder.filters.stream_ids, [9])
    // The custom renderer has no native select.value; verify the restored filter
    // through the replayed HTTP payload below.
    ui.fixture.hold = null
    await send(ui)
    const calls = ui.fixture.calls.filter(call => call.path === 'compose/')
    assert.equal(calls.length, 2)
    assert.deepEqual(calls[1].body, original)
    assert.match(ui.text(ui.root), /Accepted/)
  } finally { await ui.unmount() }
})

test('Changed financial quote refreshes preview and requires confirmation with a new UUID', async () => {
  const { ui, timers } = await setup()
  try {
    await feeMode(ui, timers); await update(ui, 'fee-reminder-confirm', true)
    ui.fixture.hold = call => call.path === 'compose/' ? Promise.reject({ response: { status: 409, data: { code: 'fee_preview_changed' } } }) : null
    await send(ui)
    const original = ui.fixture.calls.find(call => call.path === 'compose/').body.request_id
    assert.match(ui.text(ui.root), /financial preview changed/)
    assert.equal(input(ui, 'compose-message-type').props.disabled, false)
    assert.equal(submit(ui).props.disabled, true)
    ui.fixture.hold = null
    await update(ui, 'fee-reminder-confirm', true); await send(ui)
    assert.notEqual(ui.fixture.calls.filter(call => call.path === 'compose/')[1].body.request_id, original)
  } finally { await ui.unmount() }
})

async function attendanceSetup() {
  const ui = await componentHarness({ routed: true, role: 'teacher' })
  const page = await ui.load(new URL('../../src/portals/teachers/components/attendance/EditAttendance.vue', import.meta.url))
  await page.evaluate()
  ui.router.addRoute({ path: '/teachers/attendance/:sessionId', name: 'EditAttendance', component: page.namespace.default })
  ui.router.addRoute({ path: '/teachers/attendance', name: 'TeachersAttendancePage', component: { template: '<p>Attendance</p>' } })
  let session = { id: 5, teacher: 1, date: '2026-12-09', class_instance_display: 'Grade 4 A', confirmed_at: null,
    records: [{ id: 1, student: 21, first_name: 'Brian', last_name: 'Kamau', admission_number: 'A-1', status: 'ABSENT' }] }
  settingsFixture(ui)
  const respond = ui.fixture.respond
  ui.fixture.respond = call => {
    if (call.path === 'attendance/5/') {
      if (call.method === 'patch') session = { ...session, confirmed_at: null,
        records: session.records.map(row => ({ ...row, status: call.body.records_input.find(item => item.student === row.student).status })) }
      return { data: structuredClone(session) }
    }
    if (call.path === 'attendance/5/confirm/') { session.confirmed_at = '2026-12-09T10:00:00Z'; return { data: structuredClone(session) } }
    return respond(call)
  }
  await ui.router.push({ name: 'EditAttendance', params: { sessionId: 5 } }); ui.mount(); await ui.settle()
  return ui
}

test('Attendance saves remain provisional until explicit confirmation; edits require saving before re-confirming', async () => {
  const ui = await attendanceSetup()
  try {
    assert.match(ui.text(ui.root), /Brian Kamau/)
    assert.equal(writes(ui).length, 0)
    const select = () => ui.all(node => node.type === 'select')[0]
    select().props['onUpdate:modelValue']('PRESENT'); await ui.settle()
    assert.equal(ui.button('Confirm completed attendance').props.disabled, true)
    await ui.button('Save attendance').props.onClick(); await ui.settle()
    assert.equal(writes(ui).length, 1)
    assert.equal(writes(ui)[0].method, 'patch')
    assert.match(ui.text(ui.root), /Attendance saved/)
    assert.equal(ui.button('Confirm completed attendance').props.disabled, false)
    await ui.button('Confirm completed attendance').props.onClick(); await ui.settle()
    assert.equal(writes(ui)[1].path, 'attendance/5/confirm/')
    assert.equal(ui.button('Confirm completed attendance').props.disabled, true)
    select().props['onUpdate:modelValue']('ABSENT'); await ui.settle()
    await ui.button('Save attendance').props.onClick(); await ui.settle()
    assert.equal(ui.button('Confirm completed attendance').props.disabled, false)
    assert.match(ui.text(ui.root), /already submitted cannot be recalled/)
  } finally { await ui.unmount() }
})

test('Attendance confirmation failures retain saved status; account changes hide the prior school roster', async () => {
  const ui = await attendanceSetup()
  try {
    ui.fixture.hold = call => call.path.endsWith('/confirm/') ? Promise.reject({ response: { status: 400, data: { detail: 'Complete the roster first.' } } }) : null
    await ui.button('Confirm completed attendance').props.onClick(); await ui.settle()
    assert.match(ui.text(ui.root), /Complete the roster first/)
    assert.equal(ui.button('Confirm completed attendance').props.disabled, false)
    ui.auth.user = { id: 8, school_id: 11, role: 'teacher' }; await ui.settle()
    assert.doesNotMatch(ui.text(ui.root), /Brian Kamau/)
    assert.match(ui.text(ui.root), /unavailable for the current account/)
  } finally { await ui.unmount() }
})
