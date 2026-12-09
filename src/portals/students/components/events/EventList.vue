<template>
  <div class="p-6">
    <div class="flex justify-between items-center mb-6">
      <h2 class="text-2xl font-semibold text-gray-800">Announcements</h2>
      <button class="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700" :disabled="loading" @click="load(page)">Refresh</button>
    </div>
    <div v-if="loading" class="text-gray-500">Loading announcements...</div>
    <div v-else-if="error" class="text-red-600">{{ error }}</div>
    <div v-else-if="!filteredEvents.length" class="text-gray-500">No announcements available.</div>
    <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      <div v-for="announcement in filteredEvents" :key="announcement.id" class="bg-white p-5 rounded-xl shadow-md border border-gray-100">
        <h3 class="text-lg font-semibold text-gray-800 mb-2">{{ announcement.title }}</h3>
        <p class="text-gray-600 text-sm mb-3 line-clamp-3">{{ announcement.message }}</p>
        <p class="text-sm text-gray-500 mb-3">{{ formatDate(announcement.created_at) }}</p>
        <button class="text-blue-600 font-medium hover:underline" @click="viewDetails(announcement.id)">Read More →</button>
      </div>
    </div>
    <div v-if="pagination && pagination.count > 20" class="flex items-center justify-center gap-4 mt-6">
      <button class="px-3 py-1 border rounded disabled:opacity-40" :disabled="!pagination.previous || loading" @click="load(page - 1)">Previous</button>
      <span class="text-sm text-gray-600">Page {{ page }} of {{ totalPages }}</span>
      <button class="px-3 py-1 border rounded disabled:opacity-40" :disabled="!pagination.next || loading" @click="load(page + 1)">Next</button>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import * as eventApi from '../../api/event'

const events = ref([])
const pagination = ref(null)
const page = ref(1)
const loading = ref(false)
const error = ref('')
const router = useRouter()
const filteredEvents = computed(() => events.value.filter(row => row.target_audience === 'students' || row.target_audience === 'all'))
const totalPages = computed(() => Math.max(1, Math.ceil((pagination.value?.count || 0) / 20)))

async function load(requestedPage = 1) {
  loading.value = true
  error.value = ''
  try {
    const response = await eventApi.fetchEvents({ page: requestedPage })
    events.value = Array.isArray(response) ? response : response?.results || []
    pagination.value = Array.isArray(response) ? null : response
    page.value = requestedPage
  } catch (err) {
    error.value = err?.response?.data?.detail || err?.message || 'Failed to load announcements.'
  } finally {
    loading.value = false
  }
}

function formatDate(value) {
  return new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
}

function viewDetails(id) { router.push({ name: 'StudentEventDetail', params: { id } }) }
onMounted(() => load(1))
</script>

<style scoped>
.line-clamp-3 { display: -webkit-box; -webkit-box-orient: vertical; overflow: hidden; }
</style>
