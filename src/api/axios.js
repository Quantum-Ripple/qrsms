import axios from "axios"
import { useAuthStore } from "@/stores/authStore"
import { captureSchoolRequest, validateSchoolRequest, finishSchoolRequest, schoolAccessDenied } from '../schoolContext/transport.js'



const BASE_URL = import.meta.env?.VITE_API_BASE_URL || "https://api.quantumripple.co.ke/api/v1/"
//"https://sms-i0hb.onrender.com/api/v1/"
//"http://localhost:8000/api/v1/"
//"https://api.quantumripple.co.ke/api/v1/"


//this is fun!!!
const api = axios.create({
  baseURL: BASE_URL,
  withCredentials: true, // sends the httpOnly refresh_token cookie
})

// Capture before Axios schedules async interceptors. Retries keep this exact
// selector; they never read a newly selected school after token refresh.
for (const method of ['get', 'head', 'options', 'delete', 'post', 'put', 'patch']) {
  const send = api[method].bind(api)
  const hasBody = ['post', 'put', 'patch'].includes(method)
  api[method] = (url, ...args) => {
    const index = hasBody ? 1 : 0
    const config = captureSchoolRequest(args[index] || {}, method, url)
    if (config._authSession === undefined) config._authSession = useAuthStore().sessionGeneration
    args[index] = config
    try {
      return send(url, ...args).finally(() => finishSchoolRequest(config))
    } catch (error) {
      finishSchoolRequest(config)
      throw error
    }
  }
}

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
    validateSchoolRequest(config)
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
        validateSchoolRequest(config)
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
  response => { validateSchoolRequest(response.config); return response },
  async error => {
    const originalRequest = error.config
    schoolAccessDenied(originalRequest, error)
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
        validateSchoolRequest(originalRequest)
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
