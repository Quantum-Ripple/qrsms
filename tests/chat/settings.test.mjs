// node --experimental-vm-modules tests/chat/settings.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { componentHarness } from './component-harness.mjs'
import { settingsFixture, controlledTimers } from './settings-fixture.mjs'

const input = (ui, id) => ui.all(node => node.props.id === id)[0]
async function setup() {
  const timers = controlledTimers()
  const ui = await componentHarness({ routed: true, role: 'principal', initialPath: '/principal/communication/settings', timers })
  const api = settingsFixture(ui)
  ui.mount(); await ui.settle()
  return { ui, timers, api }
}
async function edit(ui, timers, text) {
  input(ui, 'communication-template-message').props['onUpdate:modelValue'](text)
  await ui.settle(); timers.flush(); await ui.settle()
}
async function select(ui, type) {
  input(ui, 'communication-template-type').props['onUpdate:modelValue'](type)
  await ui.settle()
}

test('Settings loads payment controls, real delivery data and templates without side effects', async () => {
  const { ui } = await setup()
  try {
    assert.match(ui.text(ui.root), /Automatic messages/)
    assert.match(ui.text(ui.root), /Delivery settings/)
    assert.match(ui.text(ui.root), /Message templates/)
    assert.match(ui.text(ui.root), /Mobile app only/)
    assert.match(ui.text(ui.root), /QRSMS/)
    assert.match(ui.text(ui.root), /42/)
    assert.equal(ui.all(node => node.type === 'input' && node.props.type === 'checkbox').length, 3)
    assert.equal(input(ui, 'payment-automatic-sms').props.disabled, true)
    assert.equal(ui.fixture.calls.every(call => call.method === 'get'), true)
    assert.equal(ui.all(node => String(node.props.class).includes('lg:grid-cols-3')).length, 1)
    assert.match(ui.text(ui.root), /Brian Kamau/)
    assert.match(ui.text(ui.root), /Synthetic sample values/)
    await ui.button('Top up').props.onClick(); await ui.settle()
    assert.match(ui.text(ui.root), /Top up SMS credits/)
    assert.equal(ui.fixture.calls.some(call => call.path === 'topups/' && call.method === 'post'), false)
  } finally { await ui.unmount() }
})

test('Existing payment policy and automatic SMS controls persist independently of templates', async () => {
  const { ui, api } = await setup()
  try {
    input(ui, 'payment-receipt-policy').props['onUpdate:modelValue']('all_linked_guardians'); await ui.settle()
    assert.equal(input(ui, 'payment-automatic-sms').props.disabled, false)
    input(ui, 'payment-automatic-sms').props['onUpdate:modelValue'](true); await ui.settle()
    await ui.button('Save settings').props.onClick(); await ui.settle()
    assert.deepEqual(api.policies.get(10), { recipient_policy: 'all_linked_guardians', automatic_sms_enabled: true })
    assert.equal(api.overrides.size, 0)
    assert.match(ui.text(ui.root), /Payment communication settings saved/)
  } finally { await ui.unmount() }
})

test('Template switches preserve drafts, load saved wording, save overrides and restore defaults', async () => {
  const { ui, timers, api } = await setup()
  try {
    const original = input(ui, 'communication-template-message').value
    const custom = original + ' Thank you.'
    await edit(ui, timers, custom)
    await select(ui, 'results_published')
    assert.match(ui.text(ui.root), /Connected/)
    await edit(ui, timers, '{{exam_name}} from {{school_name}}.')
    await select(ui, 'payment_received'); timers.flush(); await ui.settle()
    assert.equal(input(ui, 'communication-template-message').value, custom)
    assert.equal(ui.button('Save template').props.disabled, false)
    await ui.button('Save template').props.onClick(); await ui.settle()
    assert.equal(api.overrides.get('10:payment_received'), custom)
    assert.match(ui.text(ui.root), /Template saved for this school/)
    await ui.button('Restore default').props.onClick(); await ui.settle()
    assert.equal(api.overrides.has('10:payment_received'), false)
    assert.equal(input(ui, 'communication-template-message').value, original)
    assert.match(ui.text(ui.root), /Default wording restored/)
    assert.equal(ui.fixture.calls.some(call => call.method === 'patch'), false)
    assert.equal(ui.fixture.calls.some(call => call.path === 'communication-templates/payment_received/' && call.method === 'get'), true)
  } finally { await ui.unmount() }
})

test('Variable insertion replaces the current text selection and the server controls validation', async () => {
  const { ui, timers } = await setup()
  try {
    const textarea = input(ui, 'communication-template-message')
    const original = textarea.value
    textarea.selectionStart = 0; textarea.selectionEnd = 7
    await ui.all(node => node.type === 'button' && ui.text(node).trim() === 'amount*')[0].props.onClick()
    await ui.settle(); timers.flush(); await ui.settle()
    assert.equal(input(ui, 'communication-template-message').value, '{{amount}}' + original.slice(7))
    await edit(ui, timers, original + ' {{unknown}}')
    assert.match(ui.text(ui.root), /Unknown variables: unknown/)
    assert.equal(ui.button('Save template').props.disabled, true)
    assert.equal(ui.fixture.calls.some(call => call.method === 'put'), false)
  } finally { await ui.unmount() }
})

test('Late preview responses cannot replace a newer draft or another school’s state', async () => {
  const { ui, timers } = await setup()
  try {
    const original = input(ui, 'communication-template-message').value
    let release
    ui.fixture.hold = call => call.path.endsWith('/preview/') && call.body.body.endsWith(' Old private draft')
      ? new Promise(resolve => { release = resolve }) : null
    await edit(ui, timers, original + ' Old private draft')
    await edit(ui, timers, original + ' New draft')
    assert.match(ui.text(ui.root), /New draft/)
    release({ data: { message: 'Old preview', characters: 11, sms_parts: 1 } }); await ui.settle()
    assert.doesNotMatch(ui.text(ui.root), /Old preview/)
    await edit(ui, timers, original + ' Old private draft')
    ui.auth.user = { id: 7, school_id: 11, role: 'principal' }; await ui.settle()
    release({ data: { message: 'Old account secret', characters: 18, sms_parts: 1 } }); await ui.settle()
    assert.doesNotMatch(ui.text(ui.root), /Old private draft|Old account secret|New draft/)
    assert.equal(input(ui, 'communication-template-message').value, original)
  } finally { await ui.unmount() }
})

test('Manual Compose blocks unresolved placeholders without creating a saved send intent', async () => {
  const { ui } = await setup()
  try {
    await ui.router.push({ name: 'EventCreate' }); await ui.settle()
    const textareas = ui.all(node => node.type === 'textarea')
    textareas[0].props['onUpdate:modelValue']('Dear {{student_name}}'); await ui.settle()
    ui.all(node => node.type === 'form')[0].props.onSubmit({ preventDefault() {} }); await ui.settle()
    assert.match(ui.text(ui.root), /Manual messages do not personalize placeholders yet/)
    assert.equal(ui.fixture.calls.some(call => call.path === 'compose/'), false)
  } finally { await ui.unmount() }
})
