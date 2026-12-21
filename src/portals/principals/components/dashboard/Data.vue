<template>
  <div class="space-y-5">

    <!-- KPI Cards -->
    <div class="portal-stats grid gap-4">

      <!-- Students -->
      <router-link
        :to="{ name: 'PrincipalStudents' }"
        class="block bg-white p-5 shadow rounded-lg text-center transition hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
      >
        <h3 class="text-gray-600 text-sm">Students</h3>
        <p class="text-2xl font-bold text-blue-600">
          {{ totalStudents }}
        </p>
      </router-link>

      <!-- Teachers -->
      <router-link
        :to="{ name: 'PrincipalTeachers' }"
        class="block bg-white p-5 shadow rounded-lg text-center transition hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2"
      >
        <h3 class="text-gray-600 text-sm">Teachers</h3>
        <p class="text-2xl font-bold text-green-600">
          {{ totalTeachers }}
        </p>
      </router-link>

      <!-- Parents -->
      <router-link
        :to="{ name: 'ParentsList' }"
        class="block bg-white p-5 shadow rounded-lg text-center transition hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2"
      >
        <h3 class="text-gray-600 text-sm">Parents</h3>
        <p class="text-2xl font-bold text-purple-600">
          {{ totalParents }}
        </p>
      </router-link>

      <!-- Other Staff -->
      <router-link
        :to="{ name: 'PrincipalOtherStaff' }"
        class="block bg-white p-5 shadow rounded-lg text-center transition hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:ring-offset-2"
      >
        <h3 class="text-gray-600 text-sm">Other Staff</h3>
        <p class="text-2xl font-bold text-yellow-600">
          {{ totalStaffs }}
        </p>
      </router-link>

    </div>


    <!-- Charts Section -->
    <div class="portal-charts grid gap-6">

      <!-- Gender Chart -->
      <div class="bg-white shadow rounded-lg p-4">
        <h3 class="text-gray-700 font-semibold mb-2 text-center">
          Boys vs Girls
        </h3>

        <div class="portal-chart">
          <canvas ref="genderCanvas"></canvas>
        </div>
      </div>


      <!-- Role Chart -->
      <div class="bg-white shadow rounded-lg p-4">
        <h3 class="text-gray-700 font-semibold mb-2 text-center">
          Role Distribution
        </h3>

        <div class="portal-chart">
          <canvas ref="roleCanvas"></canvas>
        </div>
      </div>

    </div>

  </div>
</template>


<script setup>
import { operationalSchoolId } from '@/schoolContext/transport.js'

import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'

import { useQuery } from '@tanstack/vue-query'

import { useAuthStore } from '@/stores/authStore'

import {
  Chart,
  PieController,
  ArcElement,
  Tooltip,
  Legend
} from 'chart.js'

import { fetchSchoolStatistics } from '../../api/Dashboard'


Chart.register(
  PieController,
  ArcElement,
  Tooltip,
  Legend
)


const genderCanvas = ref(null)
const roleCanvas = ref(null)


let genderChart = null
let roleChart = null


// School
const auth = useAuthStore()
const school_id = operationalSchoolId(auth.user) || ""


// Dashboard statistics
const {
  data: stats,
} = useQuery({

  queryKey: ['school-dashboard', school_id],

  queryFn: () =>
    fetchSchoolStatistics(school_id),

  /*
   * No frontend caching.
   *
   * Every time this component mounts,
   * Vue Query will request the statistics.
   */
  staleTime: 0,

  refetchOnMount: 'always',

})


// KPI values
const totalStudents = computed(
  () => stats.value?.total_students ?? 0
)


const totalTeachers = computed(
  () => stats.value?.total_teachers ?? 0
)


const totalParents = computed(
  () => stats.value?.total_parents ?? 0
)


const totalStaffs = computed(
  () => stats.value?.total_staff ?? 0
)


// Update charts whenever statistics arrive
watch(
  stats,

  async (newStats) => {

    if (!newStats) return

    await nextTick()


    // Destroy existing charts
    if (genderChart) {
      genderChart.destroy()
    }

    if (roleChart) {
      roleChart.destroy()
    }


    // Boys vs Girls
    genderChart = new Chart(
      genderCanvas.value,
      {
        type: 'pie',

        data: {
          labels: [
            'Boys',
            'Girls'
          ],

          datasets: [
            {
              data: [
                newStats.male_students,
                newStats.female_students
              ],

              backgroundColor: [
                '#3b82f6',
                '#f97316'
              ]
            }
          ]
        },

        options: {
          responsive: true,
          maintainAspectRatio: false
        }
      }
    )


    // Students vs Teachers vs Staff
    roleChart = new Chart(
      roleCanvas.value,
      {
        type: 'pie',

        data: {
          labels: [
            'Students',
            'Teachers',
            'Staff'
          ],

          datasets: [
            {
              data: [
                newStats.total_students,
                newStats.total_teachers,
                newStats.total_staff
              ],

              backgroundColor: [
                '#3b82f6',
                '#10b981',
                '#facc15'
              ]
            }
          ]
        },

        options: {
          responsive: true,
          maintainAspectRatio: false
        }
      }
    )

  },

  {
    immediate: true
  }
)


// Cleanup charts when leaving page
onBeforeUnmount(() => {
  genderChart?.destroy()
  roleChart?.destroy()
})

</script>