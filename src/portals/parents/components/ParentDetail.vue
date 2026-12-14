<template>
  <div class="mx-auto w-full min-w-0 max-w-5xl space-y-4 sm:space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-xl font-bold text-gray-800 sm:text-2xl">My Profile</h1>
      <button
        type="button"
        :disabled="loading"
        @click="fetchParent"
        class="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {{ loading ? 'Refreshing...' : 'Refresh' }}
      </button>
    </div>

    <p v-if="loading" role="status" class="rounded-2xl bg-white p-6 text-gray-500 shadow">
      Loading your profile...
    </p>
    <p v-else-if="error" role="alert" class="rounded-2xl bg-red-50 p-6 text-red-700">
      Failed to load your profile. Please try again using Refresh.
    </p>

    <template v-else-if="parent">
      <section class="w-full min-w-0 overflow-hidden rounded-2xl bg-white p-4 shadow sm:p-6">
        <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex min-w-0 items-center gap-3 sm:gap-4">
            <div
              aria-hidden="true"
              class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xl font-bold uppercase text-white sm:h-16 sm:w-16 sm:text-2xl"
            >
              {{ parent.first_name?.charAt(0) }}
            </div>
            <div class="min-w-0">
              <h2 class="break-words text-xl font-bold text-gray-800 sm:text-2xl">{{ fullName }}</h2>
              <p class="break-words text-sm text-gray-500 sm:text-base">{{ parent.relationship || 'Parent / Guardian' }}</p>
              <p v-if="parent.school_name" class="break-words text-sm text-gray-500">{{ parent.school_name }}</p>
            </div>
          </div>
          <span
            class="inline-flex self-start rounded-full px-3 py-1.5 text-xs font-medium sm:text-sm"
            :class="parent.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'"
          >
            {{ parent.is_active ? 'Active Parent' : 'Inactive Parent' }}
          </span>
        </div>
      </section>

      <section class="w-full min-w-0 overflow-hidden rounded-2xl bg-white p-4 shadow sm:p-6">
        <h2 class="mb-5 text-lg font-semibold text-gray-800">Parent Information</h2>
        <dl class="grid min-w-0 grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2">
          <div v-for="item in information" :key="item.label" class="min-w-0">
            <dt class="text-sm font-medium text-gray-500">{{ item.label }}</dt>
            <dd class="profile-value mt-1 text-gray-800">{{ item.value || 'N/A' }}</dd>
          </div>
        </dl>
      </section>

      <section class="w-full min-w-0 overflow-hidden rounded-2xl bg-white p-4 shadow sm:p-6">
        <div class="mb-5 flex items-center justify-between gap-3">
          <h2 class="text-lg font-semibold text-gray-800">My Children</h2>
          <span class="shrink-0 rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-600 sm:text-sm">
            {{ children.length }} {{ children.length === 1 ? 'Student' : 'Students' }}
          </span>
        </div>
        <p v-if="!children.length" class="py-4 text-gray-500">No students are linked to your account.</p>
        <p v-else-if="!visibleChildren.length" class="py-4 text-gray-500">This student is not linked to your account.</p>
        <template v-else>
          <div class="hidden w-full min-w-0 overflow-x-auto md:block">
            <table class="w-full border-collapse text-left text-sm">
              <thead class="bg-gray-100 text-gray-700">
                <tr>
                  <th scope="col" class="border-b px-4 py-3 font-medium">Student</th>
                  <th scope="col" class="border-b px-4 py-3 font-medium">Admission No.</th>
                  <th scope="col" class="border-b px-4 py-3 font-medium">Class</th>
                  <th scope="col" class="border-b px-4 py-3 font-medium">Stream</th>
                  <th scope="col" class="border-b px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="student in visibleChildren" :key="student.id" class="hover:bg-gray-50">
                  <td class="profile-value border-b px-4 py-3">{{ student.full_name }}</td>
                  <td class="profile-value border-b px-4 py-3">{{ student.admission_number || 'N/A' }}</td>
                  <td class="border-b px-4 py-3">{{ student.class_level || 'N/A' }}</td>
                  <td class="border-b px-4 py-3">{{ student.stream || 'N/A' }}</td>
                  <td class="border-b px-4 py-3">
                    <span class="inline-flex rounded-full px-3 py-1 text-xs font-medium" :class="student.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'">
                      {{ student.is_active ? 'Active' : 'Inactive' }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="space-y-3 md:hidden">
            <article v-for="student in visibleChildren" :key="student.id" class="min-w-0 rounded-xl border border-gray-200 bg-gray-50 p-4">
              <div class="mb-4 flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <h3 class="profile-value font-semibold text-gray-800">{{ student.full_name }}</h3>
                  <p class="profile-value mt-1 text-xs text-gray-500">Admission No. {{ student.admission_number || 'N/A' }}</p>
                </div>
                <span class="shrink-0 rounded-full px-2.5 py-1 text-xs font-medium" :class="student.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'">
                  {{ student.is_active ? 'Active' : 'Inactive' }}
                </span>
              </div>
              <dl class="grid grid-cols-2 gap-3 text-sm">
                <div class="min-w-0"><dt class="text-gray-500">Class</dt><dd class="profile-value mt-1 font-medium text-gray-800">{{ student.class_level || 'N/A' }}</dd></div>
                <div class="min-w-0"><dt class="text-gray-500">Stream</dt><dd class="profile-value mt-1 font-medium text-gray-800">{{ student.stream || 'N/A' }}</dd></div>
              </dl>
            </article>
          </div>
        </template>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { getParent } from '../api/Students'

const route = useRoute()
const parent = ref(null)
const loading = ref(true)
const error = ref(false)
const fullName = computed(() => parent.value?.full_name || [parent.value?.first_name, parent.value?.middle_name, parent.value?.last_name].filter(Boolean).join(' '))
const children = computed(() => parent.value?.students || [])
const visibleChildren = computed(() => route.query.student
  ? children.value.filter(student => String(student.id) === String(route.query.student))
  : children.value)
const information = computed(() => [
  { label: 'First Name', value: parent.value?.first_name },
  { label: 'Middle Name', value: parent.value?.middle_name },
  { label: 'Last Name', value: parent.value?.last_name },
  { label: 'Relationship', value: parent.value?.relationship },
  { label: 'Email', value: parent.value?.email },
  { label: 'Phone', value: parent.value?.phone },
  { label: 'Address', value: parent.value?.address },
  { label: 'Date Joined', value: formatDate(parent.value?.date_joined) },
])

async function fetchParent() {
  loading.value = true
  error.value = false
  try {
    parent.value = await getParent()
  } catch {
    error.value = true
  } finally {
    loading.value = false
  }
}

function formatDate(value) {
  if (!value) return 'N/A'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'N/A' : date.toLocaleDateString('en-GB', {
    year: 'numeric', month: 'short', day: 'numeric',
  })
}

onMounted(fetchParent)
</script>

<style scoped>
.profile-value {
  overflow-wrap: anywhere;
}
</style>
