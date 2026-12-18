import axios from "axios"
import { useAuthStore } from "@/stores/authStore"



const BASE_URL ="https://api.quantumripple.co.ke/api/v1/"
//"https://sms-i0hb.onrender.com/api/v1/"
//"http://localhost:8000/api/v1/"
//"https://api.quantumripple.co.ke/api/v1/"



const api = axios.create({
  baseURL: BASE_URL,
  withCredentials: true, // sends the httpOnly refresh_token cookie
})

function isTokenRequest(config) {
  return /(?:^|\/)token\/(?:refresh\/)?(?:\?|$)/.test(config.url || '')
}

function isPublicRecovery(config) {
  return /(?:^|\/)auth\/(?:login\/(?:verify-otp|resend-otp)|password-reset\/(?:request|verify|confirm)|(?:staff|parent)\/(?:request-otp|verify-otp|set-password))\/(?:\?|$)/.test(config.url || '')
}

function expiresSoon(token) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const { exp } = JSON.parse(atob(payload))
    return Number.isFinite(exp) && exp * 1000 <= Date.now() + 30000
  } catch {
    return false // The API remains authoritative for malformed/revoked tokens.
  }
}

function refreshFailed(auth, error) {
  if ([401, 403].includes(error.response?.status) && (auth.accessToken || auth.user)) auth.forceLogout()
}

api.interceptors.request.use(
  async (config) => {
    const auth = useAuthStore()
    if (isPublicRecovery(config)) {
      config.headers = config.headers || {}
      delete config.headers.Authorization
      return config
    }
    if (isTokenRequest(config)) return config
    if (config._authSession === undefined) config._authSession = auth.sessionGeneration
    if (config._authSession !== auth.sessionGeneration) throw new Error('The session changed before this request could be sent.')
    if (auth.accessToken && expiresSoon(auth.accessToken)) {
      try {
        await auth.refreshAccessToken()
        if (config._authSession !== auth.sessionGeneration) throw new Error('The session changed during refresh.')
      } catch (error) {
        refreshFailed(auth, error)
        throw error
      }
    }
    config.headers = config.headers || {}
    if (auth.accessToken) {
      config.headers.Authorization = `Bearer ${auth.accessToken}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

api.interceptors.response.use(
  response => response,
  async error => {
    const originalRequest = error.config
    if (originalRequest && isPublicRecovery(originalRequest)) return Promise.reject(error)
    if (originalRequest?._authSession !== undefined && originalRequest._authSession !== useAuthStore().sessionGeneration) {
      return Promise.reject(error)
    }

    if (error.response?.status === 401 && originalRequest?._retry) {
      const auth = useAuthStore()
      if (originalRequest.headers?.Authorization === `Bearer ${auth.accessToken}`) refreshFailed(auth, error)
    }

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isTokenRequest(originalRequest)) {
      const auth = useAuthStore()
      // Public requests and failed sign-ins must not start refresh loops.
      if (!auth.accessToken) return Promise.reject(error)
      originalRequest._retry = true
      try {
        // Another request may already have refreshed while this response was
        // in flight. All other refreshes share the auth store's single promise.
        const sentToken = originalRequest.headers?.Authorization
        const newAccessToken = sentToken !== `Bearer ${auth.accessToken}`
          ? auth.accessToken : await auth.refreshAccessToken()
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`
        return api(originalRequest)
      } catch (err) {
        refreshFailed(auth, err)
        return Promise.reject(err)
      }
    }

    return Promise.reject(error)
  }
)

export default api
