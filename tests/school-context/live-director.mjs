// Real Chromium -> local Vite proxy -> disposable Django/PostgreSQL.
// No API responses are synthesized or fulfilled by the browser driver.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createServer } from 'vite'
import { launchBrowser } from '../responsive/browser.js'

const input = JSON.parse(process.argv[2])
const backend = new URL(input.backend)
assert.ok(['localhost', '127.0.0.1'].includes(backend.hostname) && backend.protocol === 'http:')
process.env.VITE_API_BASE_URL = '/api/v1/'
const vite = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0,
  proxy: { '/api': { target: backend.origin, changeOrigin: true }, '/__test__': { target: backend.origin, changeOrigin: true } } } })
await vite.listen()
const base = new URL(vite.resolvedUrls.local[0]).origin
const browser = await launchBrowser(), calls = [], checks = [], layouts = [], blocked = [], driverErrors = []
let cancelledInterceptions = 0
await mkdir(input.artifacts, { recursive: true })
async function wait(tab, expression) {
  for (let index = 0; index < 200; index++) {
    if (await tab.evaluate(expression)) return
    await new Promise(resolve => setTimeout(resolve, 80))
  }
  throw new Error('Timed out: ' + expression + ' state=' + JSON.stringify(await tab.evaluate(`({url:location.href,text:document.body.innerText.slice(0,2000)})`)) + ' errors=' + JSON.stringify(browser.errors))
}
async function prepare(tab) {
  tab.on('Fetch.requestPaused', async ({ requestId, request }) => {
    try {
    const url = new URL(request.url)
    if (url.origin !== base) {
      blocked.push(url.origin)
      await tab.command('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }); return
    }
    if (url.pathname.startsWith('/api/')) calls.push({ path: url.pathname, method: request.method })
    await tab.command('Fetch.continueRequest', { requestId })
    } catch (error) {
      // Chromium can cancel a paused read as navigation replaces its document.
      if (String(error.message).includes('Invalid InterceptionId')) cancelledInterceptions++
      else driverErrors.push(String(error.message))
    }
  })
  await tab.command('Fetch.enable', { patterns: [{ urlPattern: '*' }] })
}
async function setInput(tab, selector, value) {
  await tab.evaluate(`(()=>{const n=document.querySelector(${JSON.stringify(selector)});if(!n)throw Error('Missing input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(n,${JSON.stringify(value)});n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}))})()`)
}
async function login(tab, username, landing) {
  await tab.command('Page.navigate', { url: base + '/login' })
  await wait(tab, `!!document.querySelector('#loginUsername')`)
  await setInput(tab, '#loginUsername', username); await setInput(tab, '#loginPassword', 'Safe!Password908')
  await tab.evaluate(`document.querySelector('#acceptPolicies').click();document.querySelector('form').requestSubmit()`)
  await wait(tab, `!!document.querySelector('#loginOtp')`)
  await setInput(tab, '#loginOtp', '123456')
  await tab.evaluate(`document.querySelector('#loginOtp').closest('form').requestSubmit()`)
  await wait(tab, `location.pathname===${JSON.stringify(landing)}`)
}
async function link(tab, href) {
  const visible = `([...document.querySelectorAll('a')].find(n=>n.getAttribute('href')===${JSON.stringify(href)}&&n.getClientRects().length))`
  if (!await tab.evaluate(`!!${visible}`)) {
    await tab.evaluate(`document.querySelector('button[aria-label="Open navigation menu"]').click()`)
    await wait(tab, `!!${visible}`)
  }
  await tab.evaluate(`${visible}.click()`)
  await wait(tab, `location.pathname===${JSON.stringify(href)}`)
}
const store = `import('/src/stores/schoolContextStore.js').then(m=>{const s=m.useSchoolContextStore();return {school:s.schoolId,workspace:s.workspace,role:s.selected?.account_role,selected:s.selected?.school_id,scope:s.scopeKey}})`
try {
  const a = await browser.newTab(); await prepare(a)
  await a.command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await login(a, 'report-owner@example.test', '/director')
  await wait(a, `document.body.textContent.includes('Active students')`)
  assert.equal((await a.evaluate(store)).workspace, 'director')
  assert.equal((await a.evaluate(store)).school, null)
  assert.ok(await a.evaluate(`document.querySelector('.institution-identity').innerText.includes('Director')`))
  assert.ok(!await a.evaluate(`document.body.innerText.includes('Hidden group campus')`))
  checks.push('real password + mocked-SMS OTP login lands in Director oversight with actual identity')
  await a.evaluate(`([...document.querySelectorAll('button')].find(b=>b.textContent.includes('Change view'))).click()`)
  await setInput(a, 'input[type=date]', '2026-01-01')
  await a.evaluate(`(()=>{const n=document.querySelectorAll('input[type=date]')[1];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(n,'2026-01-31');n.dispatchEvent(new Event('input',{bubbles:true}))})()`)
  await a.evaluate(`document.querySelector('.institution-filters').requestSubmit()`)
  await wait(a, `document.body.innerText.includes('KES 155.60')`)
  checks.push('rendered cash totals reconcile to real PostgreSQL fixtures after explicit date selection')

  for (const [width, height] of [[360,800],[768,1024],[1024,768],[1440,900],[1920,1080]]) {
    await a.command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width === 360 })
    for (const section of ['overview','schools','finance','academics','reports']) {
      await link(a, '/director/' + section)
      await wait(a, `!document.querySelector('.institution-report')?.getAttribute('aria-busy')||document.querySelector('.institution-report')?.getAttribute('aria-busy')==='false'`)
      assert.equal(await a.evaluate(`document.documentElement.scrollWidth<=innerWidth+1`), true, `${section} overflow at ${width}`)
      assert.equal(await a.evaluate(`document.querySelectorAll('.qr-sidebar--desktop a[aria-current=page]').length`), 1)
      assert.equal(await a.evaluate(`document.querySelectorAll('input[type=checkbox]').length`), 0)
      if (['finance','reports'].includes(section)) assert.ok(await a.evaluate(`document.querySelector('.portal-table-scroll')?.getAttribute('tabindex')==='0'`))
      const { data } = await a.command('Page.captureScreenshot', { format: 'png' })
      const file = `${section}-${width}.png`; await writeFile(path.join(input.artifacts, file), Buffer.from(data, 'base64'))
      layouts.push({ section, width, height, documentOverflow: false, screenshot: file })
    }
  }
  checks.push('all five Director views render at five physical viewport sizes without document overflow')
  await a.command('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: true })
  await a.evaluate(`document.querySelector('button[aria-label="Open navigation menu"]').focus();document.querySelector('button[aria-label="Open navigation menu"]').click()`)
  await wait(a, `!!document.querySelector('.portal-drawer[role=dialog]')`)
  assert.equal(await a.evaluate(`!!document.querySelector('.portal-frame[inert]')`), true)
  await a.command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' })
  await wait(a, `!document.querySelector('.portal-drawer')`)
  checks.push('mobile navigation uses modal focus boundary and Escape dismissal')

  await a.command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await link(a, '/director/schools')
  await a.evaluate(`([...document.querySelectorAll('.institution-directory article')].find(n=>n.innerText.includes('Athi River'))).querySelector('button').click()`)
  await wait(a, `location.pathname==='/principal'&&!!document.querySelector('select[aria-label="Active school"]')`)
  assert.equal((await a.evaluate(store)).school, input.b)
  assert.equal(await a.evaluate(`import('/src/stores/authStore.js').then(m=>m.useAuthStore().user.role)`), 'director')
  assert.ok(await a.evaluate(`document.querySelector('[aria-label="School workspace"]').innerText.includes('Director')`))
  checks.push('Manage school opens existing Principal tree with selected school and actual Director badge')
  await a.command('Page.reload', { ignoreCache: true })
  await wait(a, `document.querySelector('select[aria-label="Active school"]')?.value===${JSON.stringify(String(input.b))}`)
  checks.push('real refresh cookie preserves a validated tab-local operational school')

  const b = await browser.newTab(); await prepare(b)
  await b.command('Page.navigate', { url: base + '/director' }); await wait(b, `document.body.textContent.includes('Active students')`)
  assert.equal((await b.evaluate(store)).workspace, 'director')
  assert.equal((await a.evaluate(store)).school, input.b)
  checks.push('two real tabs share rotating refresh cookie while keeping workspace and school independent')
  await a.evaluate(`const f=document.createElement('form');f.id='test-dirty';f.innerHTML='<input>';document.body.append(f);f.firstChild.dispatchEvent(new Event('input',{bubbles:true}))`)
  let dismiss
  const dismissed = new Promise(resolve => { dismiss = resolve })
  a.on('Page.javascriptDialogOpening', async () => { await a.command('Page.handleJavaScriptDialog', { accept: false }); dismiss() })
  await a.evaluate(`document.querySelector('a[href="/director"]').click()`)
  await Promise.race([dismissed, new Promise((_, reject) => setTimeout(() => reject(new Error('Dirty confirmation did not open')), 5000))])
  assert.equal(await a.evaluate('location.pathname'), '/principal')
  assert.equal((await a.evaluate(store)).school, input.b)
  assert.equal((await a.evaluate(store)).workspace, 'principal')
  checks.push('dirty school form cancels return to oversight without changing authority')
    const c = await browser.newTab(); await prepare(c)
    await c.command('Page.navigate', { url: base + '/director' }); await wait(c, `document.body.textContent.includes('Active students')`)
    const rejected = await c.evaluate(`import('/src/api/axios.js').then(async m=>{try{await m.default.get('institutional/report/',{_schoolReport:true,params:{capability:'director',schools:${JSON.stringify(String(input.a) + ',' + String(input.d))},from:'2026-01-01',to:'2026-01-31'}});return 200}catch(e){return e.response?.status}})`)
    assert.equal(rejected, 403)
    const action = await fetch(base + '/__test__/organization/', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Test-Nonce': input.nonce }, body: '{}' })
    assert.equal(action.status, 200)
    await c.command('Page.reload', { ignoreCache: true }); await wait(c, `document.querySelector('.institution-report')&&!document.body.innerText.includes('Loading school contributions')`)
    await wait(c, `document.body.innerText.includes('1 school selected')`)
    assert.equal(await c.evaluate(`document.querySelectorAll('input[type=checkbox]').length`), 0)
    await link(c, '/director/schools')
    await wait(c, `document.body.innerText.includes('Independent school')`)
    checks.push('same-group unassigned school is denied and revoked Director grant disappears after fresh catalog')
    checks.push('independent single-school Director remains useful without a comparison selector')
    await c.evaluate(`import('/src/stores/authStore.js').then(m=>m.useAuthStore().logout())`)
    await login(c, 'principal@example.test', '/principal')
    await wait(c, `!!document.querySelector('a[href="/principal-reports"]')`)
    await link(c, '/principal-reports')
    await wait(c, `document.body.innerText.includes('Financial report')`)
    assert.equal(await c.evaluate(`import('/src/stores/authStore.js').then(m=>m.useAuthStore().user.role)`), 'principal')
    assert.equal((await c.evaluate(store)).workspace, 'principal-reports')
    checks.push('real multi-school Principal has consolidated reporting without role promotion')
    assert.deepEqual(browser.errors, [])
    assert.deepEqual(driverErrors, [])
    assert.ok(calls.length > 30)
    const result = { kind: 'full-browser-to-Django-PostgreSQL', passed: checks.length, failed: 0, checks, layouts,
      actualApiRequests: calls.length, apiResponseInterception: false, mockedProvider: 'users.otp_auth.send_sms', externalRequestsBlocked: [...new Set(blocked)], cancelledInterceptions, runtimeErrors: browser.errors }
    await writeFile(path.join(input.artifacts, 'results.json'), JSON.stringify(result, null, 2))
    console.log(JSON.stringify(result))
} finally { await browser.close(); await vite.close() }
