<script setup>
import { ref, computed, nextTick, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { getErrorMessage } from '@/utils/apiError'

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()

const username = ref('')
const password = ref('')
const showPassword = ref(false)

const error = ref('')
const loading = ref(false)
const agreedToPolicies = ref(false)
const portalRole = ref('student')

const ALLOWED_ROLES = ref(['student'])
const title = ref('Login')

const challengeId = ref('')
const otp = ref('')
const demoCode = ref('')
const isDemoChallenge = ref(false)
const otpInput = ref(null)
const resending = ref(false)
const secondsLeft = ref(0)
const expiresIn = ref(0)
const notice = ref('')
const maskedPhone = ref('')
const deliveryStatus = ref('submitted')
const retryAllowed = ref(true)
let timer = null
let resendDeadline = 0
let codeDeadline = 0
let disposed = false
const canVerify = computed(() => deliveryStatus.value !== 'failed' && /^\d{6}$/.test(otp.value)
  && expiresIn.value > 0 && !loading.value && !resending.value)

function updateDeadlines() {
  secondsLeft.value = Math.max(0, Math.ceil((resendDeadline - Date.now()) / 1000))
  expiresIn.value = Math.max(0, Math.ceil((codeDeadline - Date.now()) / 1000))
  if (expiresIn.value === 0) demoCode.value = ''
}

async function applyChallenge(data) {
  challengeId.value = data.challenge_id
  otp.value = ''
  isDemoChallenge.value = data.delivery_mode === 'demo'
  demoCode.value = isDemoChallenge.value && /^\d{6}$/.test(data.demo_code || '') ? data.demo_code : ''
  password.value = ''
  notice.value = data.detail || 'Enter the verification code sent to your registered phone.'
  maskedPhone.value = data.masked_phone || ''
  deliveryStatus.value = data.delivery_status || (data.delivery_failed && data.expires_in === 0 ? 'failed' : 'submitted')
  retryAllowed.value = data.retry_allowed !== false
  resendDeadline = Date.now() + (data.resend_after ?? 60) * 1000
  codeDeadline = Date.now() + (data.expires_in ?? 300) * 1000
  if (timer) clearInterval(timer)
  updateDeadlines()
  timer = setInterval(updateDeadlines, 1000)
  await nextTick()
  if (deliveryStatus.value !== 'failed') otpInput.value?.focus()
}

function showError(err) {
  error.value = getErrorMessage(err, 'Unable to sign in. Please try again.')
  const retryAfter = Number(err?.response?.headers?.['retry-after'])
  if (retryAfter > 0) {
    resendDeadline = Date.now() + retryAfter * 1000
    updateDeadlines()
  }
}

function startAgain() {
  auth.cancelLogin()
  challengeId.value = ''
  otp.value = ''
  demoCode.value = ''
  isDemoChallenge.value = false
  password.value = ''
  error.value = ''
  notice.value = ''
  maskedPhone.value = ''
  if (timer) clearInterval(timer)
  timer = null
}

async function completeLogin(user) {
  if (!user?.role) throw new Error('The sign-in response is incomplete.')
  const paths = { student: '/student', teacher: '/teachers', principal: '/principal', director: '/director',
    admin: '/principal', finance: '/finance', parent: '/parent' }
  const path = paths[user.role.toLowerCase()]
  if (!path) {
    await auth.logout()
    error.value = 'No portal configured for your role.'
    return
  }
  otp.value = ''
  demoCode.value = ''
  isDemoChallenge.value = false
  return router.push(path)
}

async function verifyOTP() {
  updateDeadlines()
  if (!canVerify.value) return
  loading.value = true
  error.value = ''
  try {
    const user = await auth.verifyLoginOTP(challengeId.value, otp.value)
    if (!disposed) await completeLogin(user)
  } catch (err) {
    if (!disposed) showError(err)
  } finally {
    otp.value = ''
    loading.value = false
  }
}

async function resendOTP() {
  updateDeadlines()
  if (!retryAllowed.value || resending.value || loading.value || secondsLeft.value > 0) return
  resending.value = true
  error.value = ''
  otp.value = ''
  try {
    const data = await auth.resendLoginOTP(challengeId.value)
    if (!disposed) await applyChallenge(data)
  } catch (err) {
    if (!disposed) showError(err)
  } finally {
    resending.value = false
  }
}

onUnmounted(() => {
  disposed = true
  if (timer) clearInterval(timer)
  password.value = ''
  otp.value = ''
  demoCode.value = ''
  isDemoChallenge.value = false
  challengeId.value = ''
  if (!auth.isAuthenticated) auth.cancelLogin()
})

onMounted(() => {
  const role = route.query.role?.toString().toLowerCase()
  if (role) {
    portalRole.value = role
    ALLOWED_ROLES.value = [role]
    title.value = role.charAt(0).toUpperCase() + role.slice(1) + ' Login'
  }
})

const handleLogin = async () => {
  if (loading.value || challengeId.value) return
  if (!agreedToPolicies.value) {
    error.value = 'Please accept the Privacy Policy and Terms of Use to continue.'
    return
  }

  error.value = ''
  loading.value = true

  try {
    const result = await auth.login(username.value, password.value)
    if (disposed) return
    if (result.requires_2fa) await applyChallenge(result)
    else await completeLogin(result)
  } catch (err) {
    if (!disposed) showError(err)
  } finally {
    password.value = ''
    loading.value = false
  }
}
</script>

<template>
  <div class="min-h-screen flex flex-col justify-center items-center bg-slate-50 px-4">

    <!-- BRAND HEADER -->
    <div class="flex items-center gap-3 mb-6">
      <div class="w-14 h-14 flex-shrink-0">
        <svg viewBox="0 0 56 56" fill="none" aria-hidden="true">
          <path
            d="M45 26A18 18 0 1 0 12 36"
            stroke="#1e3a8a"
            stroke-width="5.5"
            stroke-linecap="round"
          />
          <path
            d="M7 43C18 33 27 35 36 40C42 44 46 45 51 42"
            stroke="#f97316"
            stroke-width="5"
            stroke-linecap="round"
          />
          <path
            d="M12 48C23 41 32 43 39 47"
            stroke="#2563eb"
            stroke-width="3.5"
            stroke-linecap="round"
          />
        </svg>
      </div>

      <div class="flex flex-col">
        <strong class="text-2xl font-bold tracking-tight text-slate-900">
          QRSMS
        </strong>
        <span class="text-xs text-slate-500 font-medium">
          <i>Simple.Reliable.Trusted</i>
        </span>
      </div>
    </div>

    <!-- LOGIN CARD -->
    <div class="bg-white border border-slate-200 shadow-sm rounded-xl p-6 w-full max-w-sm">

      <h2 class="text-xl font-semibold text-center text-slate-800 mb-5">
        {{ challengeId ? 'Verify your identity' : title }}
      </h2>

      <p v-if="route.query.password_updated === '1'" role="status"
        class="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
        Your password has been set successfully. You can now sign in with your username.
      </p>

      <form v-if="!challengeId" @submit.prevent="handleLogin">
      <input
        id="loginUsername"
        v-model="username"
        type="text"
        placeholder="Username"
        autocomplete="username"
        aria-label="Username or email"
        :disabled="loading"
        required
        class="border border-slate-300 rounded-lg w-full p-3 mb-3 outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
      />

      <!-- Password -->
      <div class="relative mb-3">
        <input
          id="loginPassword"
          v-model="password"
          :type="showPassword ? 'text' : 'password'"
          placeholder="Password"
          autocomplete="current-password"
          aria-label="Password"
          :disabled="loading"
          required
          class="border border-slate-300 rounded-lg w-full p-3 pr-10 outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
        />

        <button
          type="button"
          @click="showPassword = !showPassword"
          class="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
          :aria-label="showPassword ? 'Hide password' : 'Show password'"
        >
          <i :class="showPassword ? 'fa fa-eye-slash' : 'fa fa-eye'"></i>
        </button>
      </div>

      <!-- Policies -->
      <div class="mb-4 flex items-start gap-2 text-sm text-slate-600">
        <input
          id="acceptPolicies"
          v-model="agreedToPolicies"
          type="checkbox"
          class="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
        />

        <label for="acceptPolicies" class="leading-6">
          I have read and agree to the
          <router-link to="/terms" class="font-medium text-blue-600 hover:underline">
            Terms of Use
          </router-link>
          and
          <router-link to="/privacy" class="font-medium text-blue-600 hover:underline">
            Privacy Policy
          </router-link>.
        </label>
      </div>

      <!-- Login -->
      <button
        type="submit"
        :disabled="loading || !agreedToPolicies"
        class="bg-blue-600 text-white w-full py-3 rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:opacity-60"
      >
        <span v-if="!loading">Login</span>
        <span v-else>Signing in...</span>
      </button>

      <div class="mt-4 flex justify-end">
        <router-link
          to="/password-reset"
          class="text-sm font-medium text-blue-600 hover:text-blue-700 hover:underline"
        >
          Set or forgot password?
        </router-link>
      </div>
      </form>

      <form v-else @submit.prevent="verifyOTP" class="space-y-5">
        <p :role="deliveryStatus === 'failed' ? 'alert' : 'status'"
          class="text-sm leading-6" :class="deliveryStatus === 'failed' ? 'rounded-lg border border-red-200 bg-red-50 p-3 text-red-700' : 'text-slate-600'">{{ notice }}</p>
        <p v-if="maskedPhone" class="text-sm text-slate-600">
          SMS destination: <span class="font-semibold text-slate-900">{{ maskedPhone }}</span>
        </p>
        <p v-if="deliveryStatus === 'submitted'" class="text-xs text-slate-500 leading-5">
         
        </p>
        <div v-if="deliveryStatus !== 'failed'">
          <section v-if="isDemoChallenge" role="status" class="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-4 text-blue-900">
            <div class="flex items-center gap-2 font-semibold">
              <i class="fa fa-circle-info text-blue-600" aria-hidden="true"></i>
              <h3>Demo school access</h3>
            </div>
            <p class="mt-2 text-sm leading-6">You are accessing a demonstration school. Use the verification code below instead of receiving an SMS.</p>
            <p v-if="demoCode" class="mt-3 text-center text-3xl font-bold tracking-[0.3em] text-blue-600" data-demo-code>{{ demoCode }}</p>
          </section>
          <label for="loginOtp" class="block text-sm font-semibold text-slate-700 text-center mb-3">Verification code</label>
          <input id="loginOtp" ref="otpInput" :value="otp"
            @input="otp = $event.target.value.replace(/\D/g, '').slice(0, 6)"
            type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6"
            pattern="[0-9]{6}" required aria-label="Six digit verification code"
            :disabled="loading || resending"
            class="w-full h-14 rounded-xl border-2 border-slate-300 text-center text-xl font-bold tracking-[0.5em] text-slate-900 outline-none focus:border-blue-500 focus:bg-blue-50" />
          <p class="mt-3 text-xs text-slate-500 text-center">
            {{ expiresIn > 0 ? (isDemoChallenge ? 'Enter the six-digit code shown above. Use only the latest code.' : 'Enter the six-digit code from your SMS. Use only the latest code.') : 'This code has expired. Resend a code or sign in again.' }}
          </p>
        </div>
        <button v-if="deliveryStatus !== 'failed'" type="submit" :disabled="!canVerify"
          class="bg-blue-600 text-white w-full py-3 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-60">
          {{ loading ? 'Verifying...' : 'Verify code' }}
        </button>
        <div v-if="retryAllowed" class="text-center">
          <button type="button" @click="resendOTP" :disabled="secondsLeft > 0 || loading || resending"
            class="text-sm font-semibold text-blue-600 disabled:text-slate-400 disabled:cursor-not-allowed">
            {{ resending ? 'Sending...' : secondsLeft > 0 ? `Resend in ${secondsLeft}s` : 'Resend code' }}
          </button>
        </div>
        <button type="button" @click="startAgain" :disabled="loading || resending"
          class="w-full text-sm text-slate-500 hover:text-slate-900">Back to sign in</button>
      </form>

      <p v-if="error" role="alert" class="text-red-500 text-sm mt-3">
        {{ error }}
      </p>
    </div>

    <!-- FOOTER -->
    <p class="text-xs text-slate-400 mt-6">
      A product of
      <a
        href="https://quantumripple.co.ke"
        target="_blank"
        rel="noopener noreferrer"
        class="text-blue-600 font-medium hover:text-blue-700 hover:underline"
      >
        Quantum Ripple LTD
      </a>
    </p>

  </div>
</template>

<style scoped>
@import url('https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css');
</style>
