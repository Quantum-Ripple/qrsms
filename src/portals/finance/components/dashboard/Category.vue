<template>
  <div class="w-full max-w-full min-w-0 space-y-4 sm:space-y-6">

    <p v-if="loading" role="status" class="text-sm text-gray-500">Loading financial charts…</p>
    <p v-else-if="loadError" role="alert" class="text-sm text-red-700">{{ loadError }} <button class="underline" @click="fetchCharts">Retry</button></p>
    <template v-else>
    <!-- Fees Collected by Month -->
    <div class="w-full max-w-full min-w-0 bg-white p-3 sm:p-5 md:p-6 rounded-xl shadow-lg">
      <p class="text-gray-500 font-medium text-sm sm:text-base mb-3">
        Fees Collected by Month
      </p>

      <div class="w-full max-w-full min-w-0">
        <apexchart
          v-if="monthChartData.series.length"
          type="bar"
          height="300"
          width="100%"
          :options="monthChartData.options"
          :series="monthChartData.series"
        />

        <p
          v-else
          class="text-gray-400 text-center py-16 sm:py-20"
        >
          No data available
        </p>
      </div>
    </div>


    <!-- Fees Collected by Class -->
    <div class="w-full max-w-full min-w-0 bg-white p-3 sm:p-5 md:p-6 rounded-xl shadow-lg">
      <p class="text-gray-500 font-medium text-sm sm:text-base mb-3">
        Fees Collected by Class
      </p>

      <div class="w-full max-w-full min-w-0">
        <apexchart
          v-if="classChartData.series.length"
          type="pie"
          height="300"
          width="100%"
          :options="classChartData.options"
          :series="classChartData.series"
        />

        <p
          v-else
          class="text-gray-400 text-center py-16 sm:py-20"
        >
          No data available
        </p>
      </div>
    </div>

    </template>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import { academicIdentity } from '@/stores/academicContextStore'
import ApexCharts from 'apexcharts'
import VueApexCharts from 'vue3-apexcharts'
import { feeByMonth, feeByClass } from '../../api/dashboard'

const props = defineProps({
  termId: {
    type: [String, Number],
    default: '',
  },
})

const monthChartData = ref({
  series: [],
  options: {
    chart: {
      id: 'fees-by-month',
      width: '100%',
    },
    xaxis: {
      categories: [],
    },
    colors: ['#34D399'],
    dataLabels: {
      enabled: true,
      formatter: (val) => `Ksh. ${val.toLocaleString()}`
    },
    responsive: [
      {
        breakpoint: 640,
        options: {
          chart: {
            height: 280,
          },
          dataLabels: {
            enabled: false,
          },
          xaxis: {
            labels: {
              rotate: -45,
              hideOverlappingLabels: true,
            },
          },
        },
      },
    ],
  }
})

const classChartData = ref({
  series: [],
  options: {
    chart: {
      id: 'fees-by-class',
      width: '100%',
    },
    labels: [],
    colors: ['#3B82F6', '#FBBF24', '#EF4444', '#8B5CF6', '#10B981'],
    legend: {
      position: 'bottom',
    },
    responsive: [
      {
        breakpoint: 640,
        options: {
          chart: {
            height: 280,
          },
          legend: {
            position: 'bottom',
            fontSize: '12px',
            itemMargin: {
              horizontal: 5,
              vertical: 2,
            },
          },
        },
      },
    ],
  }
})

const loading = ref(true), loadError = ref('')
let request = 0
const fetchCharts = async () => {
  const generation = ++request, scope = academicIdentity()
  loading.value = true; loadError.value = ''
  monthChartData.value.series = []; classChartData.value.series = []
  try {
    const [monthData, classData] = await Promise.all([
      feeByMonth(props.termId || undefined), feeByClass(props.termId || undefined),
    ])
    if (generation !== request || scope !== academicIdentity()) return

    if (monthData && monthData.length) {
      monthChartData.value.series = [
        {
          name: 'Fees Collected',
          data: monthData.map(d => d.collected_amount)
        }
      ]

      monthChartData.value.options = {
        ...monthChartData.value.options,
        xaxis: {
          categories: monthData.map(d => d.month_name),
        },
      }
    } else {
      monthChartData.value.series = []
    }


    if (classData && classData.length) {
      classChartData.value.series = classData.map(d => d.collected_amount)

      classChartData.value.options = {
        ...classChartData.value.options,
        labels: classData.map(d => d.class_level),
      }
    } else {
      classChartData.value.series = []
    }
  } catch (error) {
    if (generation === request && scope === academicIdentity()) loadError.value = error.response?.data?.detail || 'The financial charts could not be loaded.'
  } finally { if (generation === request && scope === academicIdentity()) loading.value = false }
}

watch(() => [props.termId, academicIdentity()], fetchCharts, { immediate: true })
</script>
