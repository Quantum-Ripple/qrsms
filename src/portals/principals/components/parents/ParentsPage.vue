
<template>
  <div class="portal-page w-full max-w-full min-w-0 bg-gray-100">

    <div
      v-if="parent"
      class="w-full max-w-5xl mx-auto min-w-0 space-y-4 sm:space-y-6"
    >

      <!-- Header -->
      <div class="w-full min-w-0 rounded-2xl bg-white p-4 sm:p-6 shadow overflow-hidden">

        <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

          <div class="flex items-center gap-3 sm:gap-4 min-w-0">

            <!-- Avatar -->
            <div
              class="flex h-12 w-12 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xl sm:text-2xl font-bold text-white"
            >
              {{ parent.first_name?.charAt(0) }}
            </div>

            <div class="min-w-0">
              <h2
                class="text-xl sm:text-2xl font-bold text-gray-800 break-words"
              >
                {{ parent.full_name }}
              </h2>

              <p class="text-sm sm:text-base text-gray-500 break-words">
                {{ parent.relationship }}
              </p>
            </div>

          </div>


          <!-- Status -->
          <div class="shrink-0">

            <span
              v-if="parent.effective_is_active"
              class="inline-flex rounded-full bg-green-100 px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-green-700"
            >
              Active Parent
            </span>

            <span
              v-else
              class="inline-flex rounded-full bg-red-100 px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-red-700"
            >
              Inactive Parent
            </span>

          </div>

        </div>

      </div>


      <!-- Parent Information -->
      <section
        class="w-full min-w-0 rounded-2xl bg-white p-4 sm:p-6 shadow overflow-hidden"
      >

        <div class="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">

          <h3 class="text-lg font-semibold text-gray-800">
            Parent Information
          </h3>

          <button
            @click="editParent"
            class="w-full sm:w-auto rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
          >
            Edit Parent
          </button>

        </div>


        <div class="portal-form-grid grid min-w-0 gap-4 sm:gap-5">

          <InfoItem
            label="First Name"
            :value="parent.first_name"
          />

          <InfoItem
            label="Middle Name"
            :value="parent.middle_name || '-'"
          />

          <InfoItem
            label="Last Name"
            :value="parent.last_name"
          />

          <InfoItem
            label="Relationship"
            :value="parent.relationship"
          />

          <InfoItem
            label="Email"
            :value="parent.email || 'N/A'"
          />

          <InfoItem
            label="Phone"
            :value="parent.phone || 'N/A'"
          />

          <InfoItem
            label="Address"
            :value="parent.address || 'N/A'"
          />

          <InfoItem
            label="Date Joined"
            :value="parent.date_joined || 'N/A'"
          />

        </div>

      </section>

      <section class="rounded-2xl bg-white p-4 sm:p-6 shadow mb-5">
        <h3 class="text-lg font-semibold">Parent account</h3>
        <p class="mt-2">{{ parent.user ? 'Authentication account exists' : 'No authentication account' }}</p>
        <p class="text-sm text-gray-600">Parents choose their own credentials using “Set or forgot password?”.</p>
        <button v-if="!parent.user && parent.is_active && parent.active_students > 0" type="button"
          :disabled="provisioning" class="mt-3 px-4 py-2 rounded-lg bg-blue-600 text-white"
          @click="provisionAccount">{{ provisioning ? 'Provisioning...' : 'Provision missing account' }}</button>
      </section>

      <!-- Students -->
      <section
        class="w-full min-w-0 rounded-2xl bg-white p-4 sm:p-6 shadow overflow-hidden"
      >

        <div class="mb-5 flex items-center justify-between gap-3">

          <h3 class="text-lg font-semibold text-gray-800">
            Students
          </h3>

          <span
            class="shrink-0 rounded-full bg-gray-100 px-3 py-1 text-xs sm:text-sm text-gray-600"
          >
            {{ parent.total_students ?? parent.students?.length ?? 0 }} total / {{ parent.active_students ?? 0 }} active
          </span>

        </div>


        <!-- ========================= -->
        <!-- DESKTOP STUDENT TABLE -->
        <!-- ========================= -->
        <div tabindex="0" role="region" aria-label="Parents Page table"
          v-if="parent.students?.length"
          class="portal-table-scroll hidden md:block w-full min-w-0 overflow-x-auto"
        >

          <table class="w-full text-left border-collapse">

            <thead class="bg-gray-100">

              <tr>

                <th class="py-3 px-4 text-gray-700 font-medium border-b">
                  Student
                </th>

                <th class="py-3 px-4 text-gray-700 font-medium border-b">
                  Admission No.
                </th>

                <th class="py-3 px-4 text-gray-700 font-medium border-b">
                  Class
                </th>

                <th class="py-3 px-4 text-gray-700 font-medium border-b">
                  Stream
                </th>

                <th class="py-3 px-4 text-gray-700 font-medium border-b">
                  Status
                </th>

              </tr>

            </thead>


            <tbody>

              <tr
                v-for="student in parent.students"
                :key="student.id"
                class="hover:bg-gray-50 transition"
              >

                <td class="py-3 px-4 border-b break-words">
                  {{ student.full_name }}
                </td>

                <td class="py-3 px-4 border-b break-words">
                  {{ student.admission_number }}
                </td>

                <td class="py-3 px-4 border-b break-words">
                  {{ student.class_level || 'N/A' }}
                </td>

                <td class="py-3 px-4 border-b break-words">
                  {{ student.stream || 'N/A' }}
                </td>

                <td class="py-3 px-4 border-b">

                  <span
                    v-if="student.is_active"
                    class="inline-flex rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700"
                  >
                    Active
                  </span>

                  <span
                    v-else
                    class="inline-flex rounded-full bg-red-100 px-3 py-1 text-xs font-medium text-red-700"
                  >
                    Inactive
                  </span>

                </td>

              </tr>

            </tbody>

          </table>

        </div>


        <!-- ========================= -->
        <!-- MOBILE STUDENT CARDS -->
        <!-- ========================= -->
        <div
          v-if="parent.students?.length"
          class="md:hidden w-full min-w-0 space-y-3"
        >

          <div
            v-for="student in parent.students"
            :key="student.id"
            class="w-full min-w-0 rounded-xl border border-gray-200 bg-gray-50 p-4 overflow-hidden"
          >

            <!-- Student name + status -->
            <div class="flex items-start justify-between gap-3 mb-4">

              <div class="min-w-0">
                <p class="font-semibold text-gray-800 break-words">
                  {{ student.full_name }}
                </p>

                <p class="mt-1 text-xs text-gray-500 break-words">
                  Admission No. {{ student.admission_number }}
                </p>
              </div>


              <span
                v-if="student.is_active"
                class="shrink-0 rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-700"
              >
                Active
              </span>

              <span
                v-else
                class="shrink-0 rounded-full bg-red-100 px-2.5 py-1 text-xs font-medium text-red-700"
              >
                Inactive
              </span>

            </div>


            <!-- Student details -->
            <div class="portal-form-grid grid gap-3">

              <div class="min-w-0">
                <p class="text-xs text-gray-500">
                  Class
                </p>

                <p class="mt-1 text-sm font-medium text-gray-800 break-words">
                  {{ student.class_level || 'N/A' }}
                </p>
              </div>


              <div class="min-w-0">
                <p class="text-xs text-gray-500">
                  Stream
                </p>

                <p class="mt-1 text-sm font-medium text-gray-800 break-words">
                  {{ student.stream || 'N/A' }}
                </p>
              </div>

            </div>

          </div>

        </div>


        <!-- No students -->
        <div
          v-else
          class="rounded-lg bg-gray-50 py-8 px-4 text-center text-sm text-gray-500"
        >
          This parent is not currently associated with any students.
        </div>

      </section>


    </div>

    <!-- Loading -->
    <div
      v-else
      class="w-full min-w-0 text-center text-gray-500 py-10"
    >
      Loading parent...
    </div>

  </div>
</template>


<script setup>

import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from 'vue-toastification'

import parentsApi from '../../api/parents.js'
import InfoItem from '../../../teachers/components/InfoItem.vue'
import { getErrorMessage } from '@/utils/apiError.js'


const route = useRoute()
const router = useRouter()
const toast = useToast()


const parent = ref(null)

const provisioning = ref(false)

function editParent() {
  router.push({
    name: 'ParentEdit',
    params: {
      id: parent.value.id
    }
  })
}


function viewStudent(student) {
  router.push({
    name: 'StudentDetail',
    params: {
      id: student.id
    }
  })
}


async function provisionAccount() {
  provisioning.value = true
  try {
    await parentsApi.createAccount(parent.value.id, {})
    parent.value = await parentsApi.get(parent.value.id)
    toast.success('Account provisioned. The parent can set their credentials through OTP.')
  } catch (error) {
    toast.error(getErrorMessage(error, 'Unable to provision this account.'))
  } finally {
    provisioning.value = false
  }
}

onMounted(async () => {

  const id = route.params.id

  try {

    parent.value = await parentsApi.get(id)

  } catch (error) {

    console.error('Failed to fetch parent:', error)

    toast.error(
      error?.response?.data?.detail ||
      'Failed to load parent.'
    )

  }

})

</script>


<style scoped>
.overflow-wrap-anywhere {
  overflow-wrap: anywhere;
  word-break: break-word;
}
</style>
