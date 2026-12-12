import test from 'node:test'
import assert from 'node:assert/strict'
import { harness } from './harness.mjs'

const result = (entity_type = 'announcement', id = 1, title = 'School update') => ({ entity_type, id, title, description: 'Secondary information', navigation: {} })
const options = ui => ui.all(node => node.props.role === 'option')

for (const role of ['principal', 'admin', 'teacher', 'finance', 'parent', 'student']) {
  test(role + ': existing AppBar supports opening, both shortcuts, selection, navigation and closing', async () => {
    const ui = await harness(role)
    try {
      await ui.shortcut()
      assert.equal(ui.document.activeElement, ui.input())
      assert.equal(ui.input().props['aria-expanded'], true)
      assert.match(ui.text(), /at least 2 characters/)
      await ui.type('a'); await ui.flush()
      assert.equal(ui.calls.length, 0)
      await ui.type('school')
      assert.equal(ui.calls.length, 0, 'requests are debounced')
      assert.match(ui.text(), /Searching/)
      await ui.flush()
      assert.equal(ui.calls[0].path, 'search/')
      ui.calls[0].resolve({ data: { results: [result(), result('announcement', 2, 'Second update')] } }); await ui.settle()
      assert.equal(options(ui).length, 2)
      assert.equal(options(ui)[0].props['aria-selected'], true)
      assert.match(ui.text(), /Announcements/)
      assert.match(ui.text(), /Secondary information/)
      await ui.key('ArrowDown')
      assert.equal(options(ui)[1].props['aria-selected'], true)
      await ui.key('Enter')
      assert.equal(String(ui.router.currentRoute.value.params.id), '2')
      assert.equal(options(ui).length, 0)
      await ui.shortcut({ ctrlKey: false, metaKey: true })
      assert.equal(ui.input().props['aria-expanded'], true)
      await ui.key('Escape')
      assert.equal(ui.input().props['aria-expanded'], false)
      await ui.input().props.onFocus(); await ui.settle()
      await ui.outside()
      assert.equal(ui.input().props['aria-expanded'], false)
      const mobile = ui.all(node => node.props['aria-label'] === 'Open search')[0]
      await mobile.props.onClick(); await ui.settle()
      assert.equal(ui.input().props['aria-expanded'], true)
    } finally { await ui.unmount() }
  })
}

test('rapid queries, clearing, errors, empty results and logout never reuse stale results', async () => {
  const ui = await harness()
  try {
    await ui.shortcut(); await ui.type('older'); await ui.flush()
    await ui.type('newer')
    assert.equal(ui.calls[0].signal.aborted, true)
    await ui.flush()
    ui.calls[1].resolve({ data: { results: [result('student', 30, 'New match')] } }); await ui.settle()
    ui.calls[0].resolve({ data: { results: [result('student', 29, 'Old match')] } }); await ui.settle()
    assert.match(ui.text(), /New match/); assert.doesNotMatch(ui.text(), /Old match/)
    await ui.type(''); await ui.flush()
    assert.equal(options(ui).length, 0)
    await ui.type('failure'); await ui.flush()
    ui.calls[2].reject(new Error('offline')); await ui.settle()
    assert.match(ui.text(), /Search is unavailable/)
    await ui.type('empty'); await ui.flush()
    ui.calls[3].resolve({ data: { results: [] } }); await ui.settle()
    assert.match(ui.text(), /No results found/)
    await ui.type('pending'); await ui.flush()
    ui.auth.user = null; ui.auth.sessionGeneration += 1; await ui.settle()
    ui.calls[4].resolve({ data: { results: [result()] } }); await ui.settle()
    assert.equal(options(ui).length, 0)
    assert.equal(ui.input().props['aria-expanded'], false)
  } finally { await ui.unmount() }
})

test('every supported result resolves to a real named route with required parameters', async () => {
  const ui = await harness()
  try {
    const scopes = {
      principal: ['student', 'parent', 'teacher', 'staff', 'invoice', 'payment', 'expenditure', 'attendance', 'announcement'],
      finance: ['student', 'invoice', 'payment', 'expenditure', 'announcement'],
      teacher: ['student', 'assignment', 'note', 'class_subject', 'attendance', 'announcement'],
      parent: ['student', 'invoice', 'payment', 'assignment', 'note', 'announcement'],
      student: ['assignment', 'note', 'announcement'],
    }
    for (const [role, types] of Object.entries(scopes)) for (const type of types) {
      const target = ui.navigation.resolveSearchResult(result(type, 18), role)
      assert.equal(ui.router.hasRoute(target.name), true, role + ':' + type)
      assert.ok(ui.router.resolve(target).href)
    }
    assert.equal(ui.navigation.resolveSearchResult(result('staff'), 'parent'), null)
    assert.equal(ui.navigation.resolveSearchResult({ id: 1, entity_type: 'https://evil.test' }, 'principal'), null)
  } finally { await ui.unmount() }
})

test('clicking a result navigates through the shared resolver', async () => {
  const ui = await harness('finance')
  try {
    await ui.shortcut(); await ui.type('invoice'); await ui.flush()
    ui.calls[0].resolve({ data: { results: [result('invoice', 42, 'Invoice #42')] } }); await ui.settle()
    await options(ui)[0].props.onClick(); await ui.settle()
    assert.equal(ui.router.currentRoute.value.name, 'InvoiceDetail')
    assert.equal(String(ui.router.currentRoute.value.params.id), '42')
  } finally { await ui.unmount() }
})

test('parent learning results select the authorized child before opening its existing detail', async () => {
  const ui = await harness('parent')
  try {
    await ui.shortcut(); await ui.type('work'); await ui.flush()
    ui.calls[0].resolve({ data: { results: [{ ...result('assignment', 42, 'Homework'), navigation: { student_id: 22 } }] } }); await ui.settle()
    await options(ui)[0].props.onClick(); await ui.settle()
    assert.equal(ui.child.selectedId, 22)
    assert.equal(ui.router.currentRoute.value.name, 'ParentAssignmentAttempt')
  } finally { await ui.unmount() }
})
