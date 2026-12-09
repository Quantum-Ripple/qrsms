function check(condition, message) { if (!condition) throw new Error(message) }
async function rejects(action) { try { await action() } catch { return }; throw new Error('Expected rejection') }
const user = { id: 1, school_id: 10, role: 'parent' }
function open(chat) {
  chat.resetPrivateChat(user)
  Object.assign(chat.privateChat, { peerId: 2, peer: { id: 2, name: 'Synthetic Teacher', role: 'teacher' }, canSend: true })
}
export const scenarios = [
  ['lost response, refresh, same UUID replay after relationship ends', async (chat, f) => {
    open(chat); f.loseNextSend = true
    await rejects(() => chat.sendChatMessage(2, 'One send intent'))
    const intent = { ...chat.privateChat.pendingIntent }
    check(chat.privateChat.messages[0].send_status === 'uncertain', 'Bubble must show uncertain state')
    chat.resetPrivateChat({ id: 9, school_id: 10, role: 'parent' }); open(chat)
    check(chat.privateChat.pendingIntent.request_id === intent.request_id, 'Refresh must restore UUID')
    f.canSend = false; chat.privateChat.canSend = false
    await chat.retryUncertainChatSend()
    const sends = f.calls.filter(call => call.method === 'post' && call.path.endsWith('/messages/'))
    check(sends.length === 2 && sends.every(call => call.path === 'chat/threads/2/messages/' && call.body.body === intent.body && call.body.client_request_id === intent.request_id), 'Replay payload/destination changed')
    check(f.messages.length === 1 && chat.privateChat.messages.length === 1, 'Replay duplicated saved message or bubble')
    check(!chat.privateChat.pendingIntent && !chat.privateChat.sending, 'Acknowledged pending state did not clear')
    check(!chat.privateChat.canSend, 'Replay must preserve read-only history')
    await rejects(() => chat.sendChatMessage(2, 'New send'))
  }],
  ['refresh reconciles acknowledged history without another send', async (chat, f) => {
    open(chat); f.loseNextSend = true
    await rejects(() => chat.sendChatMessage(2, 'Saved before reload'))
    chat.resetPrivateChat({ id: 9, school_id: 10 }); open(chat)
    await chat.loadChatThread(2)
    check(!chat.privateChat.pendingIntent && chat.privateChat.messages.length === 1, 'History did not reconcile saved intent')
    check(f.calls.filter(call => call.method === 'post').length === 1, 'History refresh sent again')
  }],
  ['multi-page catch-up preserves history and recovers late lower IDs', async (chat, f) => {
    open(chat)
    f.messages = [f.row(1), ...Array.from({ length: 1205 }, (_, i) => f.row(i + 3))]
    chat.privateChat.messages = [f.messages[0], f.messages.at(-1)]
    await chat.catchUpChatThread()
    check(chat.privateChat.catchupPending, 'Ten-page bound must preserve continuation')
    f.messages.push(f.row(2)) // Lower allocation becomes visible after the cursor passed it.
    await chat.catchUpChatThread()
    check(!chat.privateChat.catchupPending, 'Finite sweep did not finish')
    check(!chat.privateChat.messages.some(row => row.id === 2), 'Fixture did not simulate a passed cursor')
    await chat.catchUpChatThread(); await chat.catchUpChatThread()
    check(chat.privateChat.messages.length === f.messages.length, 'Late lower ID or history was missed')
    check(new Set(chat.privateChat.messages.map(row => row.id)).size === f.messages.length, 'Duplicate bubbles')
    check(chat.privateChat.messages.some(row => row.id === 1), 'Previously loaded history lost')
  }],
  ['displayed read IDs are split at 100 and exclude an arriving message', async (chat, f) => {
    open(chat); f.messages = Array.from({ length: 201 }, (_, i) => f.row(i + 1))
    chat.privateChat.messages = f.messages.map(row => ({ ...row }))
    let arrived = false
    f.onRead = () => { if (!arrived) { arrived = true; f.messages.push(f.row(999)) } }
    await chat.markChatMessagesRead(2, chat.privateChat.messages.map(row => row.id))
    const reads = f.calls.filter(call => call.path.endsWith('/read/'))
    check(reads.map(call => call.body.message_ids.length).join(',') === '100,100,1', 'Read batching dropped IDs or exceeded bound')
    check(f.messages.at(-1).is_read === false && chat.privateChat.unreadCount === 1, 'Unseen arrival marked read')
  }],
  ['late session responses and errors cannot restore account or school state', async (chat, f) => {
    for (const operation of ['unread', 'history', 'send', 'read-error']) {
      open(chat)
      let resolve, reject
      const held = new Promise((yes, no) => { resolve = yes; reject = no })
      f.hold = call => (
        (operation === 'unread' && call.path === 'chat/unread-count/') ||
        (operation === 'history' && call.path.endsWith('/messages/')) ||
        (operation === 'send' && call.method === 'post') ||
        (operation === 'read-error' && call.path.endsWith('/read/'))
      ) ? held : null
      const task = operation === 'unread' ? chat.refreshChatUnreadCount() : operation === 'history' ? chat.loadChatThread(2)
        : operation === 'send' ? chat.sendChatMessage(2, 'Old session') : chat.markChatMessagesRead(2, [1])
      chat.resetPrivateChat(null, { logout: true })
      chat.resetPrivateChat({ id: 1, school_id: 11, role: 'parent' })
      if (operation === 'read-error') reject(new Error('Late old-account failure'))
      else resolve({ data: operation === 'unread' ? { unread_count: 99 } : operation === 'send' ? f.row(99) : { results: [f.row(99)], can_send: true } })
      await task.catch(() => {})
      check(chat.privateChat.identity === '1:11:parent' && !chat.privateChat.messages.length && !chat.privateChat.unreadCount && !chat.privateChat.pendingIntent && !chat.privateChat.threadError, `Late ${operation} polluted new session`)
      f.hold = null
    }
  }],
  ['send response cannot insert a bubble into a different open thread', async (chat, f) => {
    open(chat); let release
    f.hold = call => call.method === 'post' ? new Promise(resolve => { release = resolve }) : null
    const task = chat.sendChatMessage(2, 'Original destination')
    chat.privateChat.peerId = 3; chat.privateChat.messages = []; chat.privateChat.canSend = false
    release({ data: f.row(42, { sender_id: 1, receiver_id: 2 }) }); await task
    check(!chat.privateChat.messages.length && !chat.privateChat.canSend, 'Send leaked into another thread')
  }],
  ['uncertain discard keeps UUID until a saved outcome is confirmed', async (chat, f) => {
    open(chat)
    f.hold = call => call.method === 'post' ? Promise.reject(new Error('Unknown outcome')) : null
    await rejects(() => chat.sendChatMessage(2, 'Uncertain content'))
    f.hold = null
    const id = chat.privateChat.pendingIntent.request_id
    await chat.discardPendingChatSend()
    check(chat.privateChat.pendingIntent?.request_id === id, 'Negative snapshot discarded uncertain UUID')
    await rejects(() => chat.sendChatMessage(2, 'Uncertain content'))
    f.messages.push(f.row(50, { sender_id: 1, receiver_id: 2, body: 'Uncertain content', client_request_id: id }))
    await chat.discardPendingChatSend()
    check(!chat.privateChat.pendingIntent && chat.privateChat.messages.length === 1, 'Positive reconciliation did not clear intent')
  }],
  ['retained messages use individual recipient read operation and refresh total', async (chat, f) => {
    open(chat); f.retained = [f.row(71, { sender_id: null, body: 'Retained synthetic record' })]
    await chat.refreshChatUnreadCount(); check(chat.privateChat.unreadCount === 1, 'Missing retained unread')
    await chat.loadRetainedChatMessages(); check(chat.privateChat.retainedMessages[0].sender_id === null, 'Fabricated peer')
    await chat.markRetainedChatMessageRead(71); await chat.refreshChatUnreadCount()
    check(chat.privateChat.unreadCount === 0 && chat.privateChat.retainedMessages[0].is_read, 'Retained read did not update')
    check(f.calls.some(call => call.method === 'patch' && call.path === 'messages/71/'), 'Missing receiver read operation')
  }],
]
