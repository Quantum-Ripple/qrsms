// Actual Chromium tabs and Vue portal; every API request is fulfilled locally.
import assert from 'node:assert/strict'
import { launchBrowser } from '../responsive/browser.js'
import { fixture } from '../responsive/fixtures.js'

const base = 'http://127.0.0.1:5179'
const browser = await launchBrowser()
const calls = [], checks = []
let revoked = false
const row = id => ({ school_id: id, school_name: `Fixture Campus ${id}`, role: 'principal', assignment_id: id, revision: 1 })
async function prepare(tab, label) {
  tab.on('Fetch.requestPaused', async ({ requestId, request }) => {
    const url = new URL(request.url)
    // Fetch interception includes the production API hostname to ensure no request
    // reaches it, regardless of the application's configured base URL.
    if (!['api.quantumripple.co.ke', 'localhost', '127.0.0.1'].includes(url.hostname)) {
      await tab.command('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }); return
    }
    const path = url.pathname.replace('/api/v1/', '')
    const school = Number(Object.entries(request.headers).find(([key]) => key.toLowerCase() === 'x-school-id')?.[1])
    calls.push({ label, path, method: request.method, school })
    let data = fixture(request.url, 'principal'), status = 200
    if (path === 'school-access/contexts/') data = { assignments: revoked ? [row(1)] : [row(1), row(2)], default_school_id: 1 }
    if (path === 'school-access/context/') data = row(school)
    if (revoked && school === 2 && !path.startsWith('school-access/contexts/')) { status = 403; data = { detail: 'Revoked fixture grant', code: 'school_access_revoked' } }
    const headers = [
      { name: 'Content-Type', value: 'application/json' },
      { name: 'Access-Control-Allow-Origin', value: base },
      { name: 'Access-Control-Allow-Credentials', value: 'true' },
      { name: 'Access-Control-Allow-Headers', value: 'authorization,content-type,x-school-id,x-school-workspace' },
      { name: 'Access-Control-Allow-Methods', value: 'GET,POST,PUT,PATCH,DELETE,OPTIONS' },
    ]
    await tab.command('Fetch.fulfillRequest', { requestId, responseCode: request.method === 'OPTIONS' ? 200 : status,
      responseHeaders: headers, body: Buffer.from(JSON.stringify(data)).toString('base64') })
  })
  await tab.command('Fetch.enable', { patterns: [{ urlPattern: '*://*/api/v1/*' }] })
  await tab.command('Page.navigate', { url: base + '/principal' })
  await wait(tab, `!!document.querySelector('select[aria-label="Active school"]')`)
}
async function wait(tab, expression) {
  for (let i = 0; i < 100; i++) {
    if (await tab.evaluate(expression)) return
    await new Promise(resolve => setTimeout(resolve, 80))
  }
  throw new Error('Timed out: ' + expression + ' state=' + JSON.stringify(await tab.evaluate(`({url:location.href,text:document.body.innerText.slice(0,1800)})`)) + ' errors=' + JSON.stringify(browser.errors) + ' calls=' + JSON.stringify(calls.slice(-8)))
}
const state = `import('/src/stores/schoolContextStore.js').then(m=>{const s=m.useSchoolContextStore();return {school:s.schoolId,scope:s.scopeKey,error:s.error,selected:!!s.selected}})`
try {
  // Two targets share the browser profile and refresh cookie jar, but have separate
  // sessionStorage and JavaScript module state, as real tabs do.
  const a = await browser.newTab(), b = await browser.newTab()
  await prepare(a, 'A'); await prepare(b, 'B')
  assert.equal((await a.evaluate(state)).school, 1)
  const before = (await a.evaluate(state)).scope
  await a.evaluate(`document.querySelector('select[aria-label="Active school"]').value='2';document.querySelector('select[aria-label="Active school"]').dispatchEvent(new Event('change',{bubbles:true}))`)
  await wait(a, `document.querySelector('select[aria-label="Active school"]')?.value==='2'`)
  assert.equal((await a.evaluate(state)).school, 2)
  assert.equal((await b.evaluate(state)).school, 1)
  assert.notEqual((await a.evaluate(state)).scope, before)
  assert.equal(await a.evaluate('location.pathname'), '/principal')
  checks.push('same-route switch remounts context without logout', 'shared-profile tabs select independently')
  for (const [tab, label, expected] of [[a,'A',2],[b,'B',1]]) {
    await tab.evaluate(`import('/src/api/axios.js').then(m=>m.default.get('students/')).then(()=>true)`)
    assert.equal(calls.filter(c=>c.label===label&&c.path==='students/'&&c.method==='GET').at(-1).school, expected)
  }
  checks.push('each tab sends its own immutable school header')
  // A teleported dialog is outside <main>; the real layout must still observe it.
  await a.evaluate(`const f=document.createElement('form');f.id='fixture-dirty-form';f.innerHTML='<input>';document.body.append(f);f.firstChild.dispatchEvent(new Event('input',{bubbles:true}))`)
  assert.equal(await a.evaluate(`import('/src/stores/schoolContextStore.js').then(m=>m.useSchoolContextStore().dirty)`), true)
  a.on('Page.javascriptDialogOpening', () => a.command('Page.handleJavaScriptDialog', { accept: false }))
  await a.evaluate(`document.querySelector('select[aria-label="Active school"]').value='1';document.querySelector('select[aria-label="Active school"]').dispatchEvent(new Event('change',{bubbles:true}))`)
  assert.equal((await a.evaluate(state)).school, 2)
  await a.evaluate(`document.getElementById('fixture-dirty-form').remove();import('/src/stores/schoolContextStore.js').then(m=>{m.useSchoolContextStore().dirty=false})`)
  checks.push('teleported dirty form prompts and cancellation preserves current school')
  for (const width of [360, 768, 1440]) {
    await a.command('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false })
    assert.equal(await a.evaluate(`document.documentElement.scrollWidth<=innerWidth+1`), true, `overflow at ${width}`)
    assert.equal(await a.evaluate(`document.querySelector('select[aria-label="Active school"]').getBoundingClientRect().width>0`), true)
  }
  checks.push('school selector visible without document overflow at 360, 768 and 1440 pixels')
  await a.command('Page.reload', { ignoreCache: true })
  await wait(a, `document.querySelector('select[aria-label="Active school"]')?.value==='2'`)
  assert.equal((await a.evaluate(state)).school, 2)
  checks.push('tab remembers and validates school after reload')
  revoked = true
  await a.evaluate(`import('/src/api/axios.js').then(m=>m.default.get('students/')).catch(()=>true)`)
  await wait(a, `document.body.textContent.includes('Access to the selected school changed')`)
  assert.equal((await a.evaluate(state)).selected, false)
  assert.equal((await b.evaluate(state)).school, 1)
  await a.evaluate(`import('/src/stores/schoolContextStore.js').then(m=>m.useSchoolContextStore().switchSchool(1))`)
  assert.equal((await a.evaluate(state)).school, 1)
  checks.push('open-tab revocation hides workspace and permits another authorized selection')
  assert.equal(await a.evaluate(`!!document.querySelector('select[aria-label="Active school"]')`), false)
  checks.push('single-school user needs no selector')
  assert.deepEqual(browser.errors, [])
  console.log(JSON.stringify({ passed: checks.length, failed: 0, checks, interceptedApiRequests: calls.length }, null, 2))
} finally { await browser.close() }
