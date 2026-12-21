import { defineStore } from 'pinia'
import { watch } from 'vue'
import api from '@/api/axios'
import { useAuthStore } from './authStore'
import { useAcademicContextStore } from './academicContextStore'
import { useClassStore } from './classStore'
import { resetNotificationInbox } from '@/api/notificationInbox'
import { resetPrivateChat } from '@/api/privateChat'
import { bindSchoolTransport, abortSchoolReads, pendingSchoolWrites, managementIdentity } from '@/schoolContext/transport.js'

let queryClient = null
const flights = new WeakMap()
const storageKey = user => `qrsms:school-context:${user.id}:${user.role}`
const savedSchool = user => { try { return Number(sessionStorage.getItem(storageKey(user))) || null } catch { return null } }

export const useSchoolContextStore = defineStore('schoolContext', {
  state: () => ({ actorId: null, assignments: [], oversightAssignments: [], features: {}, workspace: 'principal', selected: null, generation: 0,
    loaded: false, loading: false, switching: false, dirty: false, pendingWrites: 0, error: '' }),
  getters: {
    schoolId: s => s.workspace === 'principal' ? s.selected?.school_id ?? null : null,
    schoolName: s => s.selected?.school_name || '',
    scopeKey: s => `${s.actorId ?? ''}:${s.workspace}:${s.selected?.school_id ?? ''}:${s.generation}`,
    canOversee: s => !!s.features.director && s.oversightAssignments.length > 0,
    canReport: s => !!s.features.institutional_reporting && s.assignments.length > 1,
  },
  actions: {
    resetWorkspace() {
      abortSchoolReads()
      queryClient?.cancelQueries().catch(() => {})
      queryClient?.clear()
      useAcademicContextStore().clear()
      useClassStore().clearClass()
      resetNotificationInbox()
      resetPrivateChat(null)
    },
    reset() {
      this.resetWorkspace()
      flights.delete(this)
      const generation = this.generation + 1
      this.$reset()
      this.generation = generation
    },
    async init({ select = true, force = false } = {}) {
      const auth = useAuthStore(), user = auth.user
      if (!managementIdentity(user)) return
      if (this.actorId !== user.id) { this.reset(); this.actorId = user.id }
      if (this.loaded && !force) return
      const existing = flights.get(this)
      if (existing) return existing
      const actorId = user.id, authGeneration = auth.sessionGeneration
      this.loading = true; this.error = ''
      const flight = (async () => {
        const { data } = await api.get('school-access/contexts/')
        if (auth.user?.id !== actorId || auth.sessionGeneration !== authGeneration) return
        if (!Array.isArray(data.assignments)) throw new Error('Authorized schools could not be loaded.')
        this.assignments = data.assignments.filter(row => Number.isInteger(Number(row.school_id)) && ['principal', 'director'].includes(row.role) && (!row.capability || row.capability === 'principal'))
        this.oversightAssignments = (data.oversight_assignments || []).filter(row => row.role === 'director' && row.capability === 'director')
        this.features = data.features || {}
        this.loaded = true
        if (select) {
          const remembered = savedSchool(user)
          const target = this.assignments.find(row => Number(row.school_id) === remembered) ||
            this.assignments.find(row => Number(row.school_id) === Number(data.default_school_id)) || this.assignments[0]
          if (target) await this.selectValidated(target)
          else this.error = 'No school access is available. Contact Quantum Ripple platform administration.'
        }
      })().catch(error => {
        if (auth.user?.id === actorId) this.error = error.response?.data?.detail || error.message || 'School access could not be loaded.'
        throw error
      }).finally(() => { if (flights.get(this) === flight) { flights.delete(this); this.loading = false } })
      flights.set(this, flight)
      return flight
    },
    async selectValidated(target) {
      const auth = useAuthStore(), actorId = auth.user?.id, generation = auth.sessionGeneration
      const { data } = await api.get('school-access/context/', { _schoolTarget: target.school_id, _schoolValidation: true, _schoolWorkspace: 'principal',
        headers: { 'X-School-ID': String(target.school_id) } })
      if (actorId !== auth.user?.id || generation !== auth.sessionGeneration) return false
      if (Number(data.school_id) !== Number(target.school_id) || (data.capability || data.role) !== 'principal') throw new Error('The authorized school response did not match the selection.')
      this.resetWorkspace()
      this.generation += 1
      this.workspace = 'principal'
      this.selected = { ...target, ...data }
      this.dirty = false
      try { sessionStorage.setItem(storageKey(auth.user), String(target.school_id)) } catch { /* Tab memory still works. */ }
      return true
    },
    async switchSchool(id) {
      if (this.switching || (this.workspace === 'principal' && Number(id) === Number(this.schoolId))) return false
      const target = this.assignments.find(row => Number(row.school_id) === Number(id))
      if (!target) return false
      if (pendingSchoolWrites()) { this.error = 'Wait for the current operation to finish before switching schools.'; return false }
      if (this.dirty && !window.confirm('Discard unsaved changes and switch schools?')) return false
      this.switching = true; this.error = ''
      try {
        return await this.selectValidated(target)
      } catch (error) {
        this.error = error.response?.data?.detail || error.message || 'School access could not be validated.'
        return false
      } finally { this.switching = false }
    },
    async enterWorkspace(workspace, schoolId = null) {
      if (!['principal', 'director', 'principal-reports'].includes(workspace)) return false
      if (workspace === 'principal') {
        const target = schoolId || this.selected?.school_id || this.assignments[0]?.school_id
        if (this.workspace === 'principal' && Number(target) === Number(this.schoolId)) return true
        return this.switchSchool(target)
      }
      if (this.workspace === workspace) return true
      if (this.switching || (workspace === 'director' ? !this.canOversee : !this.canReport)) return false
      if (pendingSchoolWrites()) { this.error = 'Wait for the current operation to finish before changing workspace.'; return false }
      if (this.dirty && !window.confirm('Discard unsaved changes and change workspace?')) return false
      this.switching = true; this.error = ''
      const auth = useAuthStore(), actor = auth.user?.id, generation = auth.sessionGeneration
      try {
        const target = (workspace === 'director' ? this.oversightAssignments : this.assignments)[0]
        const capability = workspace === 'director' ? 'director' : 'principal'
        const { data } = await api.get('school-access/context/', { _schoolValidation: true, _schoolTarget: target.school_id, _schoolWorkspace: capability })
        if (actor !== auth.user?.id || generation !== auth.sessionGeneration) return false
        if (data.capability !== capability || Number(data.school_id) !== Number(target.school_id)) throw new Error('The workspace authority could not be verified.')
        this.resetWorkspace(); this.generation++; this.workspace = workspace; this.dirty = false
        return true
      } catch (error) {
        this.error = error.response?.data?.detail || error.message || 'Workspace access could not be validated.'
        return false
      } finally { this.switching = false }
    },
    async accessDenied(context) {
      if (context.actorId !== this.actorId || Number(context.schoolId) !== Number(this.schoolId) || context.generation !== this.generation) return
      this.resetWorkspace()
      this.generation += 1; this.selected = null
      this.assignments = []; this.oversightAssignments = []; this.loaded = false
      try { await this.init({ select: false, force: true }) } catch { /* Visible access error remains. */ }
      this.error = 'Access to the selected school changed. Choose an authorized school before continuing. The previous operation has not been retried.'
    },
  },
})

export function configureSchoolWorkspace(client) {
  queryClient = client
  const store = useSchoolContextStore(), auth = useAuthStore()
  bindSchoolTransport({
    capture: () => managementIdentity(auth.user) ? {
      actorId: auth.user.id, schoolId: store.schoolId, schoolName: store.schoolName,
      generation: store.generation, authGeneration: auth.sessionGeneration, workspace: store.workspace, switching: store.switching,
    } : null,
    isCurrent: context => auth.user?.id === context.actorId && auth.sessionGeneration === context.authGeneration &&
      store.generation === context.generation && store.workspace === context.workspace && Number(store.schoolId) === Number(context.schoolId),
    flightsChanged: count => { store.pendingWrites = count },
    denied: context => { void store.accessDenied(context) },
  })
  watch(() => [auth.user?.id, auth.user?.role, auth.sessionGeneration], () => store.reset(), { flush: 'sync' })
  return store
}
