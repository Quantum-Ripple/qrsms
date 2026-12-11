// node --experimental-vm-modules tests/finance/mpesa-minimum.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { h } from 'vue'
import { componentHarness } from '../chat/component-harness.mjs'
import { controlledTimers } from '../chat/settings-fixture.mjs'

const payments = ui => ui.fixture.calls.filter(call => call.method === 'post' && call.path.startsWith('mpesa/stk/'))
const amountInput = ui => ui.all(node => node.type === 'input' && node.props.type === 'number')[0]
const promptButton = ui => ui.all(node => node.type === 'button' && ui.text(node).includes('Send Prompt'))[0]
const setAmount = async (ui, value) => {
  amountInput(ui).props['onUpdate:modelValue'](value)
  await ui.settle()
}

for (const transport of [false, true]) {
  test(`Parent ${transport ? 'transport' : 'school fees'} payments block amounts below KES 10 and allow KES 10`, async () => {
    const ui = await componentHarness({ timers: controlledTimers() })
    try {
      ui.fixture.respond = call => {
        if (call.path === 'parent/student/') return { data: [{ id: 21, full_name: 'Test Student' }] }
        if (call.path === 'terms/') return { data: [{ id: 1, name: 'Term 1', is_current: true }] }
        if (call.path === 'student/21/') return { data: {
          invoices: [{ id: 5, balance: 100 }], transport_invoices: [{ id: 6, balance: 100 }],
        } }
        if (call.path === 'mpesa/stk/') return { data: { transaction_id: 9 } }
      }
      const page = await ui.load(new URL('../../src/portals/parents/components/Finance/OnlinePayment.vue', import.meta.url))
      await page.evaluate()
      ui.mount(page.namespace.default)
      await ui.settle(); await ui.settle()
      const selects = ui.all(node => node.type === 'select')
      selects[2].props['onUpdate:modelValue'](transport ? 'transport' : 'school_fees')
      await ui.settle()
      ui.all(node => node.type === 'select')[3].props['onUpdate:modelValue'](transport ? 6 : 5)
      ui.all(node => node.type === 'input' && node.props.type === 'tel')[0].props['onUpdate:modelValue']('254700000000')
      await ui.settle()
      assert.equal(amountInput(ui).props.min, 10)
      for (const value of ['', -1, 0, 1, 9, 9.99, 'invalid', Infinity]) {
        await setAmount(ui, value)
        const button = ui.button('Pay with M-Pesa')
        assert.equal(Boolean(button.props.disabled), true, `Amount ${value} must disable payment`)
        await button.props.onClick(); await ui.settle()
        assert.equal(payments(ui).length, 0)
        assert.match(ui.text(ui.root), /minimum M-Pesa payment is KES 10/)
      }
      await setAmount(ui, 101)
      assert.equal(Boolean(ui.button('Pay with M-Pesa').props.disabled), true)
      await ui.button('Pay with M-Pesa').props.onClick(); await ui.settle()
      assert.equal(payments(ui).length, 0)
      await setAmount(ui, 10)
      assert.equal(Boolean(ui.button('Pay with M-Pesa').props.disabled), false)
      await ui.button('Pay with M-Pesa').props.onClick(); await ui.settle()
      assert.equal(payments(ui).length, 1)
      assert.equal(payments(ui)[0].body.amount, 10)
      assert.equal(payments(ui)[0].body[transport ? 'transport_invoice' : 'invoice'], transport ? 6 : 5)
    } finally { await ui.unmount() }
  })

  test(`Finance ${transport ? 'transport' : 'school fees'} prompts enforce KES 10 through clicks and Enter`, async () => {
    const ui = await componentHarness({ role: 'finance', timers: controlledTimers() })
    try {
      ui.fixture.respond = call => call.path === 'mpesa/stk/staff/' ? { data: { transaction_id: 9 } } : undefined
      const page = await ui.load(new URL('../../src/portals/finance/components/Invoices/PromptPayment.vue', import.meta.url))
      await page.evaluate()
      ui.mount({ render: () => h(page.namespace.default, {
        invoice: { id: 5, balance_due: 100, student_name: 'Test Student' }, transportInvoice: transport,
      }) })
      await ui.settle()
      ui.all(node => node.type === 'input' && node.props.type === 'tel')[0].props['onUpdate:modelValue']('700000000')
      assert.equal(amountInput(ui).props.min, 10)
      for (const value of [-1, 0, 1, 9, 9.99, 'invalid', Infinity]) {
        await setAmount(ui, value)
        assert.equal(promptButton(ui).props.disabled, true)
        await amountInput(ui).props.onKeyup({ key: 'Enter' }); await ui.settle()
        assert.equal(payments(ui).length, 0)
      }
      await setAmount(ui, 10)
      assert.equal(promptButton(ui).props.disabled, false)
      await promptButton(ui).props.onClick(); await ui.settle()
      assert.equal(payments(ui).length, 1)
      assert.equal(Number(payments(ui)[0].body.amount), 10)
      assert.equal(payments(ui)[0].body[transport ? 'transport_invoice' : 'invoice'], 5)
    } finally { await ui.unmount() }
  })
}
