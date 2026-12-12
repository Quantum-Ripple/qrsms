<template>
  <div class="p-6 max-w-6xl mx-auto">
    <p v-if="loading" role="status" class="text-gray-500">Loading note...</p>
    <p v-else-if="error" role="alert" class="text-red-600">{{ error }}</p>
    
    <div class="mb-4">
      <button
        @click="$router.back()"
        class="px-3 py-1 bg-gray-200 rounded hover:bg-gray-300"
      >
        ← Back
      </button>
    </div>

    <h1 class="text-2xl font-semibold mb-4">
      {{ note.title }}
    </h1>

    <p class="text-gray-600 mb-6">
      {{ note.content }}
    </p>

    <div class="border rounded-lg overflow-hidden h-[80vh]">
      <iframe
        v-if="note.file"
        :src="note.file"
        class="w-full h-full"
      ></iframe>
    </div>

  </div>
</template>

<script>
import { getNote } from '../../api/lms'

export default {
  name: "NoteReader",

  data() {
    return {
      note: {},
      loading: true,
      error: '',
    }
  },

  async mounted() {
    try {
      this.note = await getNote(this.$route.params.id)
    } catch {
      this.error = 'Could not load this note.'
    } finally {
      this.loading = false
    }
  }
}
</script>
