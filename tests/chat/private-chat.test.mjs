// Run with the existing Node VM facility: node --experimental-vm-modules tests/chat/private-chat.test.mjs
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { webcrypto } from 'node:crypto'
import * as vue from 'vue'
import { createFixture } from './fixture.mjs'
import { scenarios } from './scenarios.mjs'
import { componentHarness } from './component-harness.mjs'
import assert from 'node:assert/strict'
import * as navigation from '../../src/communication/navigation.js'

for (const [name, scenario] of scenarios) {
  test(name, async () => {
    const fixture = createFixture()
    const saved = new Map()
    const sessionStorage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value),
      removeItem: key => saved.delete(key), key: index => [...saved.keys()][index], get length() { return saved.size } }
    const context = vm.createContext({ AbortController, crypto: webcrypto, sessionStorage })
    const module = new vm.SourceTextModule(await readFile(new URL('../../src/api/privateChat.js', import.meta.url), 'utf8'), { context })
    await module.link(specifier => {
      const exports = specifier === 'vue' ? vue : specifier === '@/communication/navigation.js' ? navigation : { default: fixture.api }
      return new vm.SyntheticModule(Object.keys(exports), function () {
        for (const [key, value] of Object.entries(exports)) this.setExport(key, value)
      }, { context })
    })
    await module.evaluate()
    await scenario(module.namespace, fixture)
  })
}

test('Vue UI opens read-only history and individually reads a deleted-sender record', async () => {
  const ui = await componentHarness()
  try {
    ui.fixture.canSend = false
    ui.fixture.messages = [ui.fixture.row(1, { sender_id: 1, receiver_id: 2, is_read: true })]
    ui.fixture.retained = [ui.fixture.row(71, { sender_id: null, body: 'Retained component record' })]
    ui.mount(); await ui.settle()
    assert.match(ui.text(ui.root), /1 unread/)
    ui.all(node => node.type === 'button' && node.props.class?.includes?.('chat-list__item'))[0].props.onClick()
    await ui.settle()
    assert.equal(ui.all(node => node.type === 'textarea')[0].props.disabled, true)
    assert.match(ui.text(ui.root), /Read only/)
    ui.button('Retained messages').props.onClick(); await ui.settle()
    ui.all(node => node.type === 'button' && ui.text(node).includes('Deleted account'))[0].props.onClick()
    await ui.settle()
    assert.match(ui.text(ui.root), /Retained component record/)
    ui.button('Mark read').props.onClick(); await ui.settle()
    await ui.chat.refreshChatUnreadCount(); await ui.settle()
    assert.equal(ui.chat.privateChat.unreadCount, 0)
    assert.ok(ui.fixture.calls.some(call => call.method === 'patch' && call.path === 'messages/71/'))
    assert.equal(ui.fixture.calls.some(call => call.path.includes('threads/0/')), false)
  } finally { await ui.unmount() }
})

test('Vue UI keeps one outgoing bubble after a lost send response and retry', async () => {
  const ui = await componentHarness()
  try {
    ui.mount(); ui.button('New chat').props.onClick(); await ui.settle()
    ui.all(node => node.type === 'button' && ui.text(node).includes('Synthetic Teacher'))[0].props.onClick()
    await ui.settle()
    ui.all(node => node.type === 'textarea')[0].props['onUpdate:modelValue']('Component send intent')
    await ui.settle(); ui.fixture.loseNextSend = true
    ui.all(node => node.type === 'form')[0].props.onSubmit({ preventDefault() {} }); await ui.settle()
    assert.match(ui.text(ui.root), /Outcome uncertain/)
    assert.match(ui.text(ui.root), /does not cancel/)
    ui.button('Retry saved send').props.onClick(); await ui.settle()
    assert.equal(ui.fixture.messages.length, 1)
    assert.equal(ui.all(node => node.type === 'article' && node.props['data-message-id'] !== undefined).length, 1)
    assert.equal(ui.chat.privateChat.messages[0].sender_id, 1)
    assert.equal(ui.chat.privateChat.pendingIntent, null)
  } finally { await ui.unmount() }
})

test('Vue visibility/offline resume catches multiple pages; only observed incoming IDs become read', async () => {
  const ui = await componentHarness()
  try {
    ui.fixture.messages = [ui.fixture.row(1)]
    ui.mount(); await ui.settle()
    ui.all(node => node.type === 'button' && node.props.class?.includes?.('chat-list__item'))[0].props.onClick(); await ui.settle()
    ui.document.visibilityState = 'hidden'; ui.navigator.onLine = false; ui.document.dispatch('visibilitychange')
    ui.fixture.messages.push(...Array.from({ length: 125 }, (_, i) => ui.fixture.row(i + 2)))
    assert.equal(ui.chat.privateChat.messages.length, 1)
    ui.document.visibilityState = 'visible'; ui.navigator.onLine = true
    ui.window.dispatch('online'); await ui.settle()
    assert.equal(ui.chat.privateChat.messages.length, 126)
    assert.equal(new Set(ui.chat.privateChat.messages.map(row => row.id)).size, 126)
    ui.fixture.onRead = () => {
      ui.fixture.onRead = null
      ui.fixture.messages.push(ui.fixture.row(999))
    }
    ui.display([1, 2]); await ui.settle()
    const reads = ui.fixture.calls.filter(call => call.path.endsWith('/read/'))
    assert.equal(reads.flatMap(call => call.body.message_ids).join(','), '1,2')
    assert.equal(ui.fixture.messages.at(-1).is_read, false)
    assert.equal(ui.chat.privateChat.unreadCount, 125)
  } finally { await ui.unmount() }
})

test('Vue account and school watcher prevents a late thread response restoring old history', async () => {
  const ui = await componentHarness()
  try {
    ui.fixture.messages = [ui.fixture.row(1)]
    ui.mount(); await ui.settle()
    let release
    ui.fixture.hold = call => call.path === 'chat/threads/2/messages/'
      ? new Promise(resolve => { release = resolve }) : null
    ui.all(node => node.type === 'button' && node.props.class?.includes?.('chat-list__item'))[0].props.onClick()
    await ui.settle()
    ui.auth.user = null; await ui.settle()
    ui.fixture.messages = []
    ui.auth.user = { id: 7, school_id: 11, role: 'parent' }; await ui.settle()
    release({ data: { results: [ui.fixture.row(99)], peer: { id: 2, name: 'Old account teacher' }, can_send: true } })
    await ui.settle()
    assert.equal(ui.chat.privateChat.identity, '7:11:parent')
    assert.equal(ui.chat.privateChat.messages.length, 0)
    assert.equal(ui.chat.privateChat.unreadCount, 0)
    assert.equal(ui.chat.privateChat.pendingIntent, null)
    assert.doesNotMatch(ui.text(ui.root), /Old account teacher/)
  } finally { await ui.unmount() }
})
