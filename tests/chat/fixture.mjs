// Synthetic HTTP boundary used only by the acceptance tests and browser harness.
export function createFixture() {
  const fixture = { messages: [], retained: [], calls: [], canSend: true, loseNextSend: false, hold: null, onRead: null }
  const copy = value => JSON.parse(JSON.stringify(value))
  const wire = value => JSON.parse(JSON.stringify(value, (key, row) => {
    if (row && typeof row === 'object' && 'sender_id' in row && 'receiver_id' in row) {
      const { sender_id, receiver_id, ...rest } = row
      return { ...rest, sender: sender_id, receiver: receiver_id }
    }
    return row
  }))
  fixture.row = (id, extra = {}) => ({ id, sender_id: 2, receiver_id: 1, body: `Synthetic ${id}`,
    sent_at: new Date(1700000000000 + id * 1000).toISOString(), is_read: false, ...extra })
  fixture.reset = () => {
    fixture.messages = []; fixture.retained = []; fixture.calls = []; fixture.canSend = true
    fixture.loseNextSend = false; fixture.hold = null; fixture.onRead = null
  }
  async function request(method, path, body, config = {}) {
    const url = new URL(path, 'http://synthetic.test/')
    const params = { ...Object.fromEntries(url.searchParams), ...config.params }
    const call = { method, path: url.pathname.slice(1), body: copy(body ?? null), params }
    fixture.calls.push(call)
    const held = fixture.hold?.(call)
    if (held) return held
    const custom = fixture.respond?.(call)
    if (custom !== undefined) return custom
    const unread = () => [...fixture.messages, ...fixture.retained].filter(row => row.receiver_id === 1 && !row.is_read).length
    if (call.path === 'chat/unread-count/') return { data: { unread_count: unread() } }
    if (call.path === 'chat/conversations/') return { data: { count: fixture.messages.length ? 1 : 0, results: fixture.messages.length ? [{
      thread_key: 'peer:2', peer: { id: 2, name: 'Synthetic Teacher', role: 'teacher' }, can_send: fixture.canSend,
      unread_count: unread(), last_message: fixture.messages.at(-1),
    }] : [] } }
    if (call.path === 'chat/contacts/') return { data: { count: fixture.canSend ? 1 : 0, results: fixture.canSend ? [{ id: 2, name: 'Synthetic Teacher', role: 'teacher' }] : [] } }
    if (call.path === 'messages/') return { data: { count: fixture.retained.length, results: wire(fixture.retained) } }
    if (method === 'patch') {
      const row = fixture.retained.find(row => row.id === Number(call.path.split('/')[1]))
      row.is_read = true
      return { data: { data: wire(row) } }
    }
    const peer = { id: Number(call.path.split('/')[2]), name: 'Synthetic Teacher', role: 'teacher' }
    if (method === 'get') {
      if (params.client_request_id) return { data: { message: wire(fixture.messages.find(row => row.client_request_id === params.client_request_id) || null), can_send: fixture.canSend } }
      if (params.reconcile_after_id !== undefined) {
        const through = params.reconcile_through_id ?? Math.max(0, ...fixture.messages.map(row => row.id))
        const rows = fixture.messages.filter(row => row.id > Number(params.reconcile_after_id) && row.id <= through).sort((a, b) => a.id - b.id)
        return { data: { results: wire(rows.slice(0, 100)), reconcile_through_id: through,
          reconcile_next_after_id: rows.length > 100 ? rows[99].id : null, peer, can_send: fixture.canSend } }
      }
      return { data: { results: wire([...fixture.messages].sort((a, b) => b.id - a.id).slice(0, 50)), count: fixture.messages.length,
        peer, can_send: fixture.canSend, next: null } }
    }
    if (call.path.endsWith('/read/')) {
      if (body.message_ids.length > 100) throw new Error('Read bound exceeded')
      for (const row of fixture.messages) if (body.message_ids.includes(row.id)) row.is_read = true
      fixture.onRead?.()
      return { data: { unread_count: unread() } }
    }
    let row = fixture.messages.find(row => row.client_request_id === body.client_request_id)
    if (!row) {
      if (!fixture.canSend) throw Object.assign(new Error('Relationship ended'), { response: { status: 400 } })
      row = fixture.row(Math.max(0, ...fixture.messages.map(row => row.id)) + 1, {
        body: body.body, sender_id: 1, receiver_id: peer.id, client_request_id: body.client_request_id,
      })
      fixture.messages.push(row)
    }
    if (fixture.loseNextSend) { fixture.loseNextSend = false; throw new Error('Response lost after commit') }
    return { data: wire(row) }
  }
  fixture.api = {
    get: (url, config) => request('get', url, null, config),
    post: (url, body, config) => request('post', url, body, config),
    patch: (url, body, config) => request('patch', url, body, config),
    put: (url, body, config) => request('put', url, body, config),
    delete: (url, config) => request('delete', url, null, config),
  }
  return fixture
}

export const fixture = createFixture()
export default fixture.api
