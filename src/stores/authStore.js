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
      const generation = this.sessionGeneration
      this.accessToken = null
      this.user = null
      const { data } = await api.post('token/', { username, password })
      if (generation !== this.sessionGeneration) throw new Error('The sign-in was cancelled.')
      if (data.requires_2fa) return data
      return this.completeLogin(data, generation)
    },
    async verifyLoginOTP(challengeId, code) {
      const generation = this.sessionGeneration
      const { data } = await api.post('auth/login/verify-otp/', { challenge_id: challengeId, code })
      return this.completeLogin(data, generation)
    },
    async resendLoginOTP(challengeId) {
      const { data } = await api.post('auth/login/resend-otp/', { challenge_id: challengeId })
      return data
    },
    cancelLogin() {
      this.sessionGeneration += 1
      refreshFlight = null
    },
    async completeLogin(data, generation) {
      if (generation !== this.sessionGeneration) throw new Error('The sign-in was cancelled.')
      if (!data.access) throw new Error('The sign-in response is incomplete.')
      this.accessToken = data.access
      try {
        const { data: user } = await api.get('users/me/')
        if (generation !== this.sessionGeneration) throw new Error('The sign-in was cancelled.')
        this.user = user
        return user
      } catch (error) {
        if (generation === this.sessionGeneration) {
          this.accessToken = null
          this.user = null
        }
        throw error
      }
    },
    async refreshAccessToken() {
      if (refreshFlight) return refreshFlight
      const generation = this.sessionGeneration
      const flight = (async () => {
        const refresh = () => api.post('token/refresh/') // cookie sent automatically
        const { data } = typeof navigator !== 'undefined' && navigator.locks?.request
          ? await navigator.locks.request('qrsms:session-refresh', refresh) : await refresh()
        if (generation !== this.sessionGeneration) throw new Error('The session changed during refresh.')
        let identity
        try {
          identity = JSON.parse(atob(data.access.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).user_id
        } catch { /* The API validates JWTs; old fixtures need not contain a user ID. */ }
        if (identity != null && this.user && String(identity) !== String(this.user.id)) {
          this.forceLogout()
          throw new Error('This browser session changed accounts. Sign in again before continuing.')
        }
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
