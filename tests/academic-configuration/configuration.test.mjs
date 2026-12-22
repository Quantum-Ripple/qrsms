import test from 'node:test'
import assert from 'node:assert/strict'
import { createPinia, defineStore, setActivePinia } from 'pinia'
import * as Vue from 'vue'
import { componentHarness } from '../chat/component-harness.mjs'

const catalog = (year=1,term=11) => ({ current_year_id:year,current_term_id:term,
  official_period:{year_id:year,term_id:term,version:`v-${year}-${term}`,status:term?'configured':'year_only'},years:[
    {id:2,year:'2027',start_date:'2027-01-01',end_date:'2027-12-31',terms:[{id:21,name:'Future semester'}]},
    {id:1,year:'2026',start_date:'2026-01-01',end_date:'2026-12-31',terms:[{id:11,name:'Term 1'},{id:12,name:'Term 2'}]},
  ]})
async function harness() {
  setActivePinia(createPinia())
  const ui=await componentHarness({role:'principal',moduleMocks:{pinia:{defineStore}}})
  const mod=await ui.load(new URL('../../src/stores/academicContextStore.js',import.meta.url));await mod.evaluate()
  const ctx=mod.namespace.useAcademicContextStore()
  ui.fixture.respond=call=>call.path==='academic-context/'?{data:catalog()}:undefined
  return {ui,ctx}
}

test('academic catalog initialization deduplicates and remains fresh',async()=>{
  const {ui,ctx}=await harness()
  await Promise.all([ctx.init(),ctx.init(),ctx.init()]);await ctx.init()
  assert.equal(ui.fixture.calls.filter(c=>c.path==='academic-context/').length,1)
  assert.equal(ctx.currentTermId,11)
  await ui.unmount()
})
test('official change preserves historical viewing; unresolved official term never guesses last term',async()=>{
  const {ui,ctx}=await harness();await ctx.init()
  ctx.setYear(2);ctx.setTerm(21)
  ui.fixture.respond=()=>({data:catalog(1,null)})
  await ctx.init({force:true})
  assert.equal(ctx.selectedYearId,2);assert.equal(ctx.selectedTermId,21)
  ctx.resetToCurrent();assert.equal(ctx.selectedTermId,null)
  assert.match(ctx.officialLabel,/No current term/)
  await ui.unmount()
})
test('a removed viewed term is disclosed and arbitrary stale official state is not accepted',async()=>{
  const {ui,ctx}=await harness();await ctx.init();ctx.setTerm(12)
  const changed=catalog(1,null);changed.years[1].terms=changed.years[1].terms.filter(t=>t.id!==12)
  ui.fixture.respond=()=>({data:changed});await ctx.init({force:true})
  assert.equal(ctx.selectedTermId,null);assert.match(ctx.selectionNotice,/unavailable/)
  await ui.unmount()
})
test('account switch hides old catalogs immediately and ignores old pending responses',async()=>{
  const {ui,ctx}=await harness();let finish
  ui.fixture.respond=()=>new Promise(resolve=>{finish=resolve})
  const pending=ctx.init()
  ui.auth.user={id:2,school_id:20,role:'principal'}
  assert.deepEqual([...ctx.availableYears],[])
  ui.fixture.respond=()=>({data:{...catalog(2,21),years:[catalog().years[0]]}})
  await ctx.init();finish({data:catalog()});await pending
  assert.equal(ctx.currentYearId,2);assert.equal(ctx.availableYears.length,1)
  await ui.unmount()
})
test('forced refresh wins over an older request and failures remain distinct from empty data',async()=>{
  const {ui,ctx}=await harness();let finish
  ui.fixture.respond=()=>new Promise(resolve=>{finish=resolve})
  const old=ctx.init();ui.fixture.respond=()=>({data:catalog(2,21)});await ctx.init({force:true})
  finish({data:catalog()});await old;assert.equal(ctx.currentYearId,2)
  ui.fixture.respond=()=>Promise.reject(Error('Synthetic outage'))
  await assert.rejects(ctx.init({force:true}));assert.ok(ctx.error);assert.ok(ctx.loaded);assert.equal(ctx.currentYearId,2)
  await ui.unmount()
})
test('term API follows bounded pages beyond twenty rows',async()=>{
  const {ui}=await harness()
  ui.fixture.respond=call=>{const page=Number(call.params.page);return {data:{count:27,next:page===1?'?page=2':null,results:Array.from({length:page===1?20:7},(_,i)=>({id:(page-1)*20+i+1}))}}}
  const mod=await ui.load(new URL('../../src/portals/principals/api/term.js',import.meta.url));await mod.evaluate()
  assert.equal((await mod.namespace.listTerms()).length,27)
  await ui.unmount()
})
test('date editor reviews dependencies before sending a confirmed correction',async()=>{
  const {ui,ctx}=await harness();await ctx.init()
  ui.fixture.respond=call=>call.path.endsWith('date-review/')?{data:{usage:{'finance.Invoice.term':{count:12}},warnings:['Reporting dates change.'],review_token:'reviewed'}}:
    call.method==='patch'?{data:{id:11,...call.body}}:call.path==='academic-context/'?{data:catalog()}:undefined
  const mod=await ui.load(new URL('../../src/portals/principals/components/configuration/ConfigurationEditor.vue',import.meta.url));await mod.evaluate()
  ui.mount({render:()=>Vue.h(mod.namespace.default,{record:{kind:'terms',id:11,yearId:1,yearLabel:'2026',original:{id:11,name:'Term 1',start_date:'2026-01-01',end_date:'2026-03-01'}},scope:'test'})})
  await ui.settle()
  ui.all(n=>n.type==='input'&&n.props.id==='configuration-end')[0].props['onUpdate:modelValue']('2026-03-02');await ui.settle()
  await ui.all(n=>n.type==='form')[0].props.onSubmit({preventDefault(){}});await ui.settle()
  assert.equal(ui.fixture.calls.filter(c=>c.method==='patch').length,0)
  assert.match(ui.text(ui.root),/Review date change/)
  ui.all(n=>n.type==='input'&&n.props.type==='checkbox')[0].props['onUpdate:modelValue'](true);await ui.settle()
  await ui.all(n=>n.type==='form')[0].props.onSubmit({preventDefault(){}})
  const request=ui.fixture.calls.find(c=>c.method==='patch')
  assert.deepEqual(request.body,{end_date:'2026-03-02',review_token:'reviewed',confirm_date_change:true})
  await ui.unmount()
})
test('official-period dialog resets term on year change and sends explicit no-term with reviewed version',async()=>{
  const {ui,ctx}=await harness();await ctx.init()
  let submitted
  ui.fixture.respond=call=>{if(call.path==='academic-period/'){submitted=call.body;return {data:{year_id:2,term_id:null,status:'year_only',version:'next'}}}}
  const mod=await ui.load(new URL('../../src/portals/principals/components/configuration/OfficialPeriodDialog.vue',import.meta.url));await mod.evaluate()
  ui.mount({render:()=>Vue.h(mod.namespace.default,{open:true,scope:'test'})});await ui.settle()
  const year=ui.all(n=>n.type==='select'&&n.props.id==='official-year')[0]
  year.props['onUpdate:modelValue'](2);year.props.onChange();await ui.settle()
  assert.equal(typeof ui.all(n=>n.type==='select'&&n.props.id==='official-term')[0].props['onUpdate:modelValue'],'function')
  ui.all(n=>n.type==='input'&&n.props.type==='checkbox')[0].props['onUpdate:modelValue'](true);await ui.settle()
  await ui.all(n=>n.type==='form')[0].props.onSubmit({preventDefault(){}})
  assert.deepEqual(submitted,{academic_year:2,term:null,expected_version:'v-1-11'})
  await ui.unmount()
})

test('unresolved finance overview shows the server explanation instead of zero balances',async()=>{
  const {ui}=await harness()
  ui.fixture.respond=()=>Promise.reject({response:{status:400,data:{detail:'No valid academic term is configured. Select a term explicitly.'}}})
  const mod=await ui.load(new URL('../../src/portals/finance/components/dashboard/Overview.vue',import.meta.url));await mod.evaluate()
  ui.mount({render:()=>Vue.h(mod.namespace.default,{termId:''})});await ui.settle();await ui.settle()
  assert.match(ui.text(ui.root),/Select a term explicitly/)
  assert.doesNotMatch(ui.text(ui.root),/Ksh\./)
  await ui.unmount()
})

test('grade stream controls enable when idle and block duplicate submissions while saving',async()=>{
  setActivePinia(createPinia())
  const ui=await componentHarness({role:'principal',moduleMocks:{
    '@tanstack/vue-query':{
      useQuery:()=>({data:Vue.ref([{id:4,name:'Grade 9',streams:[]}]),isPending:Vue.ref(false),isError:Vue.ref(false),refetch:async()=>{}}),
      useQueryClient:()=>({invalidateQueries:async()=>{}}),
    },
    '@/stores/academicContextStore':{academicIdentity:()=> 'principal-1-school-1'},
  }})
  let finish
  ui.fixture.respond=call=>call.path==='streams/'?new Promise(resolve=>{finish=resolve}):undefined
  const mod=await ui.load(new URL('../../src/portals/principals/components/configuration/GradesStreamsPanel.vue',import.meta.url));await mod.evaluate()
  ui.mount({render:()=>Vue.h(mod.namespace.default)});await ui.settle()
  const input=()=>ui.all(n=>n.type==='input'&&n.props.id==='stream-4')[0]
  assert.equal(input().props.disabled,false)
  input().props['onUpdate:modelValue']('East');await ui.settle()
  const form=ui.all(n=>n.type==='form')[0]
  const pending=form.props.onSubmit({preventDefault(){}});await ui.settle()
  assert.equal(input().props.disabled,true)
  await form.props.onSubmit({preventDefault(){}})
  assert.equal(ui.fixture.calls.filter(c=>c.path==='streams/').length,1)
  finish({data:{id:5,name:'East'}});await pending;await ui.settle()
  assert.equal(input().props.disabled,false)
  await ui.unmount()
})
