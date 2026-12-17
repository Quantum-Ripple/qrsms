import { launchBrowser } from './browser.js'
import { fixture } from './fixtures.js'

export const base = process.env.RESPONSIVE_URL || 'http://127.0.0.1:5173'
export const router = `document.querySelector('#app').__vue_app__.config.globalProperties.$router`
export async function environment() {
  const browser = await launchBrowser()
  const data = { role: 'principal', state: 'populated' }, consoleErrors = []
  browser.on('Runtime.consoleAPICalled', event => {
    if (event.type === 'error') consoleErrors.push(event.args.map(arg => arg.value || arg.description || '').join(' '))
  })
  browser.on('Fetch.requestPaused', async ({ requestId, request }) => {
    if (request.url.startsWith(base)) return browser.command('Fetch.continueRequest', { requestId })
    if (!request.url.startsWith('http://localhost:8000/'))
      return browser.command('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
    const headers = [
      ['Content-Type', 'application/json'], ['Access-Control-Allow-Origin', base],
      ['Access-Control-Allow-Credentials', 'true'], ['Access-Control-Allow-Headers', 'authorization,content-type'],
      ['Access-Control-Allow-Methods', 'GET,POST,OPTIONS'],
    ].map(([name, value]) => ({ name, value }))
    const boot = /token\/refresh|users\/me|academic-context/.test(request.url)
    const write = !['GET', 'OPTIONS'].includes(request.method) && !boot
    const status = write ? 409 : data.state === 'error' && !boot ? 503 : 200
    await browser.command('Fetch.fulfillRequest', { requestId, responseCode: status, responseHeaders: headers,
      body: Buffer.from(JSON.stringify(status === 200 ? fixture(request.url, data.role, data.state) : { detail: 'Synthetic response' })).toString('base64') })
  })
  await browser.command('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] })
  async function waitFor(expression) {
    for (let i=0;i<100;i++) {
      if (await browser.evaluate(expression)) return
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    throw new Error(`Timed out: ${expression}`)
  }
  async function settle() {
    await browser.evaluate(`new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))`)
    await new Promise(resolve => setTimeout(resolve, 120))
  }
  async function boot(role) {
    data.role = role
    await browser.command('Page.navigate', { url: `${base}/${role}` })
    await waitFor(`!!document.querySelector('#${role}-content')`)
    await settle()
  }
  async function navigate(target) {
    await browser.evaluate(`${router}.push(${JSON.stringify(target)})`)
    await settle()
  }
  return { browser, data, consoleErrors, waitFor, settle, boot, navigate }
}
