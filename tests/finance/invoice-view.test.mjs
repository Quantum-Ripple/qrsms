// node --experimental-vm-modules tests/finance/invoice-view.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { h, reactive } from 'vue'
import { RouterView } from 'vue-router'
import { componentHarness } from '../chat/component-harness.mjs'

async function invoicePage({ paid = false } = {}) {
  const ui = await componentHarness({
    role: 'finance', routed: true,
    moduleMocks: {
      'vue-toastification': { useToast: () => ({ success() {}, error() {} }) },
      '@/stores/academicContextStore': { useAcademicContextStore: () => reactive({ loaded: true, loading: false, selectedTermId: null }) },
    },
  })
  const invoice = {
    id: 42, student_name: 'Invoice Test Student', admission_number: 'TEST42',
    class_level: 'Grade 5', term: 'Term 1', academic_year: '2026',
    amount_due: 1000, amount_paid: paid ? 1000 : 250, balance_due: paid ? 0 : 750,
    is_fully_paid: paid,
    lines: [{ id: 1, description: 'Tuition fee', amount: 1000 }],
    payments: [{ id: 8, date: '2026-12-01', amount: 250, method: 'mpesa', transaction_code: 'TESTRECEIPT42', received_by_name: 'Finance' }],
  }
  ui.fixture.respond = call => {
    if (call.path === 'invoices/') return { data: { count: 1, results: [invoice] } }
    if (call.path === 'invoices/42/') return { data: invoice }
    if (call.path === 'terms/' || call.path === 'class-levels/') return { data: [] }
  }
  const list = await ui.load(new URL('../../src/portals/finance/views/Invoices.vue', import.meta.url))
  const detail = await ui.load(new URL('../../src/portals/finance/components/Invoices/InvoiceDetail.vue', import.meta.url))
  await list.evaluate(); await detail.evaluate()
  ui.router.addRoute({ path: '/finance/invoices', name: 'FinanceInvoices', component: list.namespace.default })
  ui.router.addRoute({ path: '/finance/invoice-detail/:id', name: 'InvoiceDetail', component: detail.namespace.default })
  await ui.router.push({ name: 'FinanceInvoices' })
  ui.mount({ render: () => h(RouterView) })
  await ui.settle(); await ui.settle()
  return ui
}

async function openInvoice(ui) {
  const link = ui.all(node => node.type === 'a' && ui.text(node).trim() === 'View')[0]
  assert.ok(link, 'The invoice row has a View link')
  assert.equal(link.props.href, '/finance/invoice-detail/42')
  await link.props.onClick({ button: 0, preventDefault() {} })
  await ui.settle(); await ui.settle()
  assert.equal(ui.router.currentRoute.value.name, 'InvoiceDetail')
  assert.equal(ui.router.currentRoute.value.params.id, '42')
}

test('Fee Invoices View opens the built invoice page without a payment overlay', async () => {
  const ui = await invoicePage()
  try {
    await openInvoice(ui)
    for (const text of ['Invoice Details', 'Invoice Test Student', 'Invoice Summary', 'Tuition fee', 'TESTRECEIPT42']) {
      assert.ok(ui.text(ui.root).includes(text), `Invoice detail displays ${text}`)
    }
    assert.equal(ui.all(node => node.type === 'form').length, 0, 'Viewing an unpaid invoice must not open Record Payment')
    assert.equal(ui.fixture.calls.filter(call => call.path === 'invoices/42/').length, 1)
  } finally { await ui.unmount() }
})

test('Record Payment opens only when requested and Cancel returns to the invoice', async () => {
  const ui = await invoicePage()
  try {
    await openInvoice(ui)
    await ui.button('Record Payment').props.onClick(); await ui.settle()
    assert.equal(ui.all(node => node.type === 'form').length, 1)
    await ui.button('Cancel').props.onClick(); await ui.settle()
    assert.equal(ui.all(node => node.type === 'form').length, 0, 'Cancel must close the payment overlay')
    assert.equal(ui.router.currentRoute.value.name, 'InvoiceDetail')
    assert.ok(ui.text(ui.root).includes('Invoice Summary'))
    assert.equal(ui.fixture.calls.filter(call => call.method === 'post').length, 0)
  } finally { await ui.unmount() }
})

test('Viewing a paid invoice displays its details without offering another payment', async () => {
  const ui = await invoicePage({ paid: true })
  try {
    await openInvoice(ui)
    assert.ok(ui.text(ui.root).includes('Invoice Test Student'))
    assert.equal(ui.all(node => node.type === 'form').length, 0)
    assert.equal(ui.button('Record Payment'), undefined)
  } finally { await ui.unmount() }
})
