import { defineStore } from "pinia"
import { useAuthStore } from './authStore'
import { operationalSchoolId } from '@/schoolContext/transport.js'

const storageKey = () => {
  const user = useAuthStore().user
  return `qrsms:activeClass:${user?.id || ''}:${operationalSchoolId(user) || ''}`
}

export const useClassStore = defineStore("classStore", {
  state: () => ({
    activeClass: null
  }),

  actions: {

    loadInitialClass() {
      let saved
      try { saved = JSON.parse(sessionStorage.getItem(storageKey())) } catch { saved = null }
      if (saved && typeof saved === "object") {
        this.activeClass = saved
      }
    },

    setClass(cls) {
      this.activeClass = cls && typeof cls === "object" ? { ...cls } : null

      if (this.activeClass) {
        try { sessionStorage.setItem(storageKey(), JSON.stringify(this.activeClass)) } catch { /* Memory remains available. */ }
      } else {
        try { sessionStorage.removeItem(storageKey()) } catch { /* Memory remains available. */ }
      }
    },

    clearClass() {
      this.activeClass = null
      try { sessionStorage.removeItem(storageKey()) } catch { /* Memory remains available. */ }
    }

  }
})
