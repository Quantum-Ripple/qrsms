<template>
  <div v-if="modelValue" class="portal-dialog-overlay fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
    <div role="dialog" aria-modal="true" aria-labelledby="sms-topup-heading" class="portal-dialog max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-lg border border-slate-200 bg-white p-4 shadow-lg sm:rounded-lg sm:p-6">
      <h3 id="sms-topup-heading" class="mb-1 text-lg font-semibold text-slate-900">Top up SMS credits</h3>
      <p v-if="price" class="text-sm text-gray-500 mb-4">KES {{ price }} per SMS credit</p>

      <div v-if="state === 'success'" class="bg-green-100 text-green-700 p-3 rounded">
        Payment received. Credits added.
      </div>

      <form v-else class="space-y-4" @submit.prevent="start">
        <div>
          <label for="sms-topup-amount" class="mb-1 block text-sm font-medium text-slate-700">Amount (KES)</label>
          <input id="sms-topup-amount" v-model="amount" type="number" min="50" step="1" required
                 class="w-full border rounded-lg p-2" :disabled="busy" />
          <p v-if="credits" class="text-sm text-gray-500 mt-1">About {{ credits }} credits</p>
        </div>
        <div>
          <label for="sms-topup-phone" class="mb-1 block text-sm font-medium text-slate-700">M-Pesa phone number</label>
          <input id="sms-topup-phone" v-model="phone" type="tel" placeholder="0712345678" required
                 class="w-full border rounded-lg p-2" :disabled="busy" />
        </div>

        <p v-if="message" :class="state === 'waiting' ? 'text-blue-700' : 'text-red-600'" class="text-sm">
          {{ message }}
        </p>

        <div class="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
          <button type="button" class="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50" @click="close">Cancel</button>
          <button type="submit" :disabled="busy"
                  class="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
            {{ state === 'sending' ? 'Sending...' : state === 'waiting' ? 'Waiting for payment...' : 'Pay with M-Pesa' }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import * as smsApi from '../../api/sms.js'
import { getErrorMessage } from '@/utils/apiError.js'
import { useCommunicationScope } from '@/communication/useScope.js'

const current = useCommunicationScope('principal')

const props = defineProps({
  modelValue: Boolean,
  suggestedAmount: { type: Number, default: 0 },
})
const emit = defineEmits(['update:modelValue', 'done'])

const amount = ref('')
const phone = ref('')
const state = ref('idle') // idle | sending | waiting | success
const message = ref('')
const price = ref(null)
let poll = null

const busy = computed(() => state.value === 'sending' || state.value === 'waiting')
const credits = computed(() =>
  price.value && amount.value ? Math.floor(Number(amount.value) / Number(price.value)) : 0
)

watch(() => props.modelValue, async (open) => {
  if (!open) return stopPolling()
  state.value = 'idle'
  message.value = ''
  amount.value = props.suggestedAmount ? Math.max(50, Math.ceil(props.suggestedAmount)) : ''
  try {
    price.value = (await smsApi.getWallet()).price_per_credit_kes
  } catch { /* price display is optional */ }
})

async function start() {
  if (!current()) return
  state.value = 'sending'
  message.value = ''
  try {
    const topup = await smsApi.createTopUp({ amount_kes: Number(amount.value), phone: phone.value })
    if (!current()) return
    state.value = 'waiting'
    message.value = 'Check your phone and enter your M-Pesa PIN.'
    pollStatus(topup.id)
  } catch (err) {
    state.value = 'idle'
    message.value = getErrorMessage(err, 'Failed to start the SMS top-up.')
  }
}

function pollStatus(id) {
  let tries = 0
  poll = setInterval(async () => {
    if (!current()) return stopPolling()
    tries++
    try {
      const topup = await smsApi.getTopUp(id)
      if (!current()) return stopPolling()
      if (topup.status === 'success') {
        stopPolling()
        state.value = 'success'
        emit('done')
        setTimeout(close, 1500)
        return
      }
      if (topup.status === 'failed') {
        stopPolling()
        state.value = 'idle'
        message.value = 'Payment failed or was cancelled.'
        return
      }
    } catch { /* keep polling */ }
    if (tries >= 30) {
      stopPolling()
      state.value = 'idle'
      message.value = 'Still waiting. If you paid, your credits will appear shortly. Refresh the page to check.'
    }
  }, 3000)
}

function stopPolling() {
  if (poll) clearInterval(poll)
  poll = null
}

function close() {
  stopPolling()
  emit('update:modelValue', false)
}

onBeforeUnmount(stopPolling)
</script>
