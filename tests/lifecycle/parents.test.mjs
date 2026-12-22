import test from 'node:test'
import assert from 'node:assert/strict'
import * as Vue from 'vue'
import { componentHarness } from '../chat/component-harness.mjs'
import { emptyParent, parentPayloads } from '../../src/portals/principals/utils/parentRegistration.js'

const parent = (id, extra = {}) => ({ id, first_name: 'Synthetic', last_name: `Parent ${id}`,
  full_name: `Synthetic Parent ${id}`, email: `parent${id}@example.test`, phone: '0712345678', relationship: 'Guardian', address: '', ...extra })

async function page(path, respond) {
  const notices = []
  const ui = await componentHarness({ role: 'principal', moduleMocks: {
    'vue-toastification': { useToast: () => ({ success: message => notices.push(message), error: message => notices.push(message) }) },
    'vue-router': { useRoute: () => ({ params: { id: 7 }, query: {} }), useRouter: () => ({ push() {} }) },
  } })
  ui.fixture.respond = call => respond(call) ?? { data: [] }
  const module = await ui.load(new URL('../../src/portals/principals/' + path, import.meta.url))
  await module.evaluate()
  ui.mount(module.namespace.default)
  for (let i = 0; i < 6; i++) await ui.settle()
  return { ui, notices }
}

test('parent payloads retain every selected guardian and exclude credentials and unrelated profile fields', () => {
  const data = parentPayloads([emptyParent(), ...Array.from({ length: 4 }, (_, i) => parent(i + 1, { password: 'old-client-value', user: 99, is_active: true }))])
  assert.equal(data.length, 4)
  assert.deepEqual(data.map(row => row.id), [1, 2, 3, 4])
  assert.ok(data.every(row => !('password' in row) && !('user' in row) && !('is_active' in row)))
  assert.deepEqual(data[0], { id: 1 })
  assert.deepEqual(parentPayloads([{ ...emptyParent(), _editedFields: ['first_name'] }]), [])
  assert.deepEqual(parentPayloads([parent(1, { email: 'edited@example.test', _editedFields: ['email', 'password'] })]),
    [{ id: 1, email: 'edited@example.test' }])
})

test('existing-parent picker searches school-scoped API and emits an explicit parent identity', async () => {
  const ui = await componentHarness({ role: 'principal' })
  try {
    ui.fixture.respond = call => call.path === 'parents/' ? { data: { results: [parent(19)] } } : undefined
    const module = await ui.load(new URL('../../src/portals/principals/components/parents/ParentEditor.vue', import.meta.url))
    await module.evaluate()
    const value = Vue.ref(emptyParent())
    ui.mount({ render: () => Vue.h(module.namespace.default, { modelValue: value.value, 'onUpdate:modelValue': next => { value.value = next } }) })
    ui.all(node => node.type === 'select')[0].props.onChange({ target: { value: 'existing' } })
    await ui.settle(); await ui.settle()
    ui.all(node => node.type === 'select')[1].props.onChange({ target: { value: '19' } })
    await ui.settle()
    assert.equal(value.value.id, 19)
    assert.equal(value.value.email, 'parent19@example.test')
    ui.all(node => node.type === 'input' && node.props.type === 'email')[0].props.onInput({ target: { value: 'edited@example.test' } })
    await ui.settle()
    assert.deepEqual(parentPayloads([value.value]), [{ id: 19, email: 'edited@example.test' }])
    assert.equal(ui.fixture.calls.find(call => call.path === 'parents/').params.page_size, 50)
    assert.equal(ui.all(node => node.type === 'input' && node.props.type === 'password').length, 0)
  } finally { await ui.unmount() }
})

test('student registration submits without parent passwords and keeps parents optional', async () => {
  const { ui, notices } = await page('components/CreateStudent.vue', call => {
    if (call.path === 'students/next-admission-number/') return { data: { next_admission_number: 'SYN-7' } }
    if (call.path === 'students-with-parents/') return { data: { id: 7 } }
  })
  try {
    assert.equal(ui.all(node => node.type === 'input' && node.props.type === 'password').length, 0)
    const form = ui.all(node => node.type === 'form')[0]
    await form.props.onSubmit({ preventDefault() {} }); await ui.settle()
    const request = ui.fixture.calls.find(call => call.path === 'students-with-parents/')
    assert.deepEqual(request.body.parents, [])
    assert.doesNotMatch(JSON.stringify(request.body), /password|parent1|parent2/)
    assert.ok(notices.some(message => /created successfully/.test(message)))
  } finally { await ui.unmount() }
})

test('student editing retains more than two guardians and sends a complete association set', async () => {
  const children = Array.from({ length: 4 }, (_, i) => parent(i + 1))
  const student = { id: 7, admission_number: 'SYN-7', first_name: 'Synthetic', last_name: 'Child', gender: 'F',
    is_active: true, parents: children, current_class_level: 1, current_stream: 2 }
  const { ui } = await page('components/StudentsDetail.vue', call => {
    if (call.path === 'students/7/') return { data: student }
  })
  try {
    await ui.button('Edit').props.onClick(); await ui.settle()
    assert.equal(ui.all(node => node.type === 'button' && ui.text(node) === 'Remove parent').length, 4)
    await ui.all(node => node.type === 'form')[0].props.onSubmit({ preventDefault() {} }); await ui.settle()
    const request = ui.fixture.calls.find(call => call.path === 'students/7/' && call.method === 'patch')
    assert.deepEqual(request.body.parents.map(row => row.id), [1, 2, 3, 4])
  } finally { await ui.unmount() }
})

test('parent management displays effective inactivity, retained child counts and account availability', async () => {
  const { ui } = await page('components/parents/ParentsPage.vue', call => {
    if (call.path === 'parents/7/') return { data: parent(7, { user: 9, is_active: true,
      effective_is_active: false, total_students: 2, active_students: 0, students: [{ id: 1 }, { id: 2 }] }) }
  })
  try {
    const text = ui.text(ui.root)
    assert.match(text, /Inactive Parent/)
    assert.match(text, /2 total \/ 0 active/)
    assert.match(text, /Authentication account exists/)
    assert.doesNotMatch(text, /Active Parent|Reset Parent Password|Enter new password/)
  } finally { await ui.unmount() }
})
