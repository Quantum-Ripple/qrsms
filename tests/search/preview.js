// Local browser fixture: real AppBars, deterministic records, no backend calls.
import { createApp, h } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import api from '../../src/api/axios.js'
import { useAuthStore } from '../../src/stores/authStore.js'
import { resolveSearchResult } from '../../src/search/navigation.js'
import Principal from '../../src/portals/principals/components/AppBar.vue'
import Teacher from '../../src/portals/teachers/components/AppBar.vue'
import Finance from '../../src/portals/finance/components/AppBar.vue'
import Parent from '../../src/portals/parents/components/AppBar.vue'
import Student from '../../src/portals/students/components/AppBar.vue'

const role = new URLSearchParams(location.search).get('portal') || 'principal'
const pinia = createPinia()
setActivePinia(pinia)
const auth = useAuthStore()
auth.user = { id: 1, role, school: 10, first_name: 'Search', last_name: 'Preview', teaching_assignments: [] }
auth.accessToken = 'test-fixture'
const records = ['student', 'invoice', 'assignment', 'note', 'announcement'].map((entity_type, index) => ({
  entity_type, id: index + 1, title: ['Amina Mwangi', 'Invoice #2', 'Fractions homework', 'Mathematics notes', 'School meeting'][index],
  description: entity_type === 'student' ? 'Adm. QRS-001' : 'School record', navigation: {},
})).filter(item => resolveSearchResult(item, role))
const destinations = records.map(item => resolveSearchResult(item, role))
const router = createRouter({ history: createMemoryHistory(), routes: [
  { path: '/', component: { render: () => null } },
  ...destinations.map((item, index) => ({ path: '/record/' + index + '/:id?', name: item.name, component: { render: () => null } })),
] })
api.defaults.adapter = async config => {
  if (config.url === 'search/' && config.params.q === 'error') throw new Error('Preview failure')
  const data = config.url === 'search/' ? { results: config.params.q === 'empty' ? [] : records }
    : config.url.includes('academic-context') ? { years: [], current_year: null, current_term: null } : { results: [], unread_count: 0 }
  return { data, status: 200, statusText: 'OK', headers: {}, config }
}
const Component = { principal: Principal, teacher: Teacher, finance: Finance, parent: Parent, student: Student }[role]
createApp({ render: () => h('main', [h(Component, { title: role[0].toUpperCase() + role.slice(1) + ' portal' }),
  h('p', { style: 'padding:24px;color:#64748b;font-size:14px' }, 'Search preview. Try “school”, “empty”, or “error”.')]) }).use(pinia).use(router).mount('#app')
