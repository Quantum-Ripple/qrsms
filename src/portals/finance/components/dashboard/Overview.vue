<template>
  <div class="w-full max-w-full min-w-0 bg-gray-50 rounded-lg shadow-sm">

    <p v-if="loading" role="status" class="p-4 text-sm text-gray-500">Loading financial overview…</p>
    <p v-else-if="loadError" role="alert" class="p-4 text-sm text-red-700">{{ loadError }} <button class="underline" @click="fetchOverview">Retry</button></p>
    <template v-else>
    <p v-if="overviewData.term_resolution === 'date_compatibility'" class="text-sm text-amber-800 mb-3">No official term is set. This overview uses {{ overviewData.term?.name }} from the configured dates.</p>
    <!-- School Fees -->
    <section class="w-full max-w-full min-w-0 mb-6 sm:mb-8">
      <h2 class="text-base sm:text-lg font-semibold text-gray-800 mb-3 sm:mb-4">
        School Fees
      </h2>

      <div class="portal-stats w-full max-w-full min-w-0 grid gap-3 sm:gap-4 lg:gap-6">

        <!-- Collected -->
        <div
          class="w-full min-w-0 max-w-full bg-green-100 p-4 sm:p-5 rounded-xl shadow-md hover:shadow-lg transition"
        >
          <p class="text-green-800 font-medium text-xs sm:text-sm mb-1 sm:mb-2">
            Collected
          </p>

          <p class="text-lg sm:text-2xl font-bold text-green-900 [overflow-wrap:anywhere] leading-tight">
            Ksh. {{ formatAmount(overviewData.school_fees_collected) }}
          </p>
        </div>

        <!-- Expected -->
        <div
          class="w-full min-w-0 max-w-full bg-blue-100 p-4 sm:p-5 rounded-xl shadow-md hover:shadow-lg transition"
        >
          <p class="text-blue-800 font-medium text-xs sm:text-sm mb-1 sm:mb-2">
            Expected
          </p>

          <p class="text-lg sm:text-2xl font-bold text-blue-900 [overflow-wrap:anywhere] leading-tight">
            Ksh. {{ formatAmount(overviewData.school_fees_expected) }}
          </p>
        </div>

        <!-- Outstanding -->
        <div
          class="w-full min-w-0 max-w-full bg-red-100 p-4 sm:p-5 rounded-xl shadow-md hover:shadow-lg transition"
        >
          <p class="text-red-800 font-medium text-xs sm:text-sm mb-1 sm:mb-2">
            Outstanding
          </p>

          <p class="text-lg sm:text-2xl font-bold text-red-900 [overflow-wrap:anywhere] leading-tight">
            Ksh. {{ formatAmount(overviewData.school_fees_outstanding) }}
          </p>
        </div>

      </div>
    </section>


    <!-- Transport -->
    <section class="w-full max-w-full min-w-0 mb-6 sm:mb-8">
      <h2 class="text-base sm:text-lg font-semibold text-gray-800 mb-3 sm:mb-4">
        Transport
      </h2>

      <div class="portal-stats w-full max-w-full min-w-0 grid gap-3 sm:gap-4 lg:gap-6">

        <!-- Collected -->
        <div
          class="w-full min-w-0 max-w-full bg-green-100 p-4 sm:p-5 rounded-xl shadow-md hover:shadow-lg transition"
        >
          <p class="text-green-800 font-medium text-xs sm:text-sm mb-1 sm:mb-2">
            Collected
          </p>

          <p class="text-lg sm:text-2xl font-bold text-green-900 [overflow-wrap:anywhere] leading-tight">
            Ksh. {{ formatAmount(overviewData.transport_collected) }}
          </p>
        </div>

        <!-- Expected -->
        <div
          class="w-full min-w-0 max-w-full bg-blue-100 p-4 sm:p-5 rounded-xl shadow-md hover:shadow-lg transition"
        >
          <p class="text-blue-800 font-medium text-xs sm:text-sm mb-1 sm:mb-2">
            Expected
          </p>

          <p class="text-lg sm:text-2xl font-bold text-blue-900 [overflow-wrap:anywhere] leading-tight">
            Ksh. {{ formatAmount(overviewData.transport_expected) }}
          </p>
        </div>

        <!-- Outstanding -->
        <div
          class="w-full min-w-0 max-w-full bg-red-100 p-4 sm:p-5 rounded-xl shadow-md hover:shadow-lg transition"
        >
          <p class="text-red-800 font-medium text-xs sm:text-sm mb-1 sm:mb-2">
            Outstanding
          </p>

          <p class="text-lg sm:text-2xl font-bold text-red-900 [overflow-wrap:anywhere] leading-tight">
            Ksh. {{ formatAmount(overviewData.transport_outstanding) }}
          </p>
        </div>

      </div>
    </section>

    </template>
  </div>
</template>


<script setup>
import { ref, watch } from 'vue'
import { academicIdentity } from '@/stores/academicContextStore'
import { overview } from '../../api/dashboard.js'

const props = defineProps({
  termId: {
    type: [String, Number],
    default: '',
  },
})

const overviewData = ref({
  fees_collected: 0,
  outstanding_balances: 0,
  expected_fees: 0,

  school_fees_collected: 0,
  school_fees_expected: 0,
  school_fees_outstanding: 0,

  transport_collected: 0,
  transport_expected: 0,
  transport_outstanding: 0
})

const formatAmount = (amount) => {
  return Number(amount || 0).toLocaleString()
}

const loading = ref(true), loadError = ref('')
let request = 0
const fetchOverview = async () => {
  const generation = ++request, scope = academicIdentity()
  loading.value = true; loadError.value = ''
  try {
    const data = await overview(props.termId || undefined)
    if (generation === request && scope === academicIdentity()) overviewData.value = data
  } catch (error) {
    if (generation === request && scope === academicIdentity()) loadError.value = error.response?.data?.detail || 'The financial overview could not be loaded.'
  } finally { if (generation === request && scope === academicIdentity()) loading.value = false }
}
watch(() => [props.termId, academicIdentity()], fetchOverview, { immediate: true })
</script>
