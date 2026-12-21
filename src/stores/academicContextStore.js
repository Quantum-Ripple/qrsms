import { operationalRole } from '@/schoolContext/transport.js'
import { defineStore } from 'pinia'
import api from '@/api/axios'
import { useAuthStore } from './authStore'
import { operationalSchoolId, operationalScope } from '@/schoolContext/transport.js'

const flights = new WeakMap()
export function academicIdentity(user = useAuthStore().user) {
  if (!user?.id) return ''
  return `${operationalScope(user)}:${useAuthStore().sessionGeneration ?? 0}`
}
function storageKey() {
  const user = useAuthStore().user
  if (!user?.id) return null
  return `academicContext:${operationalSchoolId(user)}:${user.id}:${user.role}`
}
function savedSelection() {
  try { return JSON.parse(localStorage.getItem(storageKey())) } catch { return null }
}

export const useAcademicContextStore = defineStore('academicContext', {
  state: () => ({ years: [], _currentYearId: null, _currentTermId: null,
    _selectedYearId: null, _selectedTermId: null, officialPeriod: null,
    loaded: false, loading: false, error: '', selectionNotice: '',
    scope: '', generation: 0, fetchedAt: 0 }),
  getters: {
    currentYearId: s => s.scope === academicIdentity() ? s._currentYearId : null,
    currentTermId: s => s.scope === academicIdentity() ? s._currentTermId : null,
    selectedYearId: s => s.scope === academicIdentity() ? s._selectedYearId : null,
    selectedTermId: s => s.scope === academicIdentity() ? s._selectedTermId : null,
    availableYears: s => s.scope === academicIdentity() ? s.years : [],
    allTerms() { return this.availableYears.flatMap(y => y.terms.map(t => ({ ...t, yearId: y.id }))) },
    canSwitchYear: () => ['principal', 'finance', 'admin'].includes(operationalRole(useAuthStore().user)),
    currentAcademicYear() { return this.availableYears.find(y => y.id === this._currentYearId) || null },
    currentTerm() { return this.allTerms.find(t => t.id === this._currentTermId) || null },
    selectedAcademicYear() { return this.availableYears.find(y => y.id === this._selectedYearId) || null },
    selectedTerm() { return this.allTerms.find(t => t.id === this._selectedTermId) || null },
    isViewingCurrentYear: s => s._selectedYearId === s._currentYearId,
    isViewingCurrentTerm: s => s._selectedTermId === s._currentTermId,
    isViewingCurrent() { return this.isViewingCurrentYear && this.isViewingCurrentTerm },
    officialLabel() {
      if (this.officialPeriod?.status === 'inconsistent') return 'Official period needs review'
      if (!this.currentAcademicYear) return 'No official academic year'
      return `${this.currentAcademicYear.year} · ${this.currentTerm?.name || 'No current term'}`
    },
  },
  actions: {
    setOfficialPeriod(period) {
      if (this.scope !== academicIdentity()) return
      this._currentYearId = period.year_id; this._currentTermId = period.term_id; this.officialPeriod = period
    },
    async init({ force = false, maxAge = 60000 } = {}) {
      const scope = academicIdentity()
      if (!scope) { this.clear(); return }
      if (this.scope !== scope) { this.clear(); this.scope = scope }
      const pending = flights.get(this)
      if (!force && pending?.scope === scope) return pending.promise
      if (!force && this.loaded && Date.now() - this.fetchedAt < maxAge) return
      const generation = ++this.generation
      this.loading = true; this.error = ''
      const promise = (async () => {
        try {
          const { data } = await api.get('academic-context/')
          if (this.scope !== scope || academicIdentity() !== scope || generation !== this.generation) return
          if (!Array.isArray(data.years) || data.years.some(y => !Array.isArray(y.terms))) throw Error('Incomplete academic catalog')
          const previous = this.loaded ? { yearId: this._selectedYearId, termId: this._selectedTermId } : savedSelection()
          this.years = data.years
          this._currentYearId = data.current_year_id ?? null
          this._currentTermId = data.current_term_id ?? null
          this.officialPeriod = data.official_period ?? { status: this._currentTermId ? 'configured' : this._currentYearId ? 'year_only' : 'unconfigured' }
          this.restoreOrDefault(previous)
          this.loaded = true; this.fetchedAt = Date.now()
        } catch (error) {
          if (this.scope === scope && academicIdentity() === scope && generation === this.generation) {
            this.error = 'Academic configuration could not be refreshed. Retry before changing the official period.'
          }
          throw error
        } finally {
          if (this.scope === scope && generation === this.generation) this.loading = false
          if (flights.get(this)?.promise === promise) flights.delete(this)
        }
      })()
      flights.set(this, { scope, promise })
      return promise
    },
    defaultTermId(year) {
      if (!year) return null
      // A historical viewing default is separate from the official period.
      if (year.id === this._currentYearId) return this._currentTermId
      return year.terms.at(-1)?.id ?? null
    },
    restoreOrDefault(saved = savedSelection()) {
      this.selectionNotice = ''
      const year = this.availableYears.find(y => y.id === saved?.yearId)
      const term = this.allTerms.find(t => t.id === saved?.termId)
      if (year && (this.canSwitchYear || term?.yearId === year.id)) {
        this._selectedYearId = year.id
        this._selectedTermId = term?.yearId === year.id ? term.id : saved?.termId == null ? null : this.defaultTermId(year)
        if (saved?.termId && !term) this.selectionNotice = 'The previously viewed term is unavailable. Review your selection.'
      } else {
        this._selectedYearId = this._currentYearId
        this._selectedTermId = this._currentTermId
        if (saved?.yearId || saved?.termId) this.selectionNotice = 'The previously viewed period is unavailable. The official period is shown.'
      }
    },
    setYear(id) {
      if (!this.canSwitchYear) return
      const year = this.availableYears.find(y => y.id === Number(id))
      if (!year) return
      this._selectedYearId = year.id; this._selectedTermId = this.defaultTermId(year); this.selectionNotice = ''; this.persist()
    },
    setTerm(id) {
      const term = this.allTerms.find(t => t.id === Number(id))
      if (!term) return
      this._selectedTermId = term.id; this._selectedYearId = term.yearId; this.selectionNotice = ''; this.persist()
    },
    resetToCurrent() {
      this._selectedYearId = this._currentYearId; this._selectedTermId = this._currentTermId; this.selectionNotice = ''; this.persist()
    },
    persist() {
      if (this.scope !== academicIdentity()) return
      try { localStorage.setItem(storageKey(), JSON.stringify({ yearId: this._selectedYearId, termId: this._selectedTermId })) } catch { /* Viewing still works without storage. */ }
    },
    clear() { const generation = this.generation + 1; flights.delete(this); this.$reset(); this.generation = generation },
  },
})
