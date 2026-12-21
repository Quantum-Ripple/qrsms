import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import path from 'node:path'
import { createServer } from 'vite'
import { launchBrowser } from '../responsive/browser.js'
import { fixture, student } from '../responsive/fixtures.js'
import { schoolRows, period, visualReport } from './director-visual-fixtures.mjs'
const phase=process.argv[2]||'after', overviewOnly=process.argv.includes('--overview')
const output=path.resolve('../../systems/sms/.proof-test-runtime/director-redesign',phase)
await mkdir(output,{recursive:true})
process.env.VITE_API_BASE_URL='/api/v1/'
const vite=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0}});await vite.listen()
const base=new URL(vite.resolvedUrls.local[0]).origin,browser=await launchBrowser()
let role='director',state='populated',single=false
const captures=[],blocked=[],errors=[]
const delay=ms=>new Promise(r=>setTimeout(r,ms))
async function wait(expr){for(let i=0;i<180;i++){if(await browser.evaluate(expr))return;await delay(100)}throw Error('Timed out '+expr+' '+await browser.evaluate('document.body.innerText.slice(0,1200)'))}
browser.on('Fetch.requestPaused',async({requestId,request})=>{try{
  const u=new URL(request.url)
  if(u.origin===base&&!u.pathname.startsWith('/api/'))return await browser.command('Fetch.continueRequest',{requestId})
  if(u.origin!==base){blocked.push(request.url);return await browser.command('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'})}
  const p=u.pathname.replace('/api/v1/',''), rows=single?schoolRows.slice(0,1):schoolRows
  let body=fixture(request.url,role,state),responseCode=200
  if(p==='users/me/')body={id:1,role,school:1,first_name:'Grace',last_name:'Wanjiru',school_name:'Riverside Academy',teaching_assignments:[]}
  if(p==='parent/student/')body=[student]
  if(p==='student/1/')body={total_billed:64800,total_paid:54000,balance:10800,school_fees_billed:60000,school_fees_paid:50000,school_fees_balance:10000,transport_billed:4800,transport_paid:4000,transport_balance:800}
  if(p==='attendance/student/1/')body={December:Array.from({length:18},(_,i)=>({status:i===4?'ABSENT':'PRESENT'}))}
  if(p==='students/filter/')body=Array.from({length:36},(_,i)=>({...student,id:i+1,gender:i%2?'M':'F'}))
  if(p==='school-access/contexts/')body={mode:'authoritative',multi_school_enabled:true,default_school_id:1,assignments:rows.map(s=>({...s,capability:'principal',workspace:'principal'})),oversight_assignments:rows,features:{director:true,institutional_reporting:true}}
  if(p==='school-access/context/'){const id=Number(Object.entries(request.headers).find(([k])=>k.toLowerCase()==='x-school-id')?.[1]||1);const cap=Object.entries(request.headers).find(([k])=>k.toLowerCase()==='x-school-workspace')?.[1]||'principal';body={...rows.find(s=>s.school_id===id),capability:cap,workspace:cap}}
  if(p==='institutional/catalog/')body={schools:rows.map(s=>({...s,period:{...period,term_id:s.school_id},terms:[{id:s.school_id,name:period.name,year:period.year,start_date:period.start_date,end_date:period.end_date}]}))}
  if(p==='institutional/report/'){
    if(state==='loading')await delay(1800)
    if(state==='error'){responseCode=503;body={detail:'The report could not be loaded. Try again.'}}
    else{body=visualReport((u.searchParams.get('schools')||'1,2,3').split(',').map(Number),u.searchParams);if(state==='empty'){for(const s of body.schools){for(const k of Object.keys(s.metrics))if(k!=='term')s.metrics[k]=typeof s.metrics[k]==='string'?'0.00':0;s.metrics.term={invoiced:'0.00',applied:'0.00',outstanding:'0.00',rate:null};s.metrics.attendance_rate=null;s.academic=null;s.membership=[];s.expenses=[]}body.trend=[];body.expenses=[];body.totals={...body.schools[0].metrics}}}
  }
  await browser.command('Fetch.fulfillRequest',{requestId,responseCode,responseHeaders:[{name:'Content-Type',value:'application/json'}],body:Buffer.from(JSON.stringify(body)).toString('base64')})
}catch(e){if(!e.message.includes('Invalid InterceptionId'))errors.push(e.message)}})
await browser.command('Fetch.enable',{patterns:[{urlPattern:'http*'}]})
async function capture(name,width,height=960){await browser.viewport(width,height);await delay(450);const metrics=await browser.evaluate(`(()=>{const m=document.querySelector('main'),c=document.querySelector('.ins-stats');return {documentOverflow:document.documentElement.scrollWidth-innerWidth,contentOverflow:m?m.scrollWidth-m.clientWidth:0,documentHeight:document.documentElement.scrollHeight,bodyHeight:document.body.scrollHeight,appHeight:document.querySelector('#app').getBoundingClientRect().height,statsColumns:c?getComputedStyle(c).gridTemplateColumns:null,wrappedValues:[...document.querySelectorAll('.ins-stat>strong')].filter(n=>n.getBoundingClientRect().height>parseFloat(getComputedStyle(n).lineHeight)*1.2).map(n=>n.innerText),text:document.body.innerText.slice(0,350)}})()`);await browser.screenshot(path.join(output,name+'.png'));captures.push({name,width,height,...metrics});if(phase==='final'&&!name.startsWith('reference-')){assert.ok(metrics.documentOverflow<=1,name+' document overflow');assert.ok(metrics.contentOverflow<=1,name+' content overflow');assert.ok(metrics.documentHeight<=height+1,name+' outer document scroll');assert.deepEqual(metrics.wrappedValues,[],name+' split metric values')}}
const router=`document.querySelector('#app').__vue_app__.config.globalProperties.$router`
try{
  for(role of overviewOnly?[]:['principal','finance','teacher','parent']){
    const route=role==='teacher'?'teachers':role
    await browser.viewport(1440,960);await browser.command('Page.navigate',{url:base+'/'+route});await wait(`!!document.querySelector('main')&&location.pathname.startsWith('/${route}')`);if(role==='teacher')await browser.evaluate(`import('/src/stores/classStore.js').then(m=>m.useClassStore().setClass({class_level:1,stream:1,class_instance:1,class_level_name:'Grade 8',stream_name:'East'}))`);await delay(1500);await capture('reference-'+role,1440)
  }
  role='director';await browser.command('Page.navigate',{url:base+'/director'});await wait(`!!document.querySelector('.institution-report')`);await wait(`document.querySelectorAll('.institution-panel, .ins-panel').length>1`);await delay(900)
  const widths=overviewOnly?[360,1440,1920]:phase==='before'?[1440,360]:[360,768,1024,1280,1440,1920]
  for(const width of widths)for(const section of overviewOnly?['overview']:['overview','schools','finance','academics','reports']){
    await browser.evaluate(`${router}.push('/director/${section}')`);await delay(500);await capture(`${section}-${width}`,width,width===360?900:960)
    if(phase==='final'&&[360,1440].includes(width)){await browser.evaluate(`document.querySelector('main').scrollTop=document.querySelector('main').scrollHeight`);await capture(`${section}-${width}-bottom`,width,width===360?900:960);await browser.evaluate(`document.querySelector('main').scrollTop=0`)}
  }
  if(phase!=='before'&&!overviewOnly){
    for(const label of ['Spending','Payroll']){await browser.evaluate(`${router}.push('/director/finance')`);await delay(200);await browser.evaluate(`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(label)})?.click()`);await capture('finance-'+label.toLowerCase()+'-1440',1440)}
    await browser.evaluate(`${router}.push('/director/academics')`);await delay(500);await browser.evaluate(`(()=>{const s=document.querySelector('select');s.value='3';s.dispatchEvent(new Event('change',{bubbles:true}))})()`);await capture('academics-greenhill-1440',1440)
    await browser.evaluate(`${router}.push('/director/reports')`);await delay(500)
    for(const label of ['Academic report','School activity report']){await browser.evaluate(`[...document.querySelectorAll('.ins-report-choices button')].find(b=>b.textContent.includes(${JSON.stringify(label)})).click()`);await capture('reports-'+(label==='Academic report'?'academic':'activity')+'-1440',1440)}
    for(state of ['loading','error','empty']){await browser.command('Page.navigate',{url:base+'/director'});await wait(`!!document.querySelector('.institution-report')`);if(state==='loading')await capture('state-loading-1440',1440);else{await delay(1400);await capture('state-'+state+'-1440',1440)}}
    state='populated';single=true;await browser.command('Page.navigate',{url:base+'/director/schools'});await wait(`!!document.querySelector('.institution-report')`);await delay(700);await capture('single-school-1440',1440)
    single=false;role='principal';await browser.command('Page.navigate',{url:base+'/principal-reports'});await wait(`!!document.querySelector('.institution-report')`);await delay(700);await capture('principal-shared-reports-1440',1440)
  }
  await writeFile(path.join(output,overviewOnly?'overview-results.json':'results.json'),JSON.stringify({captures,blocked,errors,runtimeErrors:browser.errors},null,2));console.log(JSON.stringify({output,captures:captures.length,overflow:captures.filter(c=>c.documentOverflow>1||c.contentOverflow>1),errors,runtimeErrors:browser.errors}))
}finally{await browser.close();await vite.close()}
