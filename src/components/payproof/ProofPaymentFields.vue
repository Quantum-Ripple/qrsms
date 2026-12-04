<template>
  <div class="grid gap-4 sm:grid-cols-2">
    <div>
      <label :for="`${prefix}-amount`" class="mb-1 block text-sm font-medium">Amount paid (KES)</label>
      <input :id="`${prefix}-amount`" v-model="model.amount" type="number" min="0.01" max="9999999999.99" step="0.01" required class="w-full rounded-xl border border-slate-300 px-3 py-2.5" />
    </div>
    <div>
      <label :for="`${prefix}-method`" class="mb-1 block text-sm font-medium">Payment method</label>
      <select :id="`${prefix}-method`" v-model="model.payment_method" required class="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5">
        <option value="" disabled>Choose method</option>
        <option v-for="method in PAYMENTS" :key="method.value" :value="method.value">{{ method.label }}</option>
      </select>
    </div>
    <div>
      <label :for="`${prefix}-date`" class="mb-1 block text-sm font-medium">Payment date</label>
      <input :id="`${prefix}-date`" v-model="model.payment_date" type="date" :max="schoolToday()" required class="w-full rounded-xl border border-slate-300 px-3 py-2.5" />
    </div>
    <div>
      <label :for="`${prefix}-reference`" class="mb-1 block text-sm font-medium">Transaction reference</label>
      <input :id="`${prefix}-reference`" v-model="model.transaction_reference" type="text" maxlength="100" required class="w-full rounded-xl border border-slate-300 px-3 py-2.5" />
    </div>
  </div>
</template>

<script setup>
import { PAYMENTS } from '../../constants/payment'
import { schoolToday } from '../../utils/paymentProof'
defineProps({ model: { type: Object, required: true }, prefix: { type: String, required: true } })
</script>
