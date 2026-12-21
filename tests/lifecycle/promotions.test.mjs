import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as Vue from 'vue'
import { compileTemplate, parse } from '@vue/compiler-sfc'
import { componentHarness } from '../chat/component-harness.mjs'
import { fetchAllPages } from '../../src/api/pagination.js'
import { placementIssue, reportedPlacement } from '../../src/utils/studentPlacement.js'
const transitionContract=JSON.parse(await readFile(new URL('./fixtures/transition-detail-contract.json',import.meta.url),'utf8'))

for (const count of [21, 51, 121]) {
  test(`bounded page loader returns all ${count} students without concurrent fan-out`, async () => {
    const rows = Array.from({ length: count }, (_, i) => ({ id: i + 1 }))
    let pending = 0, maxPending = 0
    const calls = []
    const client = { async get(path, { params }) {
      calls.push(params.page); maxPending = Math.max(maxPending, ++pending)
      await new Promise(resolve => setImmediate(resolve)); pending -= 1
      const start = (params.page - 1) * 20 // An older backend may ignore page_size.
      return { data: { count, results: rows.slice(start, start + 20), next: start + 20 < count ? '?page=next' : null } }
    } }
    const result = await fetchAllPages(client, '/enrollments/')
    assert.equal(result.length, count); assert.equal(new Set(result.map(s => s.id)).size, count)
    assert.equal(maxPending, 1); assert.equal(calls.length, Math.ceil(count / 20))
  })
}

test('incomplete or changing rosters fail visibly instead of presenting a partial selection', async () => {
  await assert.rejects(fetchAllPages({ get: async () => ({ data: { count: 25, next: null, results: [{ id: 1 }] } }) }, '/enrollments/'), /complete list/)
  await assert.rejects(fetchAllPages({ get: async (path, { params }) => ({ data: {
    count: params.page === 1 ? 2 : 3, results: [{ id: params.page }], next: params.page === 1 ? '?page=2' : null,
  } }) }, '/enrollments/'), /changed while loading/)
})

test('year, source and destination APIs expose choices beyond the first 20 rows', async () => {
  const ui = await componentHarness({ role: 'principal' })
  ui.fixture.respond = call => {
    const total = call.path === 'academic-years/' ? 25 : 121
    const start = (call.params.page - 1) * 20
    return { data: { count: total, next: start + 20 < total ? '?page=next' : null,
      results: Array.from({ length: Math.min(20, total - start) }, (_, i) => ({ id: start + i + 1 })) } }
  }
  const module = await ui.load(new URL('../../src/portals/principals/api/promotions.js', import.meta.url))
  await module.evaluate()
  assert.equal((await module.namespace.getAcademicYears()).data.length, 25)
  assert.equal((await module.namespace.fetchClassInstances({ academic_year: 1 })).at(-1).id, 121)
  assert.equal((await module.namespace.fetchClassInstances({ academic_year: 25 })).at(-1).id, 121)
  assert.ok(ui.fixture.calls.every(call => call.params.page_size <= 200))
  await ui.unmount()
})

test('placement labels expose missing and multiple historical placements', () => {
  assert.match(placementIssue({ placement_status: 'MISSING_ACTIVE_ENROLLMENT' }), /review needed/)
  const history = { placement_context: 'historical_multiple_placements', historical_placements: [
    { class_level: 'Grade 6', stream: 'A' }, { class_level: 'Grade 7', stream: 'B' },
  ] }
  assert.equal(reportedPlacement(history, 'class_level'), 'Grade 6 / Grade 7')
  assert.match(placementIssue(history), /Multiple placements/)
  assert.equal(placementIssue({ placement_context: 'historical', placement_status: 'INACTIVE' }), '')
})

async function promotionsPage(count = 51, behavior = null, currentYear = 1) {
  const toasts = []
  const ui = await componentHarness({ role: 'principal', moduleMocks: {
    'vue-toastification': { useToast: () => ({ success: text => toasts.push(text), error: text => toasts.push(text) }) },
  } })
  ui.window.confirm = () => true
  const cohort = { rows: Array.from({ length: count }, (_, i) => ({ id: 1000 + i, student: i + 1,
    student_name: `Pupil ${i + 1}`, admission_number: `S${i + 1}` })) }
  ui.fixture.respond = call => {
    if (call.path === 'transitions/') return { data: {total:cohort.rows.length,processed:count-cohort.rows.length,remaining:cohort.rows.length,review_total:0,percent:0,
      counts:{PROMOTED:0,REPEATED:0,GRADUATED:0,TRANSFERRED_OUT:0,WITHDRAWN:0},classes:[]} }
    if (call.path === 'lifecycle-operations/') return { data: {results:[]} }
    if (call.path === 'academic-years/') return { data: { count: 2, next: null, results: [
      { id: 1, year: '2026', start_date: '2026-01-01', is_current: currentYear===1 },
      { id: 2, year: '2027', start_date: '2027-01-01', is_current: currentYear===2 },
    ] } }
    if (call.path === 'class-instances/') return { data: { count: 1, next: null, results: [Number(call.params.academic_year) === 1
      ? { id: 11, class_level: 6, stream:1, academic_year:1, display_name: 'Grade 6 A - 2026' }
      : { id: 21, class_level: 7, stream:2, academic_year:2, display_name: 'Grade 7 A - 2027' }] } }
    if (call.path === 'enrollments/') {
      const start = (Number(call.params.page) - 1) * 20
      return { data: { count: cohort.rows.length, results: cohort.rows.slice(start, start + 20), next: start + 20 < cohort.rows.length ? '?page=next' : null } }
    }
    if (call.path === 'promote/') {
      if (behavior) {
        const custom = behavior(call, cohort)
        if (custom !== undefined) return custom
      }
      const ids = call.body.student_ids
      if (call.body.dry_run) return { data: { dry_run: true, success: ids, failed: [], target_identity:call.body.target_class_instance?{academic_year:2,class_level:7,stream:2}:null,preview: ids.map(id => ({ student_id: id, name: `Pupil ${id}`, from: 'Grade 6', to: 'Grade 7' })) } }
      cohort.rows = cohort.rows.filter(row => !ids.includes(row.student))
      return { data: { dry_run: false, success: ids, failed: [] } }
    }
  }
  const url = new URL('../../src/portals/principals/views/Promotions.vue', import.meta.url)
  const module = await ui.load(url); await module.evaluate()
  const descriptor = parse(await readFile(url, 'utf8')).descriptor
  const compiled = compileTemplate({ source: descriptor.template.content, filename: url.pathname, id: 'lifecycle-promotions', compilerOptions: { mode: 'function' } })
  assert.deepEqual(compiled.errors, [])
  const component = module.namespace.default
  component.render = new Function('Vue', compiled.code)(Vue)
  const instance = Vue.ref(null)
  ui.mount({ render: () => Vue.h(component, { ref: instance }) })
  await ui.settle(); await ui.settle()
  const vm = instance.value
  vm.sourceClass = 11; vm.targetClass = 21
  await vm.loadStudents(); await ui.settle()
  return { ui, vm, cohort, toasts }
}

test('Select all includes a full class, pins source IDs and preserves partial failure details after reload', async () => {
  const { ui, vm } = await promotionsPage(51, (call, cohort) => {
    if (!call.body.dry_run) {
      const success = call.body.student_ids.filter(id => id !== 51)
      cohort.rows = cohort.rows.filter(row => !success.includes(row.student))
      return { data: { dry_run: false, success, failed: [{ student_id: 51, reason: 'Placement changed; review this student.' }] } }
    }
  })
  try {
    assert.equal(vm.students.length, 51)
    await ui.button('Select all 51 eligible students').props.onClick(); await ui.settle()
    await vm.run(true); await ui.settle()
    const preview = ui.fixture.calls.filter(call => call.path === 'promote/').at(-1).body
    assert.equal(preview.student_ids.length, 51)
    assert.equal(Object.keys(preview.expected_enrollment_ids).length, 51)
    assert.equal(preview.expected_enrollment_ids['51'], 1050)
    assert.deepEqual(JSON.parse(JSON.stringify(vm.reviewedPayload.expected_target_identity)),{academic_year:2,class_level:7,stream:2})
    await vm.run(false); await ui.settle()
    assert.equal(vm.result.success.length, 50)
    assert.equal(vm.result.failed.length, 1)
    assert.equal(vm.students.length, 1)
    const text = ui.text(ui.root)
    assert.match(text, /51 selected · 50 succeeded · 1 failed/)
    assert.match(text, /Pupil 51: Placement changed/)
    assert.match(text, /Remaining eligible students: 1/)
  } finally { await ui.unmount() }
})

test('duplicate confirmation is blocked while the request is in flight', async () => {
  let release
  const { ui, vm } = await promotionsPage(21, (call, cohort) => {
    if (!call.body.dry_run) return new Promise(resolve => { release = () => {
      cohort.rows = []
      resolve({ data: { dry_run: false, success: call.body.student_ids, failed: [] } })
    } })
  })
  try {
    vm.toggleAll(); await ui.settle(); await vm.run(true)
    const running = vm.run(false)
    await ui.settle(); await vm.run(false)
    assert.equal(ui.fixture.calls.filter(c => c.path === 'promote/' && !c.body.dry_run).length, 1)
    assert.equal(vm.loading, true)
    release(); await running; await ui.settle()
    assert.equal(vm.result.success.length, 21)
  } finally { await ui.unmount() }
})

test('a lost response refreshes authoritative state and reports uncertainty without automatically retrying', async () => {
  const { ui, vm } = await promotionsPage(21, (call, cohort) => {
    if (!call.body.dry_run) {
      cohort.rows = cohort.rows.slice(1)
      throw new Error('Synthetic lost response after commit')
    }
  })
  try {
    vm.toggleAll(); await ui.settle(); await vm.run(true); await vm.run(false); await ui.settle()
    assert.equal(vm.outcomeUncertain, true)
    assert.equal(vm.students.length, 20)
    assert.equal(vm.result, null)
    assert.match(ui.text(ui.root), /server outcome could not be confirmed/)
    assert.equal(ui.fixture.calls.filter(c => c.path === 'promote/' && !c.body.dry_run).length, 1)
  } finally { await ui.unmount() }
})

test('a stale roster response cannot replace the newly selected class', async () => {
  const { ui, vm } = await promotionsPage(21)
  let release
  ui.fixture.respond = call => {
    if (call.path === 'enrollments/' && call.params.class_instance === 11) {
      return new Promise(resolve => { release = resolve })
    }
    if (call.path === 'enrollments/') return { data: { count: 1, next: null, results: [
      { id: 999, student: 99, student_name: 'New class student' },
    ] } }
  }
  try {
    const stale = vm.loadStudents()
    await ui.settle()
    vm.sourceClass = 12
    await vm.loadStudents()
    release({ data: { count: 1, next: null, results: [{ id: 100, student: 1 }] } })
    await stale; await ui.settle()
    assert.deepEqual(Array.from(vm.students, row => row.student), [99])
    assert.equal(vm.studentsLoading, false)
  } finally { await ui.unmount() }
})

test('teacher roster requests pin the selected academic-year class instance', async () => {
  const ui = await componentHarness({ role: 'teacher' })
  ui.fixture.respond = call => call.path === 'students/filter/' ? { data: [] } : undefined
  const module = await ui.load(new URL('../../src/portals/teachers/api/Students.js', import.meta.url))
  await module.evaluate()
  await module.namespace.default.filter(6, 7, 2027)
  assert.equal(ui.fixture.calls.at(-1).params.class_instance, 2027)
  await ui.unmount()
})

test('external transfer needs no QRSMS destination and submits an explicit departure action', async () => {
  const { ui, vm } = await promotionsPage(21)
  try {
    vm.action = 'TRANSFER_OUT'; vm.note = 'Moving to another school'
    await ui.settle(); vm.toggleAll()
    assert.equal(vm.requiresTarget, false)
    assert.equal(vm.isLeaving, true)
    await vm.run(true); await vm.run(false); await ui.settle()
    const executed = ui.fixture.calls.filter(c => c.path === 'promote/' && !c.body.dry_run)
    assert.equal(executed.length, 1)
    assert.equal(executed[0].body.action, 'TRANSFER_OUT')
    assert.equal(executed[0].body.note, 'Moving to another school')
    assert.equal(Object.hasOwn(executed[0].body, 'target_class_instance'), false)
    assert.equal(vm.result.success.length, 21)
  } finally { await ui.unmount() }
})

test('internal transfer continues to require a destination in the source year', async () => {
  const { ui, vm } = await promotionsPage(21)
  try {
    vm.action = 'TRANSFER'; await ui.settle()
    assert.equal(vm.requiresTarget, true)
    assert.equal(vm.isLeaving, false)
    assert.equal(vm.targetYear, vm.sourceYear)
  } finally { await ui.unmount() }
})

test('reinstatement pins the reviewed departure and preserves its return note', async () => {
  const ui = await componentHarness({ role: 'principal' })
  ui.fixture.respond = call => call.path === 'enrollments/place/' ? { data: { id: 501 } } : undefined
  const module = await ui.load(new URL('../../src/portals/principals/api/Students.js', import.meta.url))
  await module.evaluate()
  await module.namespace.default.reinstate(24, 50, 303, 'Returned to school')
  const body = ui.fixture.calls.at(-1).body
  assert.equal(body.expected_last_enrollment_id, 303)
  assert.equal(body.note, 'Returned to school')
  assert.equal(body.student, 24)
  assert.match(placementIssue({ outcome: 'REVIEW_REQUIRED', placement_status: 'INACTIVE' }), /needs review/)
  await ui.unmount()
})

test('overview shows school and class progress and filters completed or review classes', async () => {
  const {ui,vm} = await promotionsPage(80)
  try {
    vm.overview = {total:100,processed:80,remaining:15,review_total:5,percent:80,
      counts:{PROMOTED:70,REPEATED:5,GRADUATED:2,TRANSFERRED_OUT:2,WITHDRAWN:1},classes:[
        {id:11,label:'Grade 6 A',total:80,processed:65,remaining:15,review:0,percent:81.25},
        {id:12,label:'Grade 6 B',total:15,processed:15,remaining:0,review:0,percent:100},
        {id:13,label:'Grade 7 A',total:5,processed:0,remaining:0,review:5,percent:0}]}
    await ui.settle()
    assert.match(ui.text(ui.root),/80 of 100 source students completed/)
    assert.match(ui.text(ui.root),/Needs Review \(5\)/)
    vm.classFilter = 'COMPLETED'; await ui.settle()
    assert.deepEqual(Array.from(vm.visibleClasses,c=>c.id),[12])
    vm.classFilter = 'REVIEW'; await ui.settle()
    assert.deepEqual(Array.from(vm.visibleClasses,c=>c.id),[13])
    vm.classFilter = 'REMAINING'; await ui.settle()
    assert.deepEqual(Array.from(vm.visibleClasses,c=>c.id),[11])
    await vm.openClass(11); vm.toggleAll(); await ui.settle()
    assert.equal(vm.selectedStudents.length,80)
  } finally { await ui.unmount() }
})

test('source and destination changes ignore stale overview and destination responses', async () => {
  const {ui,vm} = await promotionsPage()
  let release
  const previous = ui.fixture.respond
  ui.fixture.respond = call => call.path === 'transitions/'
    ? Number(call.params.target_year) === 2 ? new Promise(resolve=>{release=resolve}) : {data:{total:9,processed:0,remaining:9,review_total:0,percent:0,counts:{},classes:[]}}
    : previous(call)
  try {
    const stale = vm.loadOverview(); await ui.settle()
    vm.transitionTargetYear = 3; await ui.settle(); await vm.loadOverview()
    release({data:{total:999,counts:{},classes:[]}}); await stale; await ui.settle()
    assert.equal(vm.overview.total,9)
    vm.action = 'TRANSFER'; await ui.settle()
    assert.equal(vm.targetYear,vm.sourceYear)
    assert.equal(vm.transitionTargetYear,3)
  } finally { await ui.unmount() }
})

test('review and completed views keep historical destination separate from current placement', async () => {
  const {ui,vm} = await promotionsPage()
  const previous = ui.fixture.respond
  const rows = [{id:1001,student:1,student_name:'Pupil 1',admission_number:'S1',outcome:'PROMOTED',reason:'Audited destination retained',
    source:{label:'Grade 6 A · 2026'},destination:{label:'Grade 7 A · 2027'},current:{label:'Grade 7 B · 2027'}},
    {id:null,student:2,student_name:'Pupil 2',admission_number:'S2',outcome:'REVIEW',reason:'Missing active enrollment',
      current:null,last_recorded:{label:'Grade 6 A · 2026'}}]
  ui.fixture.respond = call => call.path === 'transitions/' && call.params.detail ? {data:{count:2,next:null,results:rows}} : previous(call)
  try {
    vm.setDetailMode('COMPLETED'); await ui.settle(); await ui.settle()
    assert.equal(vm.detailStudents.length,1)
    assert.match(ui.text(ui.root),/Grade 7 A · 2027/); assert.match(ui.text(ui.root),/Grade 7 B · 2027/)
    vm.showReview(); await ui.settle(); await ui.settle()
    assert.equal(ui.fixture.calls.filter(c=>c.path==='transitions/' && c.params.detail).at(-1).params.source_class,undefined)
    assert.match(ui.text(ui.root),/Last recorded; not an active placement/)
    assert.match(ui.text(ui.root),/No records are repaired here/)
  } finally { await ui.unmount() }
})

test('partial failures can be deliberately reselected without successful IDs', async () => {
  const {ui,vm} = await promotionsPage(51,(call,cohort)=>{
    if (!call.body.dry_run) {cohort.rows=cohort.rows.filter(r=>r.student===51); return {data:{success:call.body.student_ids.filter(id=>id!==51),failed:[{student_id:51,reason:'Concurrent change'}]}}}
  })
  try {
    vm.toggleAll(); await ui.settle(); await vm.run(true); await vm.run(false); await ui.settle()
    vm.selectFailed(); await ui.settle(); await vm.run(true)
    assert.deepEqual(Array.from(vm.reviewedPayload.student_ids),[51])
    assert.equal(vm.result.success.length,50)
  } finally { await ui.unmount() }
})

test('lost response recovers the saved exact receipt without another execution', async () => {
  let saved
  const {ui,vm} = await promotionsPage(51,(call,cohort)=>{
    if (!call.body.dry_run) {
      saved={...call.body,student_ids:[...call.body.student_ids]};cohort.rows=[]
      throw new Error('Lost response after synthetic commit')
    }
  })
  const previous = ui.fixture.respond
  ui.fixture.respond = call => call.path.startsWith('lifecycle-operations/') && call.path !== 'lifecycle-operations/'
    ? {data:{operation_id:saved.operation_id,payload:saved,status:'SUCCEEDED',success:saved.student_ids,failed:[]}} : previous(call)
  try {
    vm.toggleAll(); await ui.settle(); await vm.run(true); await vm.run(false); await ui.settle()
    assert.equal(vm.outcomeUncertain,true)
    assert.equal(vm.pendingOperation.operation_id,saved.operation_id)
    await vm.recoverPending(); await ui.settle()
    assert.equal(vm.outcomeUncertain,false);assert.equal(vm.pendingOperation,null)
    assert.equal(vm.result.success.length,51)
    assert.equal(ui.fixture.calls.filter(c=>c.path==='promote/' && !c.body.dry_run).length,1)
  } finally { await ui.unmount() }
})

test('unknown outcome can only be resubmitted with its original identifier and payload', async () => {
  let first, attempts=0
  const {ui,vm} = await promotionsPage(21,call=>{
    if (!call.body.dry_run) {
      attempts++
      if (attempts===1) {first=call.body;throw new Error('Request interrupted')}
      assert.deepEqual(call.body,first)
      return {data:{operation_id:first.operation_id,payload:first,status:'SUCCEEDED',success:first.student_ids,failed:[]}}
    }
  })
  const previous = ui.fixture.respond
  ui.fixture.respond = call => call.path.startsWith('lifecycle-operations/') && call.path !== 'lifecycle-operations/'
    ? Promise.reject({response:{status:404,data:{detail:'Not found'}}}) : previous(call)
  try {
    vm.toggleAll(); await ui.settle(); await vm.run(true);await vm.run(false)
    await vm.recoverPending()
    assert.match(vm.recoveryMessage,/may still be running/)
    await vm.run(false);assert.equal(attempts,1)
    await vm.resubmitPending();assert.equal(attempts,2)
    assert.equal(vm.result.operation_id,first.operation_id)
  } finally { await ui.unmount() }
})

test('account changes clear displayed results and ignore an old account execution response', async () => {
  let release
  const {ui,vm} = await promotionsPage(21,call=> !call.body.dry_run ? new Promise(resolve=>{release=resolve}) : undefined)
  try {
    vm.toggleAll();await ui.settle();await vm.run(true)
    const running=vm.run(false);await ui.settle()
    ui.auth.user={id:2,school_id:11,role:'principal'};await ui.settle()
    release({data:{success:[1],failed:[]}});await running;await ui.settle()
    assert.equal(vm.result,null);assert.equal(vm.pendingOperation,null)
    assert.equal(vm.outcomeUncertain,false)
  } finally { await ui.unmount() }
})

test('changing a reviewed selection invalidates confirmation instead of silently changing its cohort', async () => {
  const {ui,vm} = await promotionsPage(51)
  try {
    vm.toggleAll();await ui.settle();await vm.run(true)
    assert.equal(vm.reviewedPayload.student_ids.length,51)
    vm.selectedStudents=vm.selectedStudents.slice(1);await ui.settle()
    assert.equal(vm.reviewedPayload,null);assert.equal(vm.previewed,null)
    await vm.run(false)
    assert.equal(ui.fixture.calls.filter(c=>c.path==='promote/' && !c.body.dry_run).length,0)
  } finally { await ui.unmount() }
})

test('a destination changed since catalog loading cannot become a misleading confirmed preview', async () => {
  const {ui,vm}=await promotionsPage(21,call=>call.body.dry_run?{data:{dry_run:true,success:call.body.student_ids,failed:[],preview:[],target_identity:{academic_year:3,class_level:8,stream:3}}}:undefined)
  try {
    vm.toggleAll();await ui.settle();await vm.run(true)
    assert.equal(vm.previewed,null);assert.equal(vm.reviewedPayload,null);assert.equal(vm.targetClass,'')
    assert.match(vm.pageError,/destination changed since the class list/)
    await vm.run(false)
    assert.equal(ui.fixture.calls.filter(c=>c.path==='promote/'&&!c.body.dry_run).length,0)
  } finally {await ui.unmount()}
})

test('returning after official-year activation opens the latest available transition without browser cache',async()=>{
  const {ui,vm}=await promotionsPage(21,null,2)
  try {
    assert.equal(vm.sourceYear,1);assert.equal(vm.transitionTargetYear,2)
    assert.equal(vm.academicYears.find(y=>y.is_current).id,2)
    assert.ok(vm.overview)
    assert.equal(ui.fixture.calls.some(c=>c.path==='academic-years/'&&c.method!=='get'),false)
  } finally {await ui.unmount()}
})

test('a definitive first-request validation error clears confirmation and refreshes destination choices', async () => {
  const {ui,vm}=await promotionsPage(21,call=>!call.body.dry_run?Promise.reject({response:{status:400,data:{detail:'Destination changed after preview.'}}}):undefined)
  try {
    vm.toggleAll();await ui.settle();await vm.run(true);await vm.run(false)
    assert.equal(vm.previewed,null);assert.equal(vm.reviewedPayload,null);assert.equal(vm.pendingOperation,null)
    assert.equal(vm.outcomeUncertain,false);assert.equal(vm.targetClass,'')
    assert.match(vm.pageError,/Destination changed after preview/)
  } finally {await ui.unmount()}
})

test('a rejected recovery resubmission retains the earlier unknown outcome and original identifier', async () => {
  let attempts=0
  const {ui,vm}=await promotionsPage(21,call=>{
    if(!call.body.dry_run){attempts++;return attempts===1?Promise.reject(new Error('Lost response')):Promise.reject({response:{status:403,data:{detail:'Access changed'}}})}
  })
  try {
    vm.toggleAll();await ui.settle();await vm.run(true);await vm.run(false)
    const id=vm.pendingOperation.operation_id
    await vm.resubmitPending()
    assert.equal(vm.outcomeUncertain,true);assert.equal(vm.pendingOperation.operation_id,id)
    assert.match(vm.recoveryMessage,/earlier outcome remains unconfirmed/)
  } finally {await ui.unmount()}
})

test('recorded Django detail contract uses permanent students across nullable enrollment IDs and pages',async()=>{
  const ui=await componentHarness({role:'principal'})
  const rows=transitionContract.results.slice(0,3)
  assert.equal(rows.filter(r=>r.id===null).length,2)
  ui.fixture.respond=call=>{
    assert.equal(call.path,'transitions/');assert.equal(call.params.detail,true)
    const start=(call.params.page-1)*2
    return{status:200,data:{count:rows.length,next:start+2<rows.length?'?page=2':null,results:rows.slice(start,start+2)}}
  }
  try{
    const module=await ui.load(new URL('../../src/portals/principals/api/promotions.js',import.meta.url));await module.evaluate()
    const loaded=await module.namespace.fetchTransitionStudents({source_year:3,target_year:5,source_class:26,outcome:'ALL'},2)
    assert.equal(loaded.length,3);assert.equal(new Set(loaded.map(r=>r.student)).size,3)
    assert.equal(loaded.filter(r=>r.id===null).length,2)
    assert.deepEqual(ui.fixture.calls.map(c=>c.params.page),[1,2])
    assert.ok(ui.fixture.calls.every(c=>c.params.source_class===26&&c.params.source_year===3&&c.params.target_year===5))
  }finally{await ui.unmount()}
})

test('transition paging retains 121 historical rows but rejects duplicated or absent Student identity',async()=>{
  const rows=Array.from({length:121},(_,i)=>({...transitionContract.results[1],id:null,student:2000+i}))
  const client={get:async(path,{params})=>{
    const start=(params.page-1)*50
    return{status:200,data:{count:121,next:start+50<121?'?page=next':null,results:rows.slice(start,start+50)}}
  }}
  const loaded=await fetchAllPages(client,'/transitions/',{},50,'student')
  assert.equal(loaded.length,121);assert.equal(new Set(loaded.map(r=>r.student)).size,121)
  await assert.rejects(fetchAllPages({get:async()=>({status:200,data:{count:2,next:null,results:[rows[0],rows[0]]}})},'/transitions/',{},100,'student'),e=>e.code==='pagination_duplicate_identity'&&e.httpStatus===200)
  await assert.rejects(fetchAllPages({get:async()=>({status:200,data:{count:1,next:null,results:[{id:null}]}})},'/transitions/',{},100,'student'),e=>e.code==='pagination_missing_identity')
})

function outcomeRows(){
  const copy=row=>JSON.parse(JSON.stringify(row))
  const promoted={...copy(transitionContract.results[0]),student:2,id:2002,outcome:'PROMOTED'}
  const review={...copy(transitionContract.results[1]),student:4,id:null,outcome:'REVIEW'}
  // Missing historical optional fields are legitimate display fallbacks.
  delete review.destination;delete review.current;review.last_recorded=null
  const remaining={...copy(promoted),student:1,id:1000,outcome:'REMAINING',destination:null,eligible:true}
  const graduated={...copy(promoted),student:3,id:null,outcome:'GRADUATED',current:null,destination:null,placement_status:'INACTIVE'}
  return[remaining,promoted,graduated,review]
}

test('all four class filters and school review distinguish remaining, completed and missing placements',async()=>{
  const {ui,vm}=await promotionsPage(1),rows=outcomeRows()
  const previous=ui.fixture.respond
  ui.fixture.respond=call=>{
    if(call.path==='transitions/'&&call.params.detail){
      const result=call.params.outcome==='REVIEW_ALL'?[rows[3],{...rows[3],student:5,source:null,source_class:null}]:call.params.outcome==='REVIEW'?[rows[3]]:rows
      return{status:200,data:{count:result.length,next:null,results:result}}
    }
    return previous(call)
  }
  try{
    assert.equal(vm.students.length,1)
    for(const [mode,count]of[['ALL',4],['COMPLETED',2],['REVIEW',1],['REVIEW_ALL',2]]){
      vm.setDetailMode(mode);await ui.settle();await ui.settle()
      assert.equal(vm.detailStudents.length,count);assert.equal(vm.detailsError,'');assert.equal(vm.detailsLoaded,true)
      assert.equal(ui.text(ui.root).includes('No students match this view.'),false)
    }
    const calls=ui.fixture.calls.filter(c=>c.path==='transitions/'&&c.params.detail)
    assert.deepEqual(calls.map(c=>c.params.outcome),['ALL','ALL','REVIEW','REVIEW_ALL'])
    assert.ok(calls.slice(0,3).every(c=>c.params.source_class===11));assert.equal(calls[3].params.source_class,undefined)
  }finally{await ui.unmount()}
})

test('fully completed departed classes load despite every current enrollment being null',async()=>{
  const {ui,vm}=await promotionsPage(0)
  const rows=[{...outcomeRows()[2],student:10},{...outcomeRows()[2],student:11}]
  const previous=ui.fixture.respond
  ui.fixture.respond=call=>call.path==='transitions/'&&call.params.detail
    ?{status:200,data:{count:call.params.outcome==='REVIEW'?0:2,next:null,results:call.params.outcome==='REVIEW'?[]:rows}}
    :previous(call)
  try{
    vm.setDetailMode('COMPLETED');await ui.settle();await ui.settle()
    assert.equal(vm.detailStudents.length,2);assert.equal(vm.detailsError,'')
    vm.setDetailMode('REVIEW');await ui.settle();await ui.settle()
    assert.equal(vm.detailsLoaded,true);assert.equal(vm.detailStudents.length,0)
    assert.match(ui.text(ui.root),/No students match this view/)
  }finally{await ui.unmount()}
})

test('detail loading, failure and successful empty states cannot masquerade as each other',async()=>{
  const {ui,vm}=await promotionsPage(1)
  let rejectRequest
  const previous=ui.fixture.respond
  ui.fixture.respond=call=>call.path==='transitions/'&&call.params.detail
    ?new Promise((resolve,reject)=>{rejectRequest=reject}):previous(call)
  try{
    vm.setDetailMode('ALL');await ui.settle()
    assert.equal(vm.detailsLoading,true);assert.equal(vm.detailsLoaded,false)
    assert.match(ui.text(ui.root),/Loading student outcomes/)
    assert.equal(ui.text(ui.root).includes('No students match this view.'),false)
    rejectRequest({response:{status:500,data:{detail:'private raw server exception'}}});await ui.settle()
    assert.ok(vm.detailsError);assert.equal(vm.detailsLoaded,false)
    assert.equal(ui.text(ui.root).includes('No students match this view.'),false)
    assert.equal(ui.text(ui.root).includes('private raw server exception'),false)
    ui.fixture.respond=call=>call.path==='transitions/'&&call.params.detail?{status:200,data:{count:0,next:null,results:[]}}:previous(call)
    await vm.loadDetails();await ui.settle()
    assert.equal(vm.detailsLoaded,true);assert.equal(vm.detailsError,'')
    assert.match(ui.text(ui.root),/No students match this view/)
  }finally{await ui.unmount()}
})

test('changing class invalidates an older detail response and its pending errors',async()=>{
  const {ui,vm}=await promotionsPage(1)
  let releaseOld
  const previous=ui.fixture.respond
  ui.fixture.respond=call=>{
    if(call.path==='transitions/'&&call.params.detail){
      if(call.params.source_class===11)return new Promise(resolve=>{releaseOld=resolve})
      return{status:200,data:{count:1,next:null,results:[{...outcomeRows()[1],student:99,id:9099}]}}
    }
    return previous(call)
  }
  try{
    vm.setDetailMode('ALL');await ui.settle()
    await vm.openClass(12);vm.setDetailMode('ALL');await ui.settle()
    releaseOld({status:200,data:{count:1,next:null,results:[outcomeRows()[1]]}});await ui.settle()
    assert.deepEqual(Array.from(vm.detailStudents,r=>r.student),[99]);assert.equal(vm.detailsError,'')
  }finally{await ui.unmount()}
})

test('changing source years clears detail state even when the destination year stays the same',async()=>{
  const {ui,vm}=await promotionsPage(1)
  let releaseOld
  const previous=ui.fixture.respond
  ui.fixture.respond=call=>call.path==='transitions/'&&call.params.detail?new Promise(resolve=>{releaseOld=resolve}):previous(call)
  try{
    vm.setDetailMode('ALL');await ui.settle()
    vm.academicYears.push({id:3,year:'2025',start_date:'2025-01-01'})
    vm.sourceYear=3;await ui.settle();await ui.settle()
    assert.equal(vm.transitionTargetYear,2)
    releaseOld({status:200,data:{count:1,next:null,results:[outcomeRows()[1]]}});await ui.settle()
    assert.equal(vm.detailMode,'REMAINING');assert.equal(vm.detailsLoaded,false);assert.equal(vm.detailStudents.length,0)
  }finally{await ui.unmount()}
})
