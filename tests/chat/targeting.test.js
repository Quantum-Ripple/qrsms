import test from 'node:test'
import assert from 'node:assert/strict'
import { componentHarness } from './component-harness.mjs'
import { settingsFixture, controlledTimers } from './settings-fixture.mjs'

const input = (ui, id) => ui.all(node => node.props.id === id)[0]
const submit = ui => ui.all(node => node.type === 'button' && node.props.type === 'submit')[0]
const result = (ui, label) => ui.all(node => node.type === 'button' && ui.text(node).startsWith(label))[0]
async function change(ui, id, value) { input(ui, id).props.onChange({ target: { value } }); await ui.settle() }
async function check(ui, id, checked = true) { input(ui, id).props.onChange({ target: { checked } }); await ui.settle() }
async function type(ui, id, value) { input(ui, id).props['onUpdate:modelValue'](value); await ui.settle() }
async function setup(respond) {
  const timers = controlledTimers()
  const ui = await componentHarness({ routed: true, role: 'principal', initialPath: '/principal/communication/compose?mode=sms', timers })
  settingsFixture(ui)
  const original = ui.fixture.respond
  if (respond) ui.fixture.respond = call => respond(call, original)
  ui.mount(); await ui.settle()
  const text = ui.all(node => node.type === 'textarea')[0]
  text.props['onUpdate:modelValue']('School notice'); await ui.settle()
  timers.flush(); await ui.settle()
  return { ui, timers }
}
const lastPreview = ui => ui.fixture.calls.filter(call => call.path === 'preview/').at(-1).body
const send = async ui => { await ui.all(node => node.type === 'form')[0].props.onSubmit({ preventDefault() {} }); await ui.settle() }

test('whole grades and other streams form one audience; an empty explicit selection cannot send', async () => {
  const { ui, timers } = await setup()
  try {
    await change(ui, 'sms-parent-selection', 'academic')
    assert.equal(submit(ui).props.disabled, true)
    await check(ui, 'sms-grade-4')
    assert.equal(input(ui, 'sms-stream-8').props.disabled, true)
    await check(ui, 'sms-stream-9')
    timers.flush(); await ui.settle()
    assert.deepEqual(lastPreview(ui).filters, { selection: 'academic', class_level_ids: [4], stream_ids: [9], fee_condition: 'none' })
    assert.match(ui.text(ui.root), /Grade 4 A/); assert.match(ui.text(ui.root), /Grade 5 Blue/)
    assert.equal(ui.fixture.calls.some(call => call.path === 'streams/'), false)
    await send(ui)
    assert.equal(ui.fixture.calls.find(call => call.path === 'compose/').body.sms.quote_hash, 'b'.repeat(64))
  } finally { await ui.unmount() }
})

test('lookup options load every page and preserve nested streams and terms', async () => {
  const { ui } = await setup((call, original) => {
    if (call.path === 'class-levels/') return { data: call.params.page === 1 ? { next: '?page=2', results: [{ id: 4, name: 'Grade 4', streams: [] }] } : { next: null, results: [{ id: 25, name: 'Later grade', streams: [{ id: 250, name: 'Later stream' }] }] } }
    if (call.path === 'terms/') return { data: call.params.page === 1 ? { next: '?page=2', results: [{ id: 10, name: 'Term 1' }] } : { next: null, results: [{ id: 30, name: 'Later term' }] } }
    return original(call)
  })
  try {
    await change(ui, 'sms-parent-selection', 'academic')
    assert.ok(input(ui, 'sms-grade-25')); assert.ok(input(ui, 'sms-stream-250'))
    await change(ui, 'sms-fee-condition', 'outstanding')
    assert.match(ui.text(ui.root), /Later term/)
    assert.deepEqual(ui.fixture.calls.filter(call => call.path === 'terms/').map(call => call.params.page), [1, 2])
  } finally { await ui.unmount() }
})

test('student and parent searches support pagination, removable selections, and backend-resolved numbers', async () => {
  const { ui, timers } = await setup((call, original) => {
    if (call.path === 'students/') return { data: { count: 21, next: call.params.page === 1 ? '?page=2' : null,
      results: [{ id: call.params.page === 1 ? 21 : 22, full_name: call.params.page === 1 ? 'Brian Kamau' : 'Mary Kamau', admission_number: `A-${call.params.page}`, is_active: true }] } }
    if (call.path === 'parents/') return { data: { count: 1, results: [{ id: 35, full_name: 'Susan Kamau', phone: '0712345678', is_active: true }] } }
    return original(call)
  })
  try {
    await change(ui, 'sms-parent-selection', 'students'); await type(ui, 'sms-record-search', 'Kamau'); timers.flush(); await ui.settle()
    await result(ui, 'Brian Kamau · A-1').props.onClick(); await ui.settle()
    await ui.button('Next results').props.onClick(); await ui.settle()
    await result(ui, 'Mary Kamau · A-2').props.onClick(); await ui.settle()
    timers.flush(); await ui.settle()
    assert.deepEqual(lastPreview(ui).filters.student_ids, [21, 22])
    assert.equal(ui.fixture.calls.filter(call => call.path === 'students/').at(-1).params.page, 2)
    await ui.all(node => node.props['aria-label'] === 'Remove Brian Kamau · A-1')[0].props.onClick(); await ui.settle()
    timers.flush(); await ui.settle(); assert.deepEqual(lastPreview(ui).filters.student_ids, [22])
    await change(ui, 'sms-parent-selection', 'parents'); await type(ui, 'sms-record-search', 'Susan'); timers.flush(); await ui.settle()
    await result(ui, 'Susan Kamau · 0712345678').props.onClick(); await ui.settle(); timers.flush(); await ui.settle()
    assert.deepEqual(lastPreview(ui).filters.parent_ids, [35]); assert.equal('phone_numbers' in lastPreview(ui), false)
  } finally { await ui.unmount() }
})

test('financial controls send decimal threshold and term; changing conditions clears irrelevant values', async () => {
  const { ui, timers } = await setup()
  try {
    await change(ui, 'sms-fee-condition', 'above')
    assert.equal(submit(ui).props.disabled, true)
    input(ui, 'sms-balance-above').props.onInput({ target: { value: '5000.00' } }); await ui.settle()
    await change(ui, 'sms-fee-term', '10'); timers.flush(); await ui.settle()
    assert.equal(lastPreview(ui).filters.balance_above, '5000.00'); assert.equal(lastPreview(ui).filters.term, 10)
    await change(ui, 'sms-fee-condition', 'none'); timers.flush(); await ui.settle()
    assert.equal('balance_above' in lastPreview(ui).filters, false); assert.equal('term' in lastPreview(ui).filters, false)
  } finally { await ui.unmount() }
})

test('preview pagination retains quote identity and a changed quote resets personalized confirmation', async () => {
  let hash = 'a'.repeat(64)
  const { ui, timers } = await setup((call, original) => {
    if (call.path === 'preview/') {
      const base = original(call)
      return { data: { ...base.data, quote_hash: hash, recipient_preview: { count: 21, page: call.body.preview_page || 1, pages: 2, results: [{ phone: '254712345678', names: ['Parent One'], students: ['Brian'], message: 'Personal reminder', parts: 1 }] } } }
    }
    return original(call)
  })
  try {
    await type(ui, 'compose-message-type', 'fee_balance_reminder'); timers.flush(); await ui.settle()
    await type(ui, 'fee-reminder-confirm', true)
    await ui.button('Next recipients').props.onClick(); await ui.settle()
    assert.equal(lastPreview(ui).preview_page, 2); assert.equal(submit(ui).props.disabled, false)
    hash = 'c'.repeat(64)
    await ui.button('Previous recipients').props.onClick(); await ui.settle()
    assert.equal(submit(ui).props.disabled, true)
  } finally { await ui.unmount() }
})

test('out-of-order previews and search responses cannot restore stale audiences or cross accounts', async () => {
  const { ui, timers } = await setup()
  try {
    let release
    ui.fixture.hold = call => call.path === 'preview/' ? new Promise(resolve => { release = resolve }) : null
    await change(ui, 'sms-fee-condition', 'outstanding'); timers.flush(); await ui.settle()
    const old = release
    ui.fixture.hold = null
    await change(ui, 'sms-fee-condition', 'none'); timers.flush(); await ui.settle()
    old({ data: { sufficient: false, audience_summary: 'Stale old audience' } }); await ui.settle()
    assert.doesNotMatch(ui.text(ui.root), /Stale old audience/)
    await change(ui, 'sms-parent-selection', 'students')
    ui.fixture.hold = call => call.path === 'students/' ? new Promise(resolve => { release = resolve }) : null
    await type(ui, 'sms-record-search', 'Brian'); timers.flush(); await ui.settle()
    ui.auth.user = { id: 2, school_id: 11, role: 'principal' }; await ui.settle()
    release({ data: { results: [{ id: 21, full_name: 'Old-school Brian' }] } }); await ui.settle()
    assert.doesNotMatch(ui.text(ui.root), /Old-school Brian/)
  } finally { await ui.unmount() }
})

test('targeted SMS with announcements is blocked and stale broadcast quotes require another review', async () => {
  const { ui, timers } = await setup()
  try {
    await change(ui, 'sms-parent-selection', 'academic'); await check(ui, 'sms-grade-4'); timers.flush(); await ui.settle()
    await ui.router.push('/principal/communication/compose?mode=both'); await ui.settle()
    assert.match(ui.text(ui.root), /Send SMS only/); assert.equal(submit(ui).props.disabled, true)
    await ui.router.push('/principal/communication/compose?mode=sms'); await ui.settle(); timers.flush(); await ui.settle()
    ui.fixture.hold = call => call.path === 'compose/' ? Promise.reject({ response: { status: 409, data: { code: 'sms_preview_changed' } } }) : null
    await send(ui)
    assert.match(ui.text(ui.root), /SMS audience or cost changed/)
    assert.equal(input(ui, 'sms-parent-selection').props.disabled, false)
  } finally { await ui.unmount() }
})
