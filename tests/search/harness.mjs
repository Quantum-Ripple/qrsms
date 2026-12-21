// Render the real portal AppBars and resolve their real route definitions.
import fs from 'node:fs/promises'
import vm from 'node:vm'
import * as vue from 'vue'
import * as routing from 'vue-router'
import { compileScript, parse } from '@vue/compiler-sfc'

export async function harness(role = 'principal') {
  const handlers = new Map(), calls = [], timers = new Map(), modules = new Map()
  let timerId = 0
  const auth = vue.reactive({ user: { id: 1, school: 10, role, teaching_assignments: [] }, sessionGeneration: 0 })
  const child = { children: [{ id: 11 }, { id: 22 }], selectedId: 11, async load() {}, select(id) { this.selectedId = id } }
  const document = { activeElement: null,
    addEventListener(name, fn) { if (!handlers.has(name)) handlers.set(name, new Set()); handlers.get(name).add(fn) },
    removeEventListener(name, fn) { handlers.get(name)?.delete(fn) },
  }
  const previousDocument = globalThis.document
  globalThis.document = document
  const api = { get(path, config) { return new Promise((resolve, reject) => calls.push({ path, ...config, resolve, reject })) } }
  const context = vm.createContext({ document, window: { addEventListener: document.addEventListener, removeEventListener: document.removeEventListener }, AbortController,
    setTimeout(fn) { const id = ++timerId; timers.set(id, fn); return id }, clearTimeout(id) { timers.delete(id) } })
  const emptyComponent = { render: () => null }
  function synthetic(key, exports) {
    if (!modules.has(key)) modules.set(key, new vm.SyntheticModule(Object.keys(exports), function () {
      for (const [name, value] of Object.entries(exports)) this.setExport(name, value)
    }, { context }))
    return modules.get(key)
  }
  async function load(url) {
    if (!/\.[a-z]+$/i.test(url.pathname)) url = new URL(url.href + '.js')
    if (modules.has(url.href)) return modules.get(url.href)
    if (url.pathname.endsWith('.css')) return synthetic(url.href, {})
    if (url.pathname.endsWith('/api/axios.js')) return synthetic('api', { default: api })
    if (url.pathname.endsWith('/authStore.js')) return synthetic('auth', { useAuthStore: () => auth })
    if (url.pathname.endsWith('/schoolContextStore.js')) return synthetic('school', { useSchoolContextStore: () => ({ selected: { school_id: 10 }, assignments: [{ school_id: 10 }], schoolId: 10, scopeKey: '1:10:0' }) })
    if (url.pathname.endsWith('/childStore.js')) return synthetic('child', { useChildStore: () => child })
    if (url.pathname.endsWith('/academicContextStore.js')) return synthetic('academic', { academicIdentity: user => user?.id ? `${user.school?.id ?? user.school_id ?? user.school}:${user.id}:${user.role}:${auth.sessionGeneration}` : '', useAcademicContextStore: () => ({ async init() {}, clear() {} }) })
    if (url.pathname.endsWith('/classStore.js')) return synthetic('class', { useClassStore: () => ({ activeClass: null, setClass() {}, clearClass() {} }) })
    if (url.pathname.endsWith('.vue') && !url.pathname.endsWith('/AppBar.vue')) return synthetic(url.href, { default: emptyComponent })
    let source = await fs.readFile(url, 'utf8')
    if (url.pathname.endsWith('.vue')) source = compileScript(parse(source).descriptor, { id: url.href, inlineTemplate: true }).content
    const module = new vm.SourceTextModule(source, { context, identifier: url.href,
      importModuleDynamically: async specifier => {
        const result = await load(specifier.startsWith('@/') ? new URL('../../src/' + specifier.slice(2), import.meta.url) : new URL(specifier, url))
        if (result.status === 'unlinked') await result.link(() => { throw new Error('Unexpected synthetic import') })
        if (result.status !== 'evaluated') await result.evaluate()
        return result
      } })
    modules.set(url.href, module)
    await module.link(specifier => {
      if (specifier === 'vue') return synthetic('vue', { ...vue, Transition: vue.BaseTransition })
      if (specifier === 'vue-router') return synthetic('router', routing)
      return load(specifier.startsWith('@/') ? new URL('../../src/' + specifier.slice(2), import.meta.url) : new URL(specifier, url))
    })
    return module
  }
  const portals = { principal: 'principals', teacher: 'teachers', finance: 'finance', parent: 'parents', student: 'students' }
  const prefixes = { principal: '/principal', teacher: '/teachers', finance: '/finance', parent: '/parent', student: '/student' }
  const routes = []
  for (const [key, portal] of Object.entries(portals)) {
    const module = await load(new URL('../../src/portals/' + portal + '/routes.js', import.meta.url))
    await module.evaluate()
    routes.push({ path: prefixes[key], component: emptyComponent, children: module.namespace.default })
  }
  const router = routing.createRouter({ history: routing.createMemoryHistory(), routes })
  const portal = portals[role === 'admin' ? 'principal' : role]
  await router.push(prefixes[role === 'admin' ? 'principal' : role]); await router.isReady()
  const component = await load(new URL('../../src/portals/' + portal + '/components/AppBar.vue', import.meta.url))
  await component.evaluate()
  const nodes = root => [root, ...root.children.flatMap(nodes)]
  function element(type, text = '') {
    const node = { type, text, children: [], parent: null, props: {}, addEventListener() {}, removeEventListener() {},
      focus() { document.activeElement = node }, blur() { document.activeElement = null }, scrollIntoView() {},
      contains(target) { return nodes(node).includes(target) }, closest() { return null },
      querySelector(selector) { return nodes(node).find(item => '#' + item.props.id === selector) } }
    return node
  }
  const renderer = vue.createRenderer({
    createElement: element, createText: text => element('#text', text), createComment: text => element('#comment', text),
    insert(node, parent, anchor = null) { if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1); node.parent = parent;
      const index = anchor ? parent.children.indexOf(anchor) : -1; if (index < 0) parent.children.push(node); else parent.children.splice(index, 0, node) },
    remove(node) { node.parent?.children.splice(node.parent.children.indexOf(node), 1) },
    insertStaticContent(text, parent) { const node = element('#static', text); node.parent = parent; parent.children.push(node); return [node, node] },
    setElementText(node, text) { node.text = text; node.children = [] }, setText(node, text) { node.text = text },
    parentNode: node => node.parent, nextSibling: node => node.parent?.children[node.parent.children.indexOf(node) + 1],
    patchProp(node, key, old, value) { node.props[key] = value; if (key === 'value') node.value = value },
  })
  const root = element('root'), app = renderer.createApp(component.namespace.default)
  app.use(router); app.mount(root)
  const all = predicate => nodes(root).filter(predicate)
  const settle = async () => { await new Promise(resolve => setImmediate(resolve)); await vue.nextTick() }
  await settle()
  const input = () => all(node => node.type === 'input' && node.props.role === 'combobox')[0]
  const event = (key, extra = {}) => ({ key, preventDefault() {}, ...extra })
  const navigation = modules.get(new URL('../../src/search/navigation.js', import.meta.url).href).namespace
  return { auth, child, calls, router, root, all, input, document, navigation, settle,
    text: () => nodes(root).map(node => node.text).join(''),
    async type(query) { input().props['onUpdate:modelValue'](query); await settle() },
    async shortcut(extra = {}) { for (const fn of handlers.get('keydown') || []) fn(event('k', { ctrlKey: true, ...extra })); await settle() },
    async key(key) { all(node => node.props.class === 'qr-search-wrap')[0].props.onKeydown(event(key)); await settle() },
    async outside() { for (const fn of handlers.get('pointerdown') || []) fn({ target: element('div') }); await settle() },
    async flush() { const pending = [...timers.values()]; timers.clear(); for (const fn of pending) fn(); await settle() },
    async unmount() { app.unmount(); await settle(); globalThis.document = previousDocument },
  }
}
