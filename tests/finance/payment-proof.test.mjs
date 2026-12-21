// Payment-proof API contracts, validation and real review component behavior.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { h } from 'vue'
import { componentHarness } from '../chat/component-harness.mjs'

async function apiFixture() {
  const calls = []
  let handler = () => ({ data: { id: 7 } })
  const api = Object.fromEntries(['get','post'].map(method => [method, async (...args) => {
    calls.push({ method, args }); return handler(method, ...args)
  }]))
  const context = vm.createContext({ FormData, Blob })
  const source = new vm.SourceTextModule(await readFile(new URL('../../src/api/payproof.js', import.meta.url), 'utf8'), { context })
  await source.link(() => new vm.SyntheticModule(['default'], function () { this.setExport('default', api) }, { context }))
  await source.evaluate()
  return { api: source.namespace, calls, respond(fn) { handler = fn } }
}

test('parent submission sends only accepted fields and lets the browser set multipart boundary', async () => {
  const t = await apiFixture()
  await t.api.submitPaymentProof({ student: 3, amount: '100.25', payment_method: 'bank', payment_date: '2026-01-02',
    transaction_reference: 'BANK-7', notes: 'Evidence', school: 99, submitted_by: 99, status: 'VERIFIED' })
  assert.equal(t.calls[0].args[0], 'payment-proofs/')
  assert.deepEqual([...t.calls[0].args[1].keys()], ['student','amount','payment_method','payment_date','transaction_reference','notes'])
  assert.equal(t.calls[0].args.length, 2)
})

test('verification, existing-payment linking and rejection use distinct server review contracts', async () => {
  const t = await apiFixture()
  await t.api.verifyPaymentProof(7, { amount: '101.00' })
  await t.api.linkPaymentProof(7, 33, { transaction_reference: 'CONFIRMED' })
  await t.api.rejectPaymentProof(7, 'Unclear receipt')
  assert.equal(t.calls[0].args[0], 'payment-proofs/7/verify/')
  assert.equal(t.calls[1].args[1].payment, 33)
  assert.equal(t.calls[2].args[0], 'payment-proofs/7/reject/')
  assert.equal(t.calls[2].args[1].rejection_reason, 'Unclear receipt')
})

test('attachment authorization errors returned as JSON blobs remain actionable', async () => {
  const t = await apiFixture()
  const error = { response: { status: 404, data: new Blob([JSON.stringify({ detail: 'Not found' })], { type: 'application/json' }) } }
  t.respond(() => { throw error })
  await assert.rejects(t.api.getPaymentProofAttachment(7), e => e.response.status === 404 && e.response.data.detail === 'Not found')
  assert.equal(t.calls[0].args[1].responseType, 'blob')
})

async function utils() {
  const ui = await componentHarness()
  const mod = await ui.load(new URL('../../src/utils/paymentProof.js', import.meta.url)); await mod.evaluate()
  return { ui, value: mod.namespace }
}

test('evidence requires a nonempty supported file within the upload size limit', async () => {
  const { ui, value } = await utils()
  try {
    assert.ok(value.validateProofFile(null))
    assert.ok(value.validateProofFile({ name: 'receipt.exe', size: 4, type: 'application/pdf' }))
    assert.ok(value.validateProofFile({ name: 'receipt.pdf', size: value.MAX_PROOF_SIZE + 1, type: 'application/pdf' }))
    assert.equal(value.validateProofFile({ name: 'receipt.pdf', size: 50, type: 'application/pdf' }), '')
  } finally { await ui.unmount() }
})

test('only posted payments recorded for the submitted child can be linked', async () => {
  const { ui, value } = await utils()
  try {
    const payments = [{ id: 1, recorded_for: 3, status: 'posted', amount: '10.00', method: 'bank', date: '2026-01-02', reference: 'OK' },
      { id: 2, recorded_for: 4, status: 'posted' }, { id: 3, recorded_for: 3, status: 'reversed' }]
    assert.deepEqual([...value.linkableStudentPayments({ payments }, 3)].map(p => p.id), [1])
  } finally { await ui.unmount() }
})

async function review({ role = 'finance', conflict = false } = {}) {
  const proof = { id: 7, student: 3, student_name: 'Proof Student', admission_number: 'A3', status: 'PENDING',
    amount: '100.00', payment_method: 'bank', payment_date: '2026-01-02', transaction_reference: 'BANK-7' }
  const writes = []
  const ui = await componentHarness({ role, moduleMocks: {
    'vue-toastification': { useToast: () => ({ success() {}, info() {}, error() {} }) },
    '../../api/payproof': {
      getPaymentProof: async () => ({ ...proof }),
      verifyPaymentProof: async (id, corrections) => {
        writes.push({ id, corrections })
        if (conflict) throw { response: { status: 409, data: { detail: 'Already reviewed' } } }
        proof.status = 'VERIFIED'; return { ...proof }
      }, linkPaymentProof: async () => { throw new Error('Unexpected link') }, rejectPaymentProof: async () => { throw new Error('Unexpected rejection') },
    },
    './ProofDialog.vue': { default: { setup: (_, { slots }) => () => h('section', slots.default?.()) } },
    './ProofAttachment.vue': { default: { render: () => null } },
  } })
  const mod = await ui.load(new URL('../../src/components/payproof/ProofReview.vue', import.meta.url)); await mod.evaluate()
  ui.mount({ render: () => h(mod.namespace.default, { id: 7, finance: true }) })
  await ui.settle(); await ui.settle()
  return { ui, writes }
}

test('reviewer must confirm before recording a payment and repeated submission does not double-send', async () => {
  const { ui, writes } = await review()
  try {
    const form = () => ui.all(n => n.type === 'form')
    assert.equal(writes.length, 0)
    await form()[0].props.onSubmit({ preventDefault() {} }); await ui.settle()
    assert.equal(form().length, 2)
    assert.equal(writes.length, 0)
    await form()[1].props.onSubmit({ preventDefault() {} }); await ui.settle()
    assert.equal(writes.length, 1)
    assert.equal(writes[0].id, 7)
    assert.equal(ui.button('Verify payment'), undefined)
  } finally { await ui.unmount() }
})

test('a concurrent review disables further actions and reloads current submission details', async () => {
  const { ui, writes } = await review({ conflict: true })
  try {
    await ui.all(n => n.type === 'form')[0].props.onSubmit({ preventDefault() {} }); await ui.settle()
    await ui.all(n => n.type === 'form')[1].props.onSubmit({ preventDefault() {} }); await ui.settle()
    assert.equal(writes.length, 1)
    assert.match(ui.text(ui.root), /already been reviewed by another user/)
    assert.equal(ui.button('Verify payment'), undefined)
  } finally { await ui.unmount() }
})

test('a Parent cannot expose reviewer controls by requesting the finance component mode', async () => {
  const { ui, writes } = await review({ role: 'parent' })
  try {
    assert.equal(ui.button('Verify payment'), undefined)
    assert.equal(ui.all(n => n.type === 'form').length, 0)
    assert.equal(writes.length, 0)
  } finally { await ui.unmount() }
})
