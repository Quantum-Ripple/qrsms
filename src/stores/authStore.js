import { defineStore } from 'pinia'
import api from '@/api/axios'
import router from '../routers'
import { clearAllPendingCompose, clearUserPendingCompose } from '@/utils/composeRetry.js'
import { resetNotificationInbox } from '@/api/notificationInbox'
import { resetPrivateChat } from '@/api/privateChat'

let refreshFlight = null

function clearUserCompose(user) {
  if (user?.id) clearUserPendingCompose(user.id)
  else clearAllPendingCompose()
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    accessToken: null,  // memory only — never persisted
    user: null,          // memory only — never persisted
    ready: false,
    sessionGeneration: 0,
  }),
  getters: {
    isAuthenticated: (s) => !!s.accessToken && !!s.user,
  },
  actions: {
    async login(username, password) {
      this.sessionGeneration += 1
      refreshFlight = null
      const { data } = await api.post('token/', { username, password })
      this.accessToken = data.access
      const { data: user } = await api.get('users/me/')
      this.user = user
      return user
    },
    async refreshAccessToken() {
      if (refreshFlight) return refreshFlight
      const generation = this.sessionGeneration
      const flight = (async () => {
        const { data } = await api.post('token/refresh/') // cookie sent automatically
        if (generation !== this.sessionGeneration) throw new Error('The session changed during refresh.')
        this.accessToken = data.access
        return data.access
      })()
      refreshFlight = flight
      try {
        return await flight
      } finally {
        if (refreshFlight === flight) refreshFlight = null
      }
    },
    async boot() {  // called once on app start / hard refresh
      try {
        await this.refreshAccessToken()
        const { data: user } = await api.get('users/me/')
        this.user = user
      } catch {
        clearUserCompose(this.user)
        resetNotificationInbox()
        resetPrivateChat(null, { logout: true })
        this.accessToken = null
        this.user = null
      } finally {
        this.ready = true
      }
    },
    async logout() {
      const user = this.user
      try { await api.post('logout/') } finally {
        this.sessionGeneration += 1
        refreshFlight = null
        clearUserCompose(user)
        resetNotificationInbox()
        resetPrivateChat(null, { logout: true })
        this.accessToken = null
        this.user = null
        router.push('/login')
      }
    },
    forceLogout() {
      this.sessionGeneration += 1
      refreshFlight = null
      clearUserCompose(this.user)
      resetNotificationInbox()
      resetPrivateChat(null, { logout: true })
      this.accessToken = null
      this.user = null
      router.push('/login')
    },
  },
})
