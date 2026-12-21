// Actual SFCs and composable with controlled HTTP. Layout is reviewed separately in Chromium.
import test from 'node:test'
import assert from 'node:assert/strict'
import { h, reactive } from 'vue'
import * as vueRouter from 'vue-router'
import * as charts from 'chart.js'
import { componentHarness } from '../chat/component-harness.mjs'

const row=id=>({school_id:id,school_name:`Synthetic school ${id}`,role:'director',capability:'director',group:null})
const metrics={learners:12,employment:3,receipts:'100.25',expenditure:'25.00',invoice_balance:'250.00',credit_held:'5.00',payroll_net:'80.00',payroll_settled:'30.00',payroll_outstanding:'50.00',payroll_cash:'30.00',payroll_runs:1,present:2,attendance_records:3,attendance_rate:'66.67',released_exams:1,term:{invoiced:'200.00',applied:'100.00',outstanding:'100.00',rate:'50.00'}}
const period={term_id:7,name:'Term 1',year:'2026',start_date:'2026-01-01',end_date:'2026-04-30',source:'official'}
export const reportFixture=(ids=[10,20])=>({generated_at:'2026-12-21T10:00:00Z',definition_version:'1',period:{from:'2026-12-01',to:'2026-12-21',salary_year:2026,salary_month:12},totals:{...metrics},comparability:{term:true,reason:''},definitions:{receipts:{label:'Payments received',basis:'Posted payments, counted once.'}},trend:[{month:'2026-12',receipts:'100.25',expenditure:'25.00'}],expenses:[{category:'Utilities',amount:'25.00'}],schools:ids.map(id=>({...row(id),metrics:structuredClone(metrics),period:{...period},expenses:[{category:'Utilities',amount:'25.00'}],academic:null,membership:[{year_id:id,year:'2026',start_date:'2026-01-01',end_date:'2026-12-31',learners:12}]}))})
async function renderReport({ids=[10,20],section='overview',reporting=true,transform=v=>v,hold=null,catalogPeriods=false,catalogTerms=()=>[],capability='director'}={}){
  const rows=ids.map(row),visits=[],context=reactive({oversightAssignments:rows,assignments:rows,features:{institutional_reporting:reporting},selected:rows[0],switching:false,enterWorkspace:async(...args)=>{visits.push(args);return true}})
  const ui=await componentHarness({role:capability,moduleMocks:{'@/stores/schoolContextStore':{useSchoolContextStore:()=>context},'vue-router':{...vueRouter,useRouter:()=>({push:async()=>{}})},'chart.js':charts}})
  const value=transform(reportFixture(ids)),props=reactive({capability,section})
  ui.fixture.respond=call=>call.path==='institutional/catalog/'?{data:{schools:rows.map(s=>({...s,...(catalogPeriods?{period}:{}),terms:catalogTerms(s.school_id)}))}}:call.path==='institutional/report/'?(hold?hold(call):{data:value}):undefined
  const mod=await ui.load(new URL('../../src/institutional/InstitutionalReport.vue',import.meta.url));await mod.evaluate();ui.mount({render:()=>h(mod.namespace.default,props)});await ui.settle();await ui.settle();return{ui,context,value,props,visits}
}
const click=async(ui,label)=>{assert.ok(ui.button(label),label);await ui.button(label).props.onClick();await ui.settle()}

test('executive overview prioritizes useful numbers and keeps setup closed',async()=>{
  const{ui}=await renderReport({ids:[10]});try{assert.match(ui.text(ui.root),/Payments received/);assert.match(ui.text(ui.root),/Term collection/);assert.match(ui.text(ui.root),/How your schools are doing/);assert.doesNotMatch(ui.text(ui.root),/Posted payments in the selected dates|The numbers that matter/);assert.equal(ui.all(n=>n.type==='form').length,0);await click(ui,'Change view');assert.equal(ui.all(n=>n.type==='fieldset').length,0)}finally{await ui.unmount()}
})
test('finance preserves exact decimal strings and separates collections, spending and salary cohorts',async()=>{
  const{ui}=await renderReport({section:'finance',transform:r=>{r.schools[0].metrics.receipts='9007199254740993.25';return r}});try{assert.match(ui.text(ui.root),/9,007,199,254,740,993.25/);assert.match(ui.text(ui.root),/Payments toward term fees/);await click(ui,'Spending');assert.match(ui.text(ui.root),/Utilities/);assert.match(ui.text(ui.root),/already included once/);await click(ui,'Payroll');assert.match(ui.text(ui.root),/December 2026/);assert.match(ui.text(ui.root),/Salaries outstanding/);assert.match(ui.text(ui.root),/regardless of the date paid/)}finally{await ui.unmount()}
})
test('incompatible terms suppress combined totals while retaining school contributions',async()=>{
  const{ui}=await renderReport({section:'finance',transform:r=>{r.comparability.term=false;r.totals.term={invoiced:null,applied:null,outstanding:null,rate:null};return r}});try{assert.match(ui.text(ui.root),/combined term total is unavailable/);assert.match(ui.text(ui.root),/Synthetic school 10/);assert.match(ui.text(ui.root),/Unavailable/);assert.equal(ui.all(n=>n.type==='tfoot').length,1)}finally{await ui.unmount()}
})
test('academics shows unavailable released results and missing attendance honestly',async()=>{
  const{ui}=await renderReport({section:'academics',transform:r=>{r.schools[0].metrics.attendance_rate=null;r.schools[0].membership=[];return r}});try{assert.match(ui.text(ui.root),/No released results for this term/);assert.match(ui.text(ui.root),/not absences/);assert.match(ui.text(ui.root),/No retained placement history/);assert.match(ui.text(ui.root),/Unavailable/);assert.equal(ui.fixture.calls.find(c=>c.path==='institutional/report/').params.include,'academics')}finally{await ui.unmount()}
})
test('authoritative compatible terms supply default cash dates independently of salary month',async()=>{
  const{ui}=await renderReport({catalogPeriods:true});try{const c=ui.fixture.calls.find(c=>c.path==='institutional/report/');assert.equal(c.params.from,period.start_date);assert.equal(c.params.to,period.end_date);assert.equal(c.params.schools,'10,20');assert.equal(c.params.capability,'director');assert.equal(c.params.terms,'{}');assert.match(String(c.params.salary_year),/^\d{4}$/);assert.ok(Number(c.params.salary_month)>0)}finally{await ui.unmount()}
})
test('missing term metadata defaults to the current month',async()=>{
  const{ui}=await renderReport();try{const c=ui.fixture.calls.find(c=>c.path==='institutional/report/');assert.match(c.params.from,/^\d{4}-\d{2}-01$/)}finally{await ui.unmount()}
})
test('reporting gate off retains Manage school without institutional requests',async()=>{
  const{ui,visits}=await renderReport({reporting:false,ids:[10]});try{assert.match(ui.text(ui.root),/awaiting platform activation/);assert.equal(ui.fixture.calls.length,0);const b=ui.all(n=>n.type==='button'&&ui.text(n).includes('Manage school'))[0];await b.props.onClick();assert.deepEqual(visits,[['principal',10]])}finally{await ui.unmount()}
})
test('shared Principal report keeps its capability and purpose-based export',async()=>{
  const{ui}=await renderReport({section:'reports',capability:'principal'});try{assert.equal(ui.fixture.calls.find(c=>c.path==='institutional/report/').params.capability,'principal');const b=ui.all(n=>n.type==='button'&&ui.text(n).includes('Academic report'))[0];await b.props.onClick();await ui.settle();assert.match(ui.text(ui.root),/No released grade results available/);await click(ui,'Download academic CSV ↓');assert.equal(ui.fixture.calls.at(-1).params.purpose,'academic');assert.equal(ui.fixture.calls.at(-1).params.capability,'principal')}finally{await ui.unmount()}
})
test('moving from overview to academics fetches released summaries without losing the selected scope',async()=>{
  const{ui,props}=await renderReport({transform:r=>{for(const s of r.schools)delete s.academic;return r}});try{props.section='academics';await ui.settle();await ui.settle();const calls=ui.fixture.calls.filter(c=>c.path==='institutional/report/');assert.equal(calls.length,2);assert.equal(calls[1].params.include,'academics');assert.equal(calls[1].params.schools,'10,20')}finally{await ui.unmount()}
})
test('unmounted reporting views discard late responses',async()=>{
  let resolve;const pending=new Promise(r=>resolve=r);const{ui}=await renderReport({hold:()=>pending});await ui.unmount();resolve({data:reportFixture()});await ui.settle();assert.equal(ui.root.children.length,0)
})
test('selected term-date preset uses the explicit terms for each school',async()=>{
  const{ui}=await renderReport({catalogPeriods:true,catalogTerms:id=>[{id:id+7,name:'Term 1',year:'2025',start_date:'2025-01-01',end_date:'2025-04-30'}]})
  try{
    await click(ui,'Change view')
    const selectors=ui.all(n=>n.type==='select'&&ui.text(n).includes('Current configured term'))
    selectors[0].props['onUpdate:modelValue'](17);selectors[1].props['onUpdate:modelValue'](27);await ui.settle()
    const preset=ui.all(n=>n.type==='select'&&ui.text(n).includes('Custom dates'))[0]
    preset.props.onChange({target:{value:'term'}});await ui.settle()
    await ui.all(n=>n.type==='form')[0].props.onSubmit({preventDefault(){}});await ui.settle()
    const call=ui.fixture.calls.filter(c=>c.path==='institutional/report/').at(-1)
    assert.equal(call.params.from,'2025-01-01');assert.equal(call.params.to,'2025-04-30');assert.deepEqual(JSON.parse(call.params.terms),{'10':17,'20':27})
  }finally{await ui.unmount()}
})
test('entering academics during a pending overview read cannot hide available released data',async()=>{
  let resolve;const first=new Promise(r=>resolve=r)
  const value=reportFixture();for(const s of value.schools)delete s.academic
  const released=reportFixture();released.schools[0].academic={exam_id:1,exam_name:'Released synthetic assessment',start_date:'2026-11-16',placement_issues:0,grades:[]}
  const{ui,props}=await renderReport({hold:call=>call.params.include==='academics'?{data:released}:first})
  try{
    props.section='academics';await ui.settle();await ui.settle()
    assert.match(ui.text(ui.root),/Released exam performance/)
    resolve({data:value});await ui.settle()
    assert.match(ui.text(ui.root),/Released synthetic assessment/)
    assert.equal(ui.fixture.calls.filter(c=>c.path==='institutional/report/').length,2)
    assert.equal(ui.all(n=>n.props.role==='status'&&ui.text(n).includes('Loading school reports')).length,0)
  }finally{resolve({data:value});await ui.unmount()}
})
