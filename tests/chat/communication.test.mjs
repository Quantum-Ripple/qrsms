// node --experimental-vm-modules tests/chat/communication.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { h, defineComponent } from 'vue'
import { componentHarness } from './component-harness.mjs'
import { communicationTabs, communicationNames } from '../../src/communication/navigation.js'

function syntheticApi(ui) {
  let unread = 26
  ui.fixture.respond = call => {
    if (call.path.startsWith('chat/') || call.path.startsWith('messages/')) return undefined
    if (call.path === 'notifications/') return { data: { count: call.params.is_read === false ? unread : 31,
      results: [{ id: 3, title: 'Saved personal update', message: 'Synthetic notification', created_at: '2026-12-01', is_read: false, source_available: false }], next: '?page=2', previous: null } }
    if (call.path === 'notifications/3/') { unread -= 1; return { data: { data: { is_read: true } } } }
    if (call.path === 'payment-communications/') return { data: {
      settings: { recipient_policy: '', automatic_sms_enabled: false },
      events: [{ id: 4, payment_id: 6, reference: 'SYNTHETIC', amount: '100', created_at: '2026-12-01',
        recipient_status: 'resolved', inbox_recipient_count: 1, sms_disposition: 'blocked_credits',
        contexts: [{ id: 8, student_name: 'Synthetic pupil', amount: '100', sms_disposition: 'blocked_credits', sms_reason: 'Insufficient credits', can_retry: true }] }],
    } }
    if (call.path === 'wallet/') return { data: { balance: 42, price_per_credit_kes: '0.80' } }
    if (call.path.includes('/stats/')) return { data: { campaign: { id: 9, body: 'Synthetic campaign', status: 'completed', created_at: '2026-12-01' }, total: 1, unknown: 1 } }
    return { data: { count: 0, results: [] } }
  }
}
const writes = ui => ui.fixture.calls.filter(call => call.method !== 'get')
function timers() {
  let id = 0
  const active = new Map()
  return { active, setTimeout: (fn, delay) => { active.set(++id, { fn, delay }); return id }, clearTimeout: key => active.delete(key),
    setInterval: (fn, delay) => { active.set(++id, { fn, delay, interval: true }); return id }, clearInterval: key => active.delete(key) }
}

test('each portal renders exactly its permitted links, one sidebar entry and a principal-only Compose action', async () => {
  for (const role of ['principal', 'parent', 'teacher', 'finance']) {
    const ui = await componentHarness({ routed: true, role })
    try {
      syntheticApi(ui); ui.mount(); await ui.settle()
      const links = ui.all(node => node.type === 'a').map(node => ui.text(node).trim())
      assert.deepEqual(links, [...(role === 'principal' ? ['Compose'] : []), ...communicationTabs(role).map(tab => tab.label)])
      assert.equal(ui.router.currentRoute.value.name, communicationNames[role].announcements)
      assert.equal(ui.router.currentRoute.value.matched.some(record => record.name === communicationNames[role].area), true)
      assert.equal(writes(ui).length, 0)
      const portal = { principal: 'principals', parent: 'parents', teacher: 'teachers', finance: 'finance' }[role]
      const source = await readFile(new URL(`../../src/portals/${portal}/layouts/DashboardLayout.vue`, import.meta.url), 'utf8')
      assert.equal((source.match(/communicationSidebar\('/g) || []).length, 1)
      assert.doesNotMatch(source, /label: 'Communications'|label: 'Notifications'|label: 'SMS'/)
    } finally { await ui.unmount() }
  }
})

test('crafted principal URLs reject other roles before privileged views or data load', async () => {
  for (const role of ['parent', 'teacher', 'finance', 'admin']) {
    const ui = await componentHarness({ routed: true })
    try {
      syntheticApi(ui); ui.auth.user = { id: 1, school_id: 10, role }; ui.mount(); await ui.settle()
      for (const path of ['sms', 'settings', 'compose', 'sms/9']) {
        ui.fixture.calls = []
        await ui.router.push('/principal/communication/' + path); await ui.settle()
        assert.notEqual(ui.router.currentRoute.value.meta.communicationRole, 'principal')
        assert.equal(ui.fixture.calls.some(call => /wallet|campaigns|payment-communications|compose|class-levels/.test(call.path)), false)
      }
      if (role !== 'admin') {
        const prefix = { parent: '/parent', teacher: '/teachers', finance: '/finance' }[role]
        for (const page of ['sms', 'settings', 'compose']) assert.equal(ui.router.resolve(`${prefix}/communication/${page}`).matched.length, 0)
      }
    } finally { await ui.unmount() }
  }
})

test('direct nested entry and memory-history back/forward retain route context and active navigation', async () => {
  const ui = await componentHarness({ routed: true, initialPath: '/parent/communication/announcements/17?from=bookmark#item' })
  try {
    syntheticApi(ui); ui.mount(); await ui.settle()
    assert.equal(ui.router.currentRoute.value.params.id, '17')
    assert.equal(ui.all(node => node.type === 'a' && node.props['aria-current'] === 'page').map(node => ui.text(node)).join(''), 'Announcements')
    await ui.router.push({ name: 'ParentNotifications' }); await ui.settle()
    const navigate = action => new Promise(resolve => {
      const remove = ui.router.afterEach(() => { remove(); resolve() })
      action()
    })
    await navigate(() => ui.router.back()); await ui.settle()
    assert.equal(ui.router.currentRoute.value.fullPath, '/parent/communication/announcements/17?from=bookmark#item')
    await navigate(() => ui.router.forward()); await ui.settle()
    assert.equal(ui.router.currentRoute.value.name, 'ParentNotifications')
    assert.equal(writes(ui).length, 0)
  } finally { await ui.unmount() }
})

test('legacy URLs preserve identifiers, query and hash; detail links keep the parent tab and sidebar active', async () => {
  const ui = await componentHarness({ routed: true, role: 'principal' })
  try {
    syntheticApi(ui); ui.mount(); await ui.settle()
    for (const [oldPath, target] of [
      ['pr/communications', 'announcements'], ['pr/events', 'announcements'], ['pr/events/17', 'announcements/17'],
      ['pr/events/create', 'compose'], ['pr/notifications', 'notifications'], ['pr/private-messages', 'chat'],
      ['pr/payment-communications', 'settings'], ['sms', 'sms'], ['sms/9', 'sms/9'],
    ]) {
      await ui.router.push('/principal/' + oldPath + '?return=topup&mode=announcement#context'); await ui.settle()
      assert.equal(ui.router.currentRoute.value.fullPath, '/principal/communication/' + target + '?return=topup&mode=announcement#context')
      assert.equal(ui.router.currentRoute.value.matched[1].name, 'PrincipalCommunication')
      if (target === 'sms/9') assert.equal(ui.router.currentRoute.value.meta.communicationTab, 'sms')
    }
    assert.equal(writes(ui).length, 0)
  } finally { await ui.unmount() }
  for (const [role, prefix, oldDetail] of [['parent', '/parent', 'event-details'], ['teacher', '/teachers', 'announcements'], ['finance', '/finance', 'event-details']]) {
    const child = await componentHarness({ routed: true, role })
    try {
      syntheticApi(child); child.mount(); await child.settle()
      await child.router.push(`${prefix}/${oldDetail}/17?from=bell#item`); await child.settle()
      assert.equal(child.router.currentRoute.value.fullPath, `${prefix}/communication/announcements/17?from=bell#item`)
      assert.equal(child.router.currentRoute.value.meta.communicationTab, 'announcements')
    } finally { await child.unmount() }
  }
})

test('admin legacy announcement bookmarks stay readable outside the Communication layout', async () => {
  const ui = await componentHarness({ routed: true })
  try {
    syntheticApi(ui); ui.auth.user = { id: 1, school_id: 10, role: 'admin' }
    await ui.router.push('/principal/pr/events/17'); ui.mount(); await ui.settle()
    assert.equal(ui.router.currentRoute.value.name, 'AdminAnnouncementDetail')
    assert.equal(ui.all(node => node.type === 'nav').length, 0)
    assert.equal(ui.fixture.calls.some(call => call.path === 'announcements/17/'), true)
  } finally { await ui.unmount() }
})

test('Chat tab departure cancels polling, ignores late responses and preserves the pending UUID for replay', async () => {
  const clock = timers()
  const ui = await componentHarness({ routed: true, initialPath: '/parent/communication/chat', timers: clock })
  try {
    syntheticApi(ui); ui.fixture.messages = [ui.fixture.row(1)]; ui.mount(); await ui.settle()
    await ui.chat.loadChatThread(2); await ui.settle()
    let release
    ui.fixture.hold = call => call.method === 'post' && call.path.endsWith('/messages/') ? new Promise(resolve => { release = resolve }) : null
    const send = ui.chat.sendChatMessage(2, 'Preserve on tab departure')
    const intent = { ...ui.chat.privateChat.pendingIntent }
    await ui.router.push({ name: 'ParentAnnouncements' }); await ui.settle()
    assert.equal(clock.active.size, 0)
    release({ data: ui.fixture.row(9, { sender_id: 1, receiver_id: 2, body: intent.body, client_request_id: intent.request_id }) }); await send
    assert.equal(ui.chat.privateChat.pendingIntent.request_id, intent.request_id)
    assert.equal(ui.chat.privateChat.messages.some(row => row.id === 9), false)
    ui.fixture.hold = null
    ui.fixture.messages.push(ui.fixture.row(9, { sender_id: 1, receiver_id: 2, body: intent.body, client_request_id: intent.request_id }))
    await ui.router.push({ name: 'ParentPrivateChat' }); await ui.settle()
    assert.equal(ui.chat.privateChat.pendingIntent, null)
    assert.equal(ui.chat.privateChat.messages.filter(row => row.client_request_id === intent.request_id).length, 1)
    assert.equal(ui.fixture.calls.filter(call => call.method === 'post' && call.path.endsWith('/messages/')).length, 1)
    assert.equal(ui.chat.privateChat.messages.some(row => row.id === 1), true)
    assert.equal(writes(ui).some(call => call.path.endsWith('/read/')), false)
  } finally { await ui.unmount() }
})

test('nested Chat keeps retained messages and its authoritative unread total reachable', async () => {
  const ui = await componentHarness({ routed: true, initialPath: '/parent/communication/chat' })
  try {
    syntheticApi(ui)
    ui.fixture.retained = [ui.fixture.row(71, { sender_id: null, body: 'Retained in Communication' })]
    ui.mount(); await ui.settle()
    assert.match(ui.text(ui.root), /1 unread/)
    assert.equal(writes(ui).length, 0)
    ui.button('Retained messages').props.onClick(); await ui.settle()
    ui.all(node => node.type === 'button' && ui.text(node).includes('Deleted account'))[0].props.onClick(); await ui.settle()
    assert.match(ui.text(ui.root), /Retained in Communication/)
    assert.equal(ui.router.currentRoute.value.meta.communicationTab, 'chat')
    await ui.button('Mark read').props.onClick(); await ui.settle()
    assert.equal(ui.chat.privateChat.unreadCount, 0)
    assert.equal(writes(ui).length, 1)
    assert.equal(writes(ui)[0].path, 'messages/71/')
  } finally { await ui.unmount() }
})

test('SMS and Settings reuse payment dispositions while page mounts remain read-only', async () => {
  const clock = timers()
  const ui = await componentHarness({ routed: true, role: 'principal', timers: clock })
  try {
    syntheticApi(ui); ui.mount(); await ui.settle()
    await ui.router.push({ name: 'PrincipalSmsCampaigns' }); await ui.settle()
    assert.match(ui.text(ui.root), /Insufficient credits/)
    assert.ok(ui.button('Retry after top-up'))
    assert.ok(ui.button('Top up'))
    assert.equal(ui.all(node => node.type === 'select').length, 0)
    await ui.router.push({ name: 'PrincipalPaymentCommunications' }); await ui.settle()
    assert.match(ui.text(ui.root), /policy applies to saved inbox receipts and eligible SMS recipients/)
    const smsSwitch = ui.all(node => node.type === 'input' && node.props.type === 'checkbox')[0]
    assert.equal(smsSwitch.props.disabled, true)
    assert.equal(smsSwitch.checked, false)
    assert.equal(ui.button('Retry after top-up'), undefined)
    assert.equal(writes(ui).length, 0)
    let release
    ui.fixture.hold = call => call.path === 'payment-communications/' ? new Promise(resolve => { release = resolve }) : null
    await ui.router.push({ name: 'PrincipalSmsCampaigns' }); await ui.settle()
    ui.auth.user = { id: 7, school_id: 11, role: 'finance' }; await ui.settle()
    release({ data: { settings: { recipient_policy: 'old-school', automatic_sms_enabled: true }, events: [] } }); await ui.settle()
    assert.doesNotMatch(ui.text(ui.root), /42|old-school|Insufficient credits/)
    assert.equal(ui.chat.privateChat.identity, '7:11:finance')
  } finally { await ui.unmount() }
})

test('composer restores the same scoped payload after navigation and an uncertain response', async () => {
  const ui = await componentHarness({ routed: true, role: 'principal' })
  try {
    syntheticApi(ui); ui.mount(); await ui.settle()
    const retryModule = await ui.load(new URL('../../src/utils/composeRetry.js', import.meta.url)); await retryModule.evaluate()
    const payload = { request_id: '00000000-0000-4000-8000-000000000001', announcement: { title: 'Synthetic', message: 'Original content', target_audience: 'parents' } }
    retryModule.namespace.savePendingCompose(1, 10, { request_id: payload.request_id, payload })
    await ui.router.push({ name: 'EventCreate', query: { mode: 'sms' } }); await ui.settle()
    ui.fixture.respond = call => call.path === 'compose/' ? Promise.reject(new Error('Response lost')) : { data: { results: [] } }
    ui.all(node => node.type === 'form')[0].props.onSubmit({ preventDefault() {} }); await ui.settle()
    await ui.router.push({ name: 'PrincipalEvents' }); await ui.settle()
    await ui.router.push({ name: 'EventCreate' }); await ui.settle()
    ui.fixture.respond = call => call.path === 'compose/' ? { data: { replayed: true, announcement_id: 3, fcm: { status: 'pending' } } } : { data: { results: [] } }
    ui.all(node => node.type === 'form')[0].props.onSubmit({ preventDefault() {} }); await ui.settle()
    const sends = ui.fixture.calls.filter(call => call.path === 'compose/')
    assert.equal(sends.length, 2)
    assert.deepEqual(sends[0].body, payload)
    assert.deepEqual(sends[1].body, payload)
    assert.match(ui.text(ui.root), /will not submit FCM again/)
  } finally { await ui.unmount() }
})

test('notification bell and inbox share one authoritative count and ignore old-session responses', async () => {
  const clock = timers()
  const ui = await componentHarness({ routed: true, timers: clock })
  try {
    syntheticApi(ui)
    const bell = await ui.load(new URL('../../src/components/NotificationBell.vue', import.meta.url)); await bell.evaluate()
    const { RouterView } = await import('vue-router')
    ui.mount(defineComponent({ render: () => h('div', [h(bell.namespace.default), h(RouterView)]) })); await ui.settle()
    const trigger = ui.all(node => node.type === 'button' && node.props['aria-label'] === 'Notifications')[0]
    await trigger.props.onClick(); await ui.settle()
    await ui.all(node => node.type === 'button' && ui.text(node).includes('View inbox'))[0].props.onClick(); await ui.settle()
    assert.equal(ui.router.currentRoute.value.path, '/parent/communication/notifications')
    assert.equal(ui.inbox.notificationInbox.unreadCount, 26)
    assert.equal([...clock.active.values()].filter(timer => timer.interval).length, 1)
    ui.button('Mark read').props.onClick(); await ui.settle()
    assert.equal(ui.inbox.notificationInbox.unreadCount, 25)
    assert.equal(ui.chat.privateChat.unreadCount, 0)
    let release
    ui.fixture.hold = call => call.path === 'notifications/' ? new Promise(resolve => { release = resolve }) : null
    const one = ui.inbox.refreshUnreadNotifications(ui.auth.user)
    const two = ui.inbox.refreshUnreadNotifications(ui.auth.user)
    ui.inbox.resetNotificationInbox(); ui.inbox.syncNotificationIdentity(ui.auth.user)
    release({ data: { count: 99, results: [] } }); await Promise.all([one, two])
    assert.equal(ui.inbox.notificationInbox.unreadCount, 0)
    assert.equal(ui.inbox.notificationInbox.rows.length, 0)
  } finally { await ui.unmount() }
})
