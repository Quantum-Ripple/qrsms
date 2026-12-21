// Actual Vue + Axios + Django endpoint + existing read-only school data.
// No intercepted/synthetic backend responses; the bridge forces an existing
// principal for diagnostic authentication and rejects all write methods.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {launchBrowser} from '../responsive/browser.js'
const before=process.argv.includes('--before')
const base='http://127.0.0.1:5175'
const output='tests/lifecycle/artifacts/detail-contract'
await mkdir(output,{recursive:true})
const browser=await launchBrowser(),requests=[],warnings=[]
try{
  await browser.command('Network.enable')
  browser.on('Network.responseReceived',({response})=>{
    if(response.url.startsWith('http://127.0.0.1:8767/'))requests.push({url:response.url,status:response.status})
  })
  browser.on('Runtime.consoleAPICalled',event=>{
    if(event.type==='warning'&&event.args[0]?.value==='[Promotions] Detail loading failed')warnings.push(event.args.map(arg=>arg.value||arg.description))
  })
  async function waitFor(expression){for(let i=0;i<150;i++){if(await browser.evaluate(expression))return;await new Promise(r=>setTimeout(r,100))}throw new Error(`Timed out: ${expression}`)}
  async function click(text){await browser.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(text)});if(!b)throw Error('Missing detail filter');b.click()})()`)}
  await browser.command('Page.navigate',{url:base+'/tests/lifecycle/promotions-readonly.html'})
  await waitFor('!!window.__promotionsReadonly?.vm?.overview')
  const context=await browser.evaluate('window.__promotionsReadonly.context')
  const overview=await browser.evaluate(`(()=>{const s=window.__promotionsReadonly.vm.overview;return{total:s.total,processed:s.processed,remaining:s.remaining,review:s.review,percent:s.percent,class:JSON.parse(JSON.stringify(s.classes.find(c=>c.id===${context.source_class})))}})()`)
  assert.deepEqual([overview.total,overview.processed,overview.remaining,overview.review,overview.percent],[250,197,0,53,78.8])
  assert.deepEqual([overview.class.total,overview.class.processed,overview.class.remaining,overview.class.review],[30,23,0,7])
  await browser.evaluate(`(()=>{const row=[...document.querySelectorAll('[aria-label="Class transition progress"] tbody tr')].find(r=>r.textContent.includes('Grade 7 West'));row.querySelector('button').click()})()`)
  await waitFor(`window.__promotionsReadonly.vm.sourceClass===${context.source_class}&&!window.__promotionsReadonly.vm.studentsLoading`)
  assert.equal(await browser.evaluate('window.__promotionsReadonly.vm.students.length'),0)
  const views={remaining:{rows:0}}
  for(const [label,key,expected] of [['All source students','all',30],['Completed students','completed',23],['Class review','class_review',7],['Needs Review (53)','school_review',53]]){
    await click(label)
    await waitFor('!window.__promotionsReadonly.vm.detailsLoading')
    const view=await browser.evaluate(`(()=>{const v=window.__promotionsReadonly.vm;return{rows:v.detailStudents.length,error:v.detailsError,emptyMessage:document.body.innerText.includes('No students match this view.'),uniqueStudents:new Set(v.detailStudents.map(s=>s.student)).size}})()`)
    views[key]=view
    if(before){assert.ok(view.error);assert.equal(view.rows,0);assert.equal(view.emptyMessage,true)}
    else{assert.equal(view.error,'');assert.equal(view.rows,expected);assert.equal(view.uniqueStudents,expected);assert.equal(view.emptyMessage,false)}
  }
  if(before){
    views.loader_error=await browser.evaluate(`(async()=>{const p=window.__promotionsReadonly,c=p.context;try{await p.fetchTransitionStudents({source_year:c.source_year,target_year:c.target_year,source_class:c.source_class,outcome:'ALL'});return null}catch(e){return{name:e.name,message:e.message,hasHttpErrorResponse:!!e.response}}})()`)
    assert.match(views.loader_error.message,/list changed while loading/)
    assert.equal(views.loader_error.hasHttpErrorResponse,false)
  }
  if(!before){
    const paged=await browser.evaluate(`(async()=>{const p=window.__promotionsReadonly,c=p.context;
      const rows=await p.fetchTransitionStudents({source_year:c.source_year,target_year:c.target_year,source_class:c.source_class,outcome:'ALL'},10);
      const review=await p.fetchTransitionStudents({source_year:c.source_year,target_year:c.target_year,outcome:'REVIEW_ALL'},10);
      return{classRows:rows.length,classUnique:new Set(rows.map(r=>r.student)).size,reviewRows:review.length,reviewUnique:new Set(review.map(r=>r.student)).size}})()`)
    assert.deepEqual(paged,{classRows:30,classUnique:30,reviewRows:53,reviewUnique:53})
    views.forced_pagination=paged
    // Real transport failure, then recovery from the real endpoint, not a fake
    // backend payload. It must not be presented as a successful empty list.
    await browser.command('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    await click('Completed students');await waitFor('!window.__promotionsReadonly.vm.detailsLoading')
    views.failed_transport=await browser.evaluate(`({error:window.__promotionsReadonly.vm.detailsError,emptyMessage:document.body.innerText.includes('No students match this view.')})`)
    assert.ok(views.failed_transport.error);assert.equal(views.failed_transport.emptyMessage,false)
    await browser.command('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1})
    await click('Refresh student details');await waitFor('!window.__promotionsReadonly.vm.detailsLoading')
    assert.equal(await browser.evaluate('window.__promotionsReadonly.vm.detailStudents.length'),23)
    const fullClass=await browser.evaluate(`(()=>{const c=window.__promotionsReadonly.vm.overview.classes.find(c=>c.total>0&&c.processed===c.total);return{id:c.id,total:c.total}})()`)
    await browser.evaluate(`window.__promotionsReadonly.vm.openClass(${fullClass.id})`)
    await waitFor('!window.__promotionsReadonly.vm.studentsLoading')
    await click('Completed students');await waitFor('!window.__promotionsReadonly.vm.detailsLoading')
    assert.equal(await browser.evaluate('window.__promotionsReadonly.vm.detailStudents.length'),fullClass.total)
    await click('Class review');await waitFor('!window.__promotionsReadonly.vm.detailsLoading')
    views.successfully_empty=await browser.evaluate(`({rows:window.__promotionsReadonly.vm.detailStudents.length,error:window.__promotionsReadonly.vm.detailsError,loaded:window.__promotionsReadonly.vm.detailsLoaded,emptyMessage:document.body.innerText.includes('No students match this view.')})`)
    assert.deepEqual(views.successfully_empty,{rows:0,error:'',loaded:true,emptyMessage:true})
    views.fully_completed_class=fullClass
  }
  const calls=await browser.evaluate('window.__promotionsReadonly.calls')
  assert.ok(calls.every(c=>c.method==='get'))
  assert.ok(requests.every(r=>r.status===200),JSON.stringify(requests.filter(r=>r.status!==200)))
  await writeFile(`${output}/${before?'before':'after'}-browser.json`,JSON.stringify({overview,views,requests,warnings,browserExceptions:browser.errors,authentication:'existing principal forced at GET-only read-only diagnostic boundary; actual Axios interceptors and Django views',schoolWrites:false},null,2))
  console.log(JSON.stringify({phase:before?'before':'after',overview,views,httpStatuses:[...new Set(requests.map(r=>r.status))],schoolWrites:false}))
}catch(error){
  console.error(JSON.stringify({message:error.message,browserExceptions:browser.errors,requests}))
  throw error
}finally{await browser.close()}
