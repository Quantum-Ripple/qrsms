<template>
  <div class="min-w-0">
    <h2 class="sr-only">Announcements</h2>
    <div v-if="loading" role="status" class="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading announcements…</div>
    <div v-else-if="error" role="alert" class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{{ error }}</div>
    <div v-else-if="!events.length" class="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">No announcements available.</div>

    <div v-else class="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
      <article
        v-for="announcement in events"
        :key="announcement.id"
        class="flex min-w-0 flex-col gap-3 p-4 sm:flex-row sm:items-start sm:gap-6 sm:p-5"
      >
        <div class="min-w-0 flex-1">
          <h3 class="break-words text-base font-semibold leading-6 text-slate-900">
            {{ announcement.title }}
          </h3>
          <p class="mt-1 break-words text-sm leading-6 text-slate-600 line-clamp-3">{{ announcement.message }}</p>
          <div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span class="rounded bg-slate-100 px-2 py-1 font-medium capitalize text-slate-700">{{ announcement.target_audience }}</span>
            <time :datetime="announcement.created_at">{{ formatDate(announcement.created_at) }}</time>
          </div>
        </div>
        <div class="shrink-0 self-start">
          <button type="button" class="rounded px-1 py-1 text-sm font-medium text-blue-700 hover:underline" :aria-label="`View announcement: ${announcement.title}`" @click="viewDetails(announcement.id)">
            View →
          </button>
        </div>
      </article>
    </div>

    <div v-if="pagination && pagination.count > 20" class="mt-4 flex flex-wrap items-center justify-end gap-3 text-sm">
      <button class="rounded-lg border border-slate-300 bg-white px-3 py-2 disabled:opacity-40" :disabled="!pagination.previous || loading" @click="load(page - 1)">
        Previous
      </button>
      <span class="text-slate-600">Page {{ page }} of {{ totalPages }}</span>
      <button class="rounded-lg border border-slate-300 bg-white px-3 py-2 disabled:opacity-40" :disabled="!pagination.next || loading" @click="load(page + 1)">
        Next
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import * as eventApi from '../../api/events.js'
import { useRouter } from 'vue-router'

const router = useRouter()
const props = defineProps({ detailRoute: { type: String, default: 'PrincipalEventDetail' } })
const events = ref([])
const pagination = ref(null)
const page = ref(1)
const loading = ref(false)
const error = ref('')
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

function formatDate(dateString) {
  return new Date(dateString).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

function viewDetails(id) {
  router.push({ name: props.detailRoute, params: { id } })
}

onMounted(() => load(1))
</script>

<style scoped>
.line-clamp-3 { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
</style>
