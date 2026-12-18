// Synthetic APIs only; every non-local request is intercepted before network access.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { launchBrowser } from './browser.js'
import { fixture, longName } from './fixtures.js'

const base = process.env.RESPONSIVE_URL || 'http://127.0.0.1:5175'
const browser = await launchBrowser()
const calls = [], checks = []
const output = 'tests/responsive/artifacts/targeting'
try {
  browser.on('Fetch.requestPaused', async ({ requestId, request }) => {
    if (request.url.startsWith(base)) return browser.command('Fetch.continueRequest', { requestId })
    if (!new URL(request.url).pathname.startsWith('/api/v1/')) return browser.command('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
    const path = new URL(request.url).pathname.replace('/api/v1/', '')
    calls.push({ path, method: request.method })
    let data = fixture(request.url, 'principal')
    if (path === 'class-levels/') data = { count: 2, next: null, results: [
      { id: 7, name: 'Grade 7', streams: [{ id: 71, name: 'Blue' }, { id: 72, name: 'Green' }] },
      { id: 8, name: 'Grade 8', streams: [{ id: 81, name: 'Blue' }, { id: 82, name: 'Green' }] },
    ] }
    if (path === 'terms/') data = { count: 1, next: null, results: [{ id: 1, name: 'Term 3', academic_year_name: '2026' }] }
    if (path === 'students/' || path === 'parents/') data = { count: 21, next: '?page=2', results: [{ id: 21, full_name: longName, admission_number: path === 'students/' ? 'QRSMS-2026-000123' : null, phone: '+254712345678', is_active: true }] }
    if (path === 'preview/') {
      const body = JSON.parse(request.postData || '{}')
      const selected = ['students', 'parents'].includes(body.filters?.selection)
      const uniquePhones = selected ? 1 : 23
      const recipients = body.template_type ? selected ? 1 : 26 : uniquePhones
      const group = selected ? `1 selected ${body.filters.selection === 'students' ? 'student' : 'parent'}` : 'Grade 7, Grade 8 Blue'
      const financial = body.filters?.fee_condition === 'above' ? 'School fees above KES 5,000.00' : 'Outstanding school fees'
      data = { audience_summary: 'Grade 7, Grade 8 Blue · School fees above KES 5,000.00 · All recorded terms', students: 26, recipients: 26, unique_phones: 23,
        sufficient: true, credits_needed: 52, balance: 1000, balance_after: 948, parts_per_sms: 2, parts_min: 2, parts_max: 2, shortfall_credits: 0, shortfall_kes: 0,
        skipped_invalid_numbers: 1, skipped_missing_numbers: 1, skipped_duplicate_numbers: 2, skipped_opted_out_numbers: 1, skipped_no_guardians: 1, skipped: { no_guardians: 1 },
        quote_hash: 'a'.repeat(64), sender_id: 'QUANTUMLTD', balance_scope: 'All recorded terms: fee invoices and approved school-fee arrears',
        samples: body.template_type ? [{ student_name: longName, message: `${longName} has an outstanding school-fee balance of KES 15,500.00.`, parts: 2, guardian_destinations: 1 }] : [],
        recipient_preview: { count: 26, page: body.preview_page || 1, pages: 2, results: [{ phone: '254712345678', names: [longName], students: [longName], parts: 2, message: body.template_type ? `Dear Parent, ${longName} has an outstanding school-fee balance of KES 15,500.00.` : undefined }] } }
      Object.assign(data, { audience_summary: `${group} · ${financial} · All recorded terms`, students: selected ? 1 : 26,
        recipients, unique_phones: uniquePhones, credits_needed: recipients * 2, balance_after: 1000 - recipients * 2 })
      Object.assign(data.recipient_preview, { count: recipients, pages: Math.ceil(recipients / 20) })
    }
    await browser.command('Fetch.fulfillRequest', { requestId, responseCode: request.method === 'OPTIONS' ? 204 : 200,
      responseHeaders: Object.entries({ 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': base, 'Access-Control-Allow-Credentials': 'true',
        'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' }).map(([name, value]) => ({ name, value })),
      body: request.method === 'OPTIONS' ? '' : Buffer.from(JSON.stringify(data)).toString('base64') })
  })
  await browser.command('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] })
  async function waitFor(expression) {
    for (let i = 0; i < 100; i++) {
      if (await browser.evaluate(expression)) return
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    throw new Error(`Timed out: ${expression}`)
  }
  async function change(id, value, event = 'change') {
    await browser.evaluate(`(() => { const element=document.getElementById(${JSON.stringify(id)}); element.value=${JSON.stringify(value)}; element.dispatchEvent(new Event(${JSON.stringify(event)},{bubbles:true})); })()`)
  }
  async function check(id) { await browser.evaluate(`document.getElementById(${JSON.stringify(id)}).click()`) }
  async function inspect(name) {
    for (const [width, height] of [[360, 800], [768, 1024], [1024, 600], [1280, 720], [1366, 768]]) {
      await browser.viewport(width, height)
      await browser.evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
      const dimensions = await browser.evaluate(`(() => { const main=document.querySelector('.compose-page'); return { documentOverflow:document.documentElement.scrollWidth-innerWidth, composerOverflow:main.scrollWidth-main.clientWidth, composerWidth:main.clientWidth }; })()`)
      checks.push({ name, width, height, ...dimensions })
      assert.ok(dimensions.documentOverflow <= 1 && dimensions.composerOverflow <= 1, JSON.stringify(checks.at(-1)))
      if (width === 360 || width === 1280) {
        await browser.evaluate("document.getElementById('sms-fee-condition').scrollIntoView({block:'center'})")
        await browser.screenshot(`${output}/${name}-${width}.png`)
      }
      await browser.evaluate("document.querySelector('.compose-page button[type=submit]').scrollIntoView({block:'center'})")
      const buttonUnobscured = await browser.evaluate(`(() => { const button=document.querySelector('.compose-page button[type=submit]'); const rect=button.getBoundingClientRect(); return button.contains(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)); })()`)
      assert.equal(buttonUnobscured, true, `Submit button is obscured at ${width}px`)
    }
  }
  await mkdir(output, { recursive: true })
  await browser.viewport(1280, 720)
  await browser.command('Page.navigate', { url: `${base}/principal/communication/compose?mode=sms` })
  await waitFor("!!document.getElementById('sms-parent-selection')")
  await browser.evaluate(`(() => { const text=document.querySelector('.compose-page textarea'); text.value='School notice for selected families'; text.dispatchEvent(new Event('input',{bubbles:true})); })()`)
  await change('sms-parent-selection', 'academic')
  await waitFor("!!document.getElementById('sms-grade-7')")
  await check('sms-grade-7'); await check('sms-stream-81')
  await change('sms-fee-condition', 'above')
  await waitFor("!!document.getElementById('sms-balance-above')")
  await change('sms-balance-above', '5000', 'input')
  await waitFor("document.querySelector('.compose-page').innerText.includes('Review recipients')")
  await browser.evaluate("document.querySelector('.compose-page details').open=true")
  await inspect('mixed-grades-threshold')
  for (const mode of ['students', 'parents']) {
    await change('sms-parent-selection', mode)
    await waitFor("!!document.getElementById('sms-record-search')")
    await change('sms-record-search', 'Alexandria', 'input')
    await waitFor("!!document.querySelector('[aria-label=\"Search results\"] button')")
    await browser.evaluate("document.querySelector('[aria-label=\"Search results\"] button').click()")
    await inspect(`selected-${mode}`)
  }
  await change('compose-message-type', 'fee_balance_reminder')
  await waitFor("!!document.getElementById('fee-reminder-confirm')")
  await change('sms-parent-selection', 'academic')
  await check('sms-grade-7'); await check('sms-stream-81')
  await waitFor("document.querySelector('.compose-page').innerText.includes('Personalized messages:')")
  await browser.evaluate("document.querySelector('.compose-page details').open=true")
  await inspect('personalized-fees')
  assert.equal(calls.some(call => call.path === 'compose/' || call.path === 'campaigns/'), false)
  assert.deepEqual(browser.errors, [])
  await writeFile(`${output}/results.json`, JSON.stringify({ checks, errors: browser.errors, submittedCampaigns: 0 }, null, 2))
  console.log(JSON.stringify({ checks: checks.length, errors: browser.errors, submittedCampaigns: 0 }))
} catch (error) {
  console.error(JSON.stringify({ calls, errors: browser.errors, page: await browser.evaluate('({url:location.href,text:document.body.innerText.slice(0,1200)})') }))
  await browser.screenshot(`${output}/failure.png`)
  throw error
} finally { await browser.close() }
