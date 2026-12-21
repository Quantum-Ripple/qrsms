// Exercise actual Vue SFCs with Vue's existing renderer and controlled visibility.
// This is a component test, not a browser/layout or native networking test.
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { webcrypto } from 'node:crypto'
import * as vue from 'vue'
import * as vueRouter from 'vue-router'
import { compileScript, parse } from '@vue/compiler-sfc'
import { createFixture } from './fixture.mjs'

export async function componentHarness({ role = 'parent', routed = false, initialPath, timers = null, recovery = false, moduleMocks = {} } = {}) {
  const fixture = createFixture()
  function events(extra = {}) {
    const handlers = new Map()
    return { ...extra, addEventListener(name, callback) {
      if (!handlers.has(name)) handlers.set(name, new Set())
      handlers.get(name).add(callback)
    }, removeEventListener(name, callback) { handlers.get(name)?.delete(callback) },
    dispatch(name) { for (const callback of handlers.get(name) || []) callback() } }
  }
  const document = events({ visibilityState: 'visible' })
  const previousDocument = globalThis.document
  globalThis.document = document // Vue's built-in v-model directive checks activeElement.
  const window = events({ location: { origin: 'http://synthetic.test' },
    setInterval: timers?.setInterval || setInterval, clearInterval: timers?.clearInterval || clearInterval })
  const navigator = { onLine: true }
  const observed = new Map()
  window.IntersectionObserver = class {
    constructor(callback) { this.callback = callback }
    observe(element) { observed.set(element, this) }
    unobserve(element) { observed.delete(element) }
    disconnect() { for (const [node, observer] of observed) if (observer === this) observed.delete(node) }
  }
  const auth = vue.reactive({ user: { id: 1, school_id: 10, role }, cancelLogin() {} })
  const saved = new Map()
  const context = vm.createContext({ document, window, navigator, AbortController, crypto: webcrypto, URL, Date: timers?.Date || Date,
    queueMicrotask, setTimeout: timers?.setTimeout || setTimeout, clearTimeout: timers?.clearTimeout || clearTimeout,
    setInterval: timers?.setInterval || setInterval, clearInterval: timers?.clearInterval || clearInterval,
    IntersectionObserver: window.IntersectionObserver,
    localStorage: { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value),
      removeItem: key => saved.delete(key), key: index => [...saved.keys()][index], get length() { return saved.size } },
    sessionStorage: { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value),
      removeItem: key => saved.delete(key), key: index => [...saved.keys()][index], get length() { return saved.size } } })
  const modules = new Map()
  function synthetic(key, exports) {
    if (!modules.has(key)) modules.set(key, new vm.SyntheticModule(Object.keys(exports), function () {
      for (const [name, value] of Object.entries(exports)) this.setExport(name, value)
    }, { context }))
    return modules.get(key)
  }
  async function load(url) {
    if (!/\.[a-z]+$/i.test(url.pathname)) url = new URL(url.href + '.js')
    if (url.pathname.endsWith('/src/api/axios.js')) return synthetic('api', { default: fixture.api })
    if (url.pathname.endsWith('/src/stores/authStore.js')) return synthetic('auth', { useAuthStore: () => auth })
    if (modules.has(url.href)) return modules.get(url.href)
    let source = await readFile(url, 'utf8')
    if (url.pathname.endsWith('.vue')) source = compileScript(parse(source).descriptor, { id: url.href, inlineTemplate: true }).content
    const module = new vm.SourceTextModule(source, { context, identifier: url.href,
      importModuleDynamically: async specifier => {
        const imported = await load(new URL(specifier, url))
        if (imported.status !== 'evaluated') await imported.evaluate()
        return imported
      } })
    modules.set(url.href, module)
    await module.link(specifier => {
      if (Object.hasOwn(moduleMocks, specifier)) return synthetic('mock:' + specifier, moduleMocks[specifier])
      // CSS transitions require a browser; retain Vue's transition lifecycle.
      if (specifier === 'vue') return synthetic('vue', { ...vue, Transition: vue.BaseTransition })
      if (specifier === 'vue-router') return synthetic('vue-router', vueRouter)
      if (specifier === '@/api/axios') return synthetic('api', { default: fixture.api })
      if (specifier === '@/stores/authStore' || specifier === '@/stores/authStore.js') return synthetic('auth', { useAuthStore: () => auth })
      if (specifier.startsWith('@/')) return load(new URL('../../src/' + specifier.slice(2), import.meta.url))
      return load(new URL(specifier, url))
    })
    return module
  }
  // Prime the dependency shared by several independently linked SFC graphs.
  // Concurrent VM linking of the same uncached source can otherwise race.
  const transportModule = await load(new URL('../../src/schoolContext/transport.js', import.meta.url))
  await transportModule.evaluate()
  const chatModule = await load(new URL('../../src/api/privateChat.js', import.meta.url))
  await chatModule.evaluate()
  const inboxModule = await load(new URL('../../src/api/notificationInbox.js', import.meta.url))
  await inboxModule.evaluate()
  let router, page
  if (recovery) {
    page = await load(new URL('../../src/views/StaffPassword.vue', import.meta.url))
    await page.evaluate()
    router = vueRouter.createRouter({ history: vueRouter.createMemoryHistory(), routes: [
      { path: '/password-reset', component: page.namespace.default },
      { path: '/login', component: { render: () => vue.h('p', 'Login') } },
    ] })
    await router.push('/password-reset'); await router.isReady()
  } else if (routed) {
    const routesModule = await load(new URL('../../src/communication/routes.js', import.meta.url))
    await routesModule.evaluate()
    const navigation = modules.get(new URL('../../src/communication/navigation.js', import.meta.url).href).namespace
    const prefixes = { principal: '/principal', parent: '/parent', teacher: '/teachers', finance: '/finance' }
    const routes = Object.entries(prefixes).map(([currentRole, path]) => ({ path,
      component: { render: () => vue.h(vueRouter.RouterView) }, children: [
        { path: '', component: { render: () => vue.h('p', 'Portal home') } },
        ...routesModule.namespace.communicationRoutes(currentRole),
      ] }))
    router = vueRouter.createRouter({ history: vueRouter.createMemoryHistory(), routes })
    router.beforeEach(to => navigation.communicationAccess(to, auth.user))
    page = { namespace: { default: { render: () => vue.h(vueRouter.RouterView) } } }
    await router.push(initialPath || prefixes[role] + '/communication'); await router.isReady()
  } else {
    page = await load(new URL('../../src/components/chat/PrivateChatPage.vue', import.meta.url))
    await page.evaluate()
  }
  const chat = modules.get(new URL('../../src/api/privateChat.js', import.meta.url).href).namespace
  function nodes(root) { return [root, ...(root.children || []).flatMap(nodes)] }
  function element(type, text = '') {
    const node = events({ type, tagName: type.toUpperCase(), text, props: {}, dataset: {}, children: [], parent: null, style: {} })
    node.focus = () => { document.activeElement = node }
    node.contains = target => nodes(node).includes(target)
    node.querySelectorAll = () => nodes(node).filter(item => item.props['data-message-id'] !== undefined)
    Object.defineProperty(node, 'options', { get: () => nodes(node).filter(item => item.type === 'option') })
    return node
  }
  const renderer = vue.createRenderer({
    insertStaticContent(text, parent, anchor) {
      const node = element('#static', text); node.parent = parent
      const index = anchor ? parent.children.indexOf(anchor) : -1
      if (index < 0) parent.children.push(node); else parent.children.splice(index, 0, node)
      return [node, node]
    },
    createElement: type => element(type), createText: text => element('#text', text), createComment: text => element('#comment', text),
    insert(node, parent, anchor = null) {
      if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1)
      node.parent = parent
      const index = anchor ? parent.children.indexOf(anchor) : -1
      if (index < 0) parent.children.push(node); else parent.children.splice(index, 0, node)
    },
    remove(node) { if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1) },
    setElementText(node, text) { node.text = text; node.children = [] }, setText(node, text) { node.text = text },
    parentNode: node => node.parent, nextSibling: node => node.parent?.children[node.parent.children.indexOf(node) + 1],
    patchProp(node, key, previous, value) {
      node.props[key] = value
      if (key === 'value') { node.value = value; node._value = value }
      if (key.startsWith('data-')) node.dataset[key.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())] = String(value)
    },
  })
  const root = element('root')
  const text = node => node.text + node.children.map(text).join('')
  const all = predicate => nodes(root).filter(predicate)
  const button = label => all(node => node.type === 'button' && text(node).trim() === label)[0]
  const settle = async () => { await new Promise(resolve => setImmediate(resolve)); await vue.nextTick() }
  let app
  return { fixture, auth, chat, inbox: inboxModule.namespace, router, load, document, window, navigator, root, all, text, button, settle,
    mount(extra = null) { app = renderer.createApp(extra || page.namespace.default); if (router) app.use(router); app.mount(root) },
    async unmount() { app?.unmount(); await settle(); chat.resetPrivateChat(null, { logout: true }); globalThis.document = previousDocument },
    display(ids) {
      for (const [node, observer] of [...observed]) if (ids.includes(Number(node.dataset.messageId))) {
        observer.callback([{ target: node, isIntersecting: true, intersectionRatio: 1 }])
      }
    },
  }
}
