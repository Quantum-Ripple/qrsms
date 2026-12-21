// Dependency-free browser driver for the responsive checks. Uses an installed
// Chromium (CHROME_PATH can point to Chrome or Edge) and the DevTools protocol.
import { spawn } from 'node:child_process'
import { access, mkdir, mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

export async function launchBrowser() {
  const candidates = [process.env.CHROME_PATH]
  if (process.env.LOCALAPPDATA) {
    const cached = path.join(process.env.LOCALAPPDATA, 'ms-playwright')
    for (const entry of (await readdir(cached).catch(() => [])).filter(name => /^chromium-\d+$/.test(name)).sort().reverse()) {
      candidates.push(path.join(cached, entry, 'chrome-win64/chrome.exe'), path.join(cached, entry, 'chrome-win/chrome.exe'))
    }
  }
  for (const root of [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)']].filter(Boolean)) {
    candidates.push(path.join(root, 'Google/Chrome/Application/chrome.exe'), path.join(root, 'Microsoft/Edge/Application/msedge.exe'))
  }
  candidates.push('/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
  let executable
  for (const candidate of candidates.filter(Boolean)) {
    try { await access(candidate); executable=candidate; break } catch { /* Try the next installed browser. */ }
  }
  if (!executable) throw new Error('Set CHROME_PATH to an installed Chromium, Chrome, or Edge executable.')
  const profile = await mkdtemp(path.join(tmpdir(), 'qrsms-responsive-'))
  const relativeProfile = path.relative(path.resolve(tmpdir()), path.resolve(profile))
  if (relativeProfile.startsWith('..') || path.isAbsolute(relativeProfile) || !relativeProfile.startsWith('qrsms-responsive-'))
    throw new Error('Unexpected browser temporary directory')
  const child = spawn(executable, ['--headless=new', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'],
  { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
  const endpoint = await new Promise((resolve, reject) => {
    let output = ''
    child.on('error', reject)
    child.stderr.on('data', data => {
      output += data
      const match = output.match(/DevTools listening on (ws:\/\/[^\s]+)/)
      if (match) resolve(match[1])
    })
    child.on('exit', code => reject(new Error(`Chromium exited with ${code}: ${output}`)))
  })
  const socket = new WebSocket(endpoint)
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  let sequence = 0
  const pending = new Map(), listeners = new Map()
  socket.onmessage = event => {
    const message = JSON.parse(event.data)
    if (message.id) {
      const request = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) request?.reject(new Error(JSON.stringify(message.error)))
      else request?.resolve(message.result)
    } else for (const handler of listeners.get(message.method) || []) handler(message.params, message.sessionId)
  }
  function send(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const id = ++sequence
      pending.set(id, { resolve, reject })
      socket.send(JSON.stringify({ id, method, params, sessionId }))
    })
  }
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
  const command = (method, params) => send(method, params, sessionId)
  await command('Page.enable')
  await command('Runtime.enable')
  const errors = []
  listeners.set('Runtime.exceptionThrown', [event => errors.push(event.exceptionDetails.exception?.description || event.exceptionDetails.text)])
  return {
    command, errors,
    async newTab() {
      const target = await send('Target.createTarget', { url: 'about:blank' })
      const attached = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true })
      const tabCommand = (method, params) => send(method, params, attached.sessionId)
      await tabCommand('Page.enable'); await tabCommand('Runtime.enable')
      return {
        command: tabCommand,
        on(name, handler) {
          if (!listeners.has(name)) listeners.set(name, [])
          listeners.get(name).push((params, id) => { if (id === attached.sessionId) handler(params) })
        },
        async evaluate(expression) {
          const result = await tabCommand('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
          if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text)
          return result.result.value
        },
      }
    },
    on(name, handler) { if (!listeners.has(name)) listeners.set(name, []); listeners.get(name).push(handler) },
    async evaluate(expression) {
      const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text)
      return result.result.value
    },
    async viewport(width, height, deviceScaleFactor = 1) {
      await command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false })
    },
    async screenshot(filename) {
      await mkdir(path.dirname(filename), { recursive: true })
      const { data } = await command('Page.captureScreenshot', { format: 'png' })
      const { writeFile } = await import('node:fs/promises')
      await writeFile(filename, Buffer.from(data, 'base64'))
    },
    async close() {
      await send('Browser.close').catch(() => {})
      socket.close()
      await new Promise(resolve => { if (child.exitCode !== null) resolve(); else child.once('exit', resolve) })
      await rm(profile, { recursive: true, force: true, maxRetries: 5 }).catch(() => {})
    },
  }
}
