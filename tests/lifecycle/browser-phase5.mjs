// Real Chromium rendering of the actual portal, with synthetic HTTP fixtures.
// This never connects to a school database or sends provider requests.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { launchBrowser } from '../responsive/browser.js'
import { fixture } from '../responsive/fixtures.js'

const base='http://127.0.0.1:5175'
const out='tests/lifecycle/artifacts/phase5'
await mkdir(out,{recursive:true})
const browser=await launchBrowser()
let students=Array.from({length:80},(_,i)=>({id:1000+i,student:i+1,student_name:`Synthetic Pupil ${i+1}`,admission_number:`SYN-${String(i+1).padStart(4,'0')}`}))
const operations=new Map(), calls=[], layout=[]
const counts={PROMOTED:0,REPEATED:0,REINSTATED:0,GRADUATED:0,TRANSFERRED_OUT:0,WITHDRAWN:0}
let loseResponse=false
const paged=(rows,params)=>{const page=Number(params.get('page')||1),size=Number(params.get('page_size')||200);return {count:rows.length,next:page*size<rows.length?`?page=${page+1}`:null,results:rows.slice((page-1)*size,page*size)}}
const overview=()=>({source_year:1,target_year:2,total:125,processed:120-students.length,remaining:students.length,review:5,review_total:6,
  percent:Math.round((120-students.length)*100/125),counts:{...counts,PROMOTED:120-students.length},integrity:{PLACED:120,MISSING_ACTIVE_ENROLLMENT:5,INACTIVE_WITH_ACTIVE_ENROLLMENT:1},classes:[
    {id:11,label:'Grade 6 East · 2026',total:80,processed:80-students.length,remaining:students.length,review:0,percent:Math.round((80-students.length)*100/80)},
    {id:12,label:'Grade 6 West · 2026',total:40,processed:40,remaining:0,review:0,percent:100},
    {id:13,label:'Grade 7 East · 2026',total:5,processed:0,remaining:0,review:5,percent:0}]})
try {
  browser.on('Fetch.requestPaused',async({requestId,request})=>{
    if(request.method==='OPTIONS'){
      await browser.command('Fetch.fulfillRequest',{requestId,responseCode:204,responseHeaders:[
        {name:'Access-Control-Allow-Origin',value:base},{name:'Access-Control-Allow-Credentials',value:'true'},
        {name:'Access-Control-Allow-Headers',value:'authorization,content-type'},{name:'Access-Control-Allow-Methods',value:'GET,POST,OPTIONS'}]})
      return
    }
    const url=new URL(request.url),p=url.pathname.replace(/^\/api\/v1\//,'').replace(/\/$/,'')
    const params=url.searchParams,body=request.postData?JSON.parse(request.postData):null
    calls.push({method:request.method,path:p,params:Object.fromEntries(params),body})
    let result=fixture(request.url,'principal'),status=200
    if(p==='academic-years')result=[{id:1,year:'2026',start_date:'2026-01-01',is_current:true},{id:2,year:'2027',start_date:'2027-01-01',is_current:false}]
    if(p==='class-instances') result=[Number(params.get('academic_year'))===1?{id:11,display_name:'Grade 6 East · 2026',class_level:6,stream:1,academic_year:1}:{id:21,display_name:'Grade 7 East · 2027',class_level:7,stream:2,academic_year:2}]
    if(p==='enrollments')result=paged(students,params)
    if(p==='transitions'){
      result=overview()
      if(params.get('detail')==='true')result=paged([
        ...Array.from({length:5},(_,i)=>({student:121+i,student_name:`Synthetic Review Case ${i+1}`,admission_number:`SYN-012${i+1}`,outcome:'REVIEW',reason:'Missing or ambiguous transition destination',source:{label:'Grade 7 East · 2026'},destination:null,current:null,last_recorded:{label:'Grade 7 East · 2026'}})),
        {student:126,student_name:'Synthetic Participation Review',admission_number:'SYN-0126',outcome:'REVIEW',reason:'Inactive with active enrollment',source:null,destination:null,current:null,active_record:{label:'Grade 8 West · 2027'},last_recorded:null}],params)
    }
    if(p==='promote'){
      if(body.dry_run)result={dry_run:true,success:body.student_ids,failed:[],target_identity:{academic_year:2,class_level:7,stream:2},preview:body.student_ids.map(id=>({student_id:id,admission_number:`SYN-${String(id).padStart(4,'0')}`,name:`Synthetic Pupil ${id}`,from:'Grade 6 East · 2026',to:'Grade 7 East · 2027'}))}
      else {
        if(operations.has(body.operation_id))result=operations.get(body.operation_id)
        else {
          const success=body.student_ids.filter(id=>id!==80)
          result={operation_id:body.operation_id,payload:body,status:'PARTIAL',success,failed:[{student_id:80,reason:'Placement changed; refresh and review this student.'}],context:{source:{id:11,label:'Grade 6 East - 2026',year:1,year_label:'2026'},target:{id:21,label:'Grade 7 East - 2027',year:2,year_label:'2027'}},created_at:'2026-12-20T08:00:00Z',completed_at:'2026-12-20T08:00:01Z'}
          students=students.filter(s=>!success.includes(s.student)).map(s=>({...s,id:2080}));operations.set(body.operation_id,result)
        }
        if(loseResponse){loseResponse=false;await browser.command('Fetch.failRequest',{requestId,errorReason:'ConnectionReset'});return}
      }
    }
    if(p==='lifecycle-operations')result={results:[...operations.values()].map(op=>({operation_id:op.operation_id,status:op.status,action:op.payload.action,source:op.context.source,target:op.context.target,submitted:op.payload.student_ids.length,succeeded:op.success.length,failed:op.failed.length,created_at:op.created_at}))}
    if(p.startsWith('lifecycle-operations/')){result=operations.get(p.split('/')[1]);if(!result){status=404;result={detail:'Not found'}}}
    await browser.command('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
      {name:'Content-Type',value:'application/json'},{name:'Access-Control-Allow-Origin',value:base},{name:'Access-Control-Allow-Credentials',value:'true'},
      {name:'Access-Control-Allow-Headers',value:'authorization,content-type'},{name:'Access-Control-Allow-Methods',value:'GET,POST,OPTIONS'}],body:Buffer.from(JSON.stringify(result)).toString('base64')})
  })
  await browser.command('Fetch.enable',{patterns:[{urlPattern:'*://localhost:8000/*'}]})
  async function waitFor(expression){for(let i=0;i<100;i++){if(await browser.evaluate(expression))return;await new Promise(r=>setTimeout(r,100))}throw new Error(`Timed out: ${expression}`)}
  async function click(text){await browser.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(text)});if(!b)throw Error('Missing button');b.click()})()`)}
  async function layoutAt(width,height,state,selector=null){
    await browser.viewport(width,height)
    if(selector)await browser.evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'start'})`)
    await browser.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
    const result=await browser.evaluate(`(()=>{const main=document.querySelector('#principal-content');return{document:document.documentElement.scrollWidth-innerWidth,content:main.scrollWidth-main.clientWidth,header:document.querySelector('.qr-appbar').scrollWidth-document.querySelector('.qr-appbar').clientWidth}})()`)
    layout.push({width,height,state,...result})
    await browser.screenshot(`${out}/${state}-${width}x${height}.png`)
    if(Object.values(result).some(n=>n>1)){
      const elements=await browser.evaluate(`Array.from(document.querySelectorAll('body *')).map(e=>({tag:e.tagName,class:e.className,left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right,width:e.getBoundingClientRect().width})).filter(e=>e.right>innerWidth+1).slice(0,35)`)
      await writeFile(`${out}/overflow.json`,JSON.stringify(elements,null,2))
    }
    assert.ok(Object.values(result).every(n=>n<=1),JSON.stringify(layout.at(-1)))
  }
  await browser.viewport(1366,768)
  await browser.command('Page.navigate',{url:`${base}/principal/promotions`})
  await waitFor(`document.body.innerText.includes('40 of 125 source students completed')`)
  for(const [w,h] of [[1920,1080],[1440,900],[1366,768],[1280,720],[1024,768],[768,1024],[390,844],[360,640]])await layoutAt(w,h,'overview')
  await browser.viewport(1280,720)
  await browser.evaluate(`document.querySelector('[aria-label="Class transition progress"] button').click()`)
  await waitFor(`document.body.innerText.includes('Select all 80 eligible students')`)
  await click('Select all 80 eligible students')
  await browser.evaluate(`(()=>{const s=document.querySelector('[aria-label="Destination class"]');s.value='21';s.dispatchEvent(new Event('change',{bubbles:true}))})()`)
  await click('Preview')
  await waitFor(`document.body.innerText.includes('Confirm (80 selected)')`)
  for(const [w,h] of [[1440,900],[1280,720],[1024,768],[390,844]]){
    await layoutAt(w,h,'preview','[aria-label="Operation preview"]')
  }
  loseResponse=true
  await click('Confirm (80 selected)')
  await waitFor(`document.body.innerText.includes('server outcome could not be confirmed')`)
  assert.equal(calls.filter(c=>c.path==='promote'&&!c.body?.dry_run&&c.method==='POST').length,1)
  await browser.command('Page.reload',{})
  await waitFor(`document.body.innerText.includes('server outcome could not be confirmed')`)
  await click('Check operation result')
  await waitFor(`document.body.innerText.includes('80 selected · 79 succeeded · 1 failed')`)
  assert.equal(calls.filter(c=>c.path==='promote'&&!c.body?.dry_run&&c.method==='POST').length,1)
  await layoutAt(390,844,'recovered-result')
  await click('Select eligible failures for a new preview')
  await waitFor(`document.body.innerText.includes('1 selected · 1 eligible students')`)
  await click('Preview')
  await waitFor(`document.body.innerText.includes('Confirm (1 selected)')`)
  const retryPreview=calls.filter(c=>c.path==='promote'&&c.body?.dry_run&&c.method==='POST').at(-1).body
  assert.deepEqual(retryPreview.student_ids,[80])
  assert.equal(retryPreview.expected_enrollment_ids['80'],2080)
  assert.equal(calls.filter(c=>c.path==='promote'&&!c.body?.dry_run&&c.method==='POST').length,1)
  await browser.evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Needs Review ('));b.click()})()`)
  await waitFor(`document.body.innerText.includes('Synthetic Review Case')`)
  await browser.evaluate(`document.querySelector('[aria-label="Student transition outcomes"]').scrollIntoView({block:'start'})`)
  await layoutAt(1024,768,'needs-review')
  await browser.viewport(390,844)
  await click('Copy year structure')
  await waitFor(`!!document.querySelector('[role="dialog"]')`)
  const dialog=await browser.evaluate(`(()=>{const r=document.querySelector('[role="dialog"]').getBoundingClientRect();return{top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:innerWidth,height:innerHeight}})()`)
  assert.ok(dialog.top>=0&&dialog.left>=0&&dialog.right<=dialog.width&&dialog.bottom<=dialog.height)
  await layoutAt(390,844,'structure-dialog')
  assert.equal(await browser.evaluate(`document.activeElement===document.querySelector('[role="dialog"]')`),true)
  await browser.command('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8})
  await browser.command('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8})
  assert.equal(await browser.evaluate(`document.activeElement.textContent.trim()`),'Generate')
  await browser.command('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9})
  await browser.command('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9})
  assert.equal(await browser.evaluate(`document.activeElement.tagName`),'SELECT')
  await browser.command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
  await browser.command('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
  await waitFor(`!document.querySelector('[role="dialog"]')`)
  assert.equal(await browser.evaluate(`document.activeElement.textContent.trim()`),'Copy year structure')
  assert.equal(browser.errors.length,0,JSON.stringify(browser.errors))
  await writeFile(`${out}/browser-results.json`,JSON.stringify({layout,dialog,requests:calls.length,execution_posts:1,partial_result:{succeeded:79,failed:1},lost_response_recovered_after_reload:true,failed_only_retry_preview:true,dialog_keyboard_trap_and_escape:true,synthetic_http:true,browser_errors:browser.errors},null,2))
  console.log(`Passed ${layout.length} real Chromium viewport/state checks; recovered a lost-response partial operation after reload; no duplicate execution.`)
} finally {await browser.close()}
