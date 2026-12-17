import assert from 'node:assert/strict'
import { writeFile, mkdir } from 'node:fs/promises'
import { launchBrowser } from './browser.js'
import { fixture } from './fixtures.js'

const base = process.env.RESPONSIVE_URL || 'http://127.0.0.1:5173'
const phase = process.argv.includes('--before') ? 'before' : 'after'
const output = `tests/responsive/artifacts/${phase}`
const browser = await launchBrowser()
let role = 'principal', state = 'populated'
const results = [], failures = [], requests = new Set()
try {
  browser.on('Fetch.requestPaused', async ({ requestId, request }) => {
    requests.add(new URL(request.url).pathname)
    const headers = [
      { name: 'Content-Type', value: 'application/json' },
      { name: 'Access-Control-Allow-Origin', value: base },
      { name: 'Access-Control-Allow-Credentials', value: 'true' },
      { name: 'Access-Control-Allow-Headers', value: 'authorization,content-type' },
      { name: 'Access-Control-Allow-Methods', value: 'GET,POST,OPTIONS' },
    ]
    const response = state === 'error' && !/token|users\/me|academic-context/.test(request.url)
      ? { responseCode: 503, body: { detail: 'Fixture service unavailable' } }
      : { responseCode: 200, body: fixture(request.url, role, state) }
    await browser.command('Fetch.fulfillRequest', { requestId, responseCode: response.responseCode, responseHeaders: headers,
      body: Buffer.from(JSON.stringify(response.body)).toString('base64') })
  })
  await browser.command('Fetch.enable', { patterns: [{ urlPattern: '*://localhost:8000/*' }] })
  const settle = () => browser.evaluate(`new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))`)
  async function waitFor(expression) {
    for (let i = 0; i < 100; i++) {
      if (await browser.evaluate(expression)) return
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    throw new Error(`Timed out: ${expression}`)
  }
  for (role of ['principal', 'finance']) {
    await browser.viewport(1280, 720)
    await browser.command('Page.navigate', { url: `${base}/${role}` })
    await waitFor(`!!document.querySelector('#${role}-content canvas, #${role}-content .apexcharts-canvas')`)
    await new Promise(resolve => setTimeout(resolve, 600))
    const pages = role === 'principal' ? ['', '/students', '/teachers', '/pr/parents', '/attendance-management', '/principal/finance/transactions', '/configurations', '/promotions']
      : ['', '/invoices', '/payments-register', '/school-fees/fee-structure', '/transport-billing', '/payroll', '/how-to-pay']
    for (const page of pages) {
      const route = `/${role}${page}`
      await browser.evaluate(`document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(${JSON.stringify(route)})`)
      await waitFor(`location.pathname === ${JSON.stringify(route)}`)
      await settle()
      await new Promise(resolve => setTimeout(resolve, 150))
      for (const [width,height] of [[360,640],[390,844],[430,932],[768,1024],[1024,768],[1024,600],[1280,720],[1280,1024],[1366,768],[1440,900],[1920,1080],[2560,1440]]) {
        await browser.viewport(width, height)
        await settle()
        const metrics = await browser.evaluate(`(() => {
          const main=document.querySelector('#${role}-content');
          return { document: document.documentElement.scrollWidth - innerWidth,
            content: main.scrollWidth - main.clientWidth,
            title: main.innerText.slice(0,80),
            header: document.querySelector('.qr-appbar').scrollWidth - document.querySelector('.qr-appbar').clientWidth };
        })()`)
        results.push({ role, route, width, height, ...metrics })
        if (metrics.document > 1 || metrics.content > 1 || metrics.header > 1) failures.push(results.at(-1))
        if (['', '/students', '/invoices'].includes(page) && [360,1024,1280].includes(width))
          await browser.screenshot(`${output}/${role}-${page.slice(1)||'dashboard'}-${width}x${height}.png`)
      }
    }
  }
  await mkdir(output, { recursive: true })
  await writeFile(`${output}/results.json`, JSON.stringify({ results, failures, errors: browser.errors, requests: [...requests] }, null, 2))
  console.log(JSON.stringify({ checks: results.length, failures, errors: browser.errors }, null, 2))
  if (phase !== 'before') {
    assert.equal(failures.length, 0, 'Unexpected horizontal overflow')
    assert.equal(browser.errors.length, 0, JSON.stringify(browser.errors))
  }
} finally {
  await browser.close()
}
