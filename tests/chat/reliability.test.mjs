import test from 'node:test'
import assert from 'node:assert/strict'
import { componentHarness } from './component-harness.mjs'
import { settingsFixture, controlledTimers } from './settings-fixture.mjs'

async function setup(path) {
  const ui = await componentHarness({ routed: true, role: 'principal', initialPath: `/principal/communication/${path}`, timers: controlledTimers() })
  settingsFixture(ui)
  return ui
}

test('SMS history renders saved child messages, bounded attempt details and distinct skipped outcomes', async () => {
  const ui = await setup('sms/9')
  try {
    const fallback = ui.fixture.respond
    ui.fixture.respond = call => {
      if (call.path === 'campaigns/9/stats/') return { data: { total: 41, queued: 0, processing: 0, sent: 1, delivered: 0,
        failed: 0, skipped: 1, unknown: 0, delivery_rate: 0, skipped_before_acceptance: { invalid_numbers: 2 },
        campaign: { id: 9, body: 'Personalized fee balance reminders', target_audience: 'parents', status: 'completed',
          is_personalized: true, created_at: '2026-12-09T10:00:00Z', credits_reserved: 3, credits_released: 1, credits_used: 2 } } }
      if (call.path === 'campaigns/9/recipients/') return { data: { count: 41, next: '?page=2', previous: null, results: [
        { id: 1, phone: '254712345678', status: 'skipped', attempt_count: 0, attempts: [], failure_reason: 'Guardian relationship changed', body: 'Brian owes KES 500.00.' },
        { id: 2, phone: '254712345678', status: 'sent', attempt_count: 12,
          attempts: [{ number: 12, outcome: 'accepted', code: '0200', started_at: '2026-12-09T10:00:00Z', finished_at: '2026-12-09T10:00:01Z' }],
          body: 'Mary owes KES 700.00.' },
      ] } }
      return fallback(call)
    }
    ui.mount(); await ui.settle()
    assert.match(ui.text(ui.root), /Skipped before submission/)
    assert.match(ui.text(ui.root), /Guardian relationship changed/)
    assert.match(ui.text(ui.root), /#12 accepted/)
    assert.match(ui.text(ui.root), /Started.*Finished/)
    assert.match(ui.text(ui.root), /Showing the latest 1 attempts/)
    assert.match(ui.text(ui.root), /Brian owes KES 500.00/)
    assert.match(ui.text(ui.root), /Mary owes KES 700.00/)
    assert.match(ui.text(ui.root), /Excluded before acceptance: 2 invalid contacts/)
    assert.doesNotMatch(ui.text(ui.root), /undefined/)
    const filter = ui.all(node => node.type === 'select')[0]
    filter.props['onUpdate:modelValue']('skipped'); await ui.settle()
    assert.equal(ui.fixture.calls.filter(call => call.path === 'campaigns/9/recipients/').at(-1).params.status, 'skipped')
    await ui.button('Next').props.onClick(); await ui.settle()
    assert.equal(ui.fixture.calls.filter(call => call.path === 'campaigns/9/recipients/').at(-1).params.page, 2)
    assert.equal(ui.fixture.calls.every(call => call.method === 'get'), true)
  } finally { await ui.unmount() }
})

test('Only known unsubmitted announcement push offers explicit recovery, without creating another Compose send', async () => {
  const ui = await setup('announcements/17')
  try {
    let status = 'not_submitted'
    const fallback = ui.fixture.respond
    ui.fixture.respond = call => {
      if (call.path === 'announcements/17/') return { data: { id: 17, title: 'School notice', message: 'Saved content',
        target_audience: 'parents', created_at: '2026-12-09', fcm_status: status,
        fcm_result: { error: status === 'not_submitted' ? 'Firebase configuration unavailable.' : '' } } }
      if (call.path === 'announcements/17/retry-push/') { status = 'complete'; return { data: {} } }
      return fallback(call)
    }
    ui.mount(); await ui.settle()
    assert.match(ui.text(ui.root), /Mobile push: not submitted/)
    await ui.button('Retry mobile push').props.onClick(); await ui.settle()
    assert.match(ui.text(ui.root), /Mobile push: provider accepted/)
    assert.equal(ui.button('Retry mobile push'), undefined)
    assert.match(ui.text(ui.root), /does not confirm handset delivery/)
    const writes = ui.fixture.calls.filter(call => call.method !== 'get')
    assert.equal(writes.length, 1); assert.equal(writes[0].path, 'announcements/17/retry-push/')
  } finally { await ui.unmount() }
})

test('Uncertain mobile outcome is visible and offers no retry or replacement send', async () => {
  const ui = await setup('announcements/17')
  try {
    const fallback = ui.fixture.respond
    ui.fixture.respond = call => call.path === 'announcements/17/' ? { data: {
      id: 17, title: 'School notice', message: 'Saved content', target_audience: 'parents', created_at: '2026-12-09',
      fcm_status: 'uncertain', fcm_result: { error: 'Some mobile outcomes are uncertain.' },
    } } : fallback(call)
    ui.mount(); await ui.settle()
    assert.match(ui.text(ui.root), /uncertain; do not resend/)
    assert.equal(ui.button('Retry mobile push'), undefined)
    assert.equal(ui.fixture.calls.every(call => call.method === 'get'), true)
  } finally { await ui.unmount() }
})

test('Compose treats uncertain FCM as a saved action and recovers by the original UUID', async () => {
  const ui = await setup('compose')
  try {
    const retryModule = await ui.load(new URL('../../src/utils/composeRetry.js', import.meta.url)); await retryModule.evaluate()
    const payload = { request_id: '00000000-0000-4000-8000-000000000091', announcement: {
      title: 'Original', message: 'Saved content', target_audience: 'parents' } }
    retryModule.namespace.savePendingCompose(1, 10, { request_id: payload.request_id, payload })
    const fallback = ui.fixture.respond
    ui.fixture.respond = call => call.path === 'compose/' ? { data: { announcement_id: 17,
      fcm: { status: 'uncertain', error: 'Some mobile push outcomes are uncertain.' }, replayed: true } } : fallback(call)
    ui.mount(); await ui.settle()
    await ui.all(node => node.type === 'form')[0].props.onSubmit({ preventDefault() {} }); await ui.settle()
    assert.match(ui.text(ui.root), /announcement was saved/)
    assert.match(ui.text(ui.root), /do not create a replacement send/)
    assert.deepEqual(ui.fixture.calls.find(call => call.path === 'compose/').body, payload)
    assert.ok(ui.button('View announcement'))
  } finally { await ui.unmount() }
})


test('Completed SMS campaigns refresh delivery reports until all outcomes are terminal, using GET only', async () => {
  const intervals = new Map()
  let nextInterval = 0
  const timers = {
    ...controlledTimers(),
    setInterval(fn, delay) { intervals.set(++nextInterval, { fn, delay }); return nextInterval },
    clearInterval(id) { intervals.delete(id) },
  }
  const ui = await componentHarness({ routed: true, role: 'principal', initialPath: '/principal/communication/sms/9', timers })
  settingsFixture(ui)
  let delivered = 5
  try {
    const fallback = ui.fixture.respond
    ui.fixture.respond = call => {
      if (call.path === 'campaigns/9/stats/') return { data: {
        total: 9, queued: 0, processing: 0, sent: 9 - delivered, delivered, failed: 0,
        skipped: 0, unknown: 0, billing_pending: 0, delivery_rate: delivered * 100 / 9,
        campaign: { id: 9, body: 'Synthetic message', status: 'completed', target_audience: 'parents',
          created_at: '2026-12-18T16:47:25Z', credits_reserved: 9, credits_released: 0, credits_used: 9 },
      } }
      if (call.path === 'campaigns/9/recipients/') return { data: { count: 0, results: [] } }
      return fallback(call)
    }
    ui.mount(); await ui.settle()
    const poll = [...intervals.values()].find(timer => timer.delay === 5000)
    assert.ok(poll, 'Campaign delivery polling must be registered')
    const requestsBefore = ui.fixture.calls.filter(call => call.path === 'campaigns/9/stats/').length
    delivered = 9
    poll.fn(); await ui.settle()
    assert.equal(ui.fixture.calls.filter(call => call.path === 'campaigns/9/stats/').length, requestsBefore + 1)
    assert.match(ui.text(ui.root), /Delivered: 9 of 9/)
    poll.fn(); await ui.settle()
    assert.equal(ui.fixture.calls.filter(call => call.path === 'campaigns/9/stats/').length, requestsBefore + 1)
    assert.equal(ui.fixture.calls.every(call => call.method === 'get'), true)
  } finally {
    await ui.unmount()
    assert.equal(intervals.size, 0)
  }
})
