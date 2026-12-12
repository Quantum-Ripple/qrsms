<template>
  <div class="p-6">
    

    <div class="mb-4">
      <label class="block mb-1 font-medium">Select Assignment:</label>
      <select
        v-model="selectedAssignment"
        @change="onAssignmentChange"
        class="border rounded p-2 w-full max-w-md"
      >
        <option value="" disabled>Select an assignment</option>
        <option
          v-for="assignment in assignments"
          :key="assignment.id"
          :value="assignment"
        >
          {{ assignment.title }} - {{ assignment.class_instance_display }} - {{ assignment.subject }}
        </option>
      </select>
    </div>

  
    <table class="w-full table-auto border-collapse">
      <thead>
        <tr class="bg-gray-100">
          <th class="border px-4 py-2 text-left">Student</th>
          <th class="border px-4 py-2 text-left">Result</th>
          <th class="border px-4 py-2 text-center">Actions</th>
        </tr>
      </thead>

      <tbody>
        <tr
          v-for="student in students"
          :key="student.student_id"
          class="hover:bg-gray-50"
        >
          <td class="border px-4 py-2">
            {{ student.full_name }}
          </td>

          <td class="border px-4 py-2">
            {{ student.total_score ?? 0 }} / {{ maxPoints }}
          </td>

          <td class="border px-4 py-2 text-center">
                <button
                  v-if="student.total_score !== 0"
                  class="bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700"
                  @click="viewStudentResponse(student)"
                >
                  View
                </button>

                <span
                  v-else
                  class="text-gray-400 text-sm italic"
                >
                  Not attempted
                </span>
              </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup>
import { ref, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { listAssignments, getAssignmentResults } from '../../api/lms'

const router = useRouter()
const route = useRoute()

const assignments = ref([])
const selectedAssignment = ref(null)
const students = ref([])
const maxPoints = ref(0)

onMounted(async () => {
  assignments.value = await listAssignments()
  await selectSearchedAssignment()
})

const onAssignmentChange = async () => {
  if (!selectedAssignment.value) return

  const results = await getAssignmentResults(selectedAssignment.value.id)

  students.value = results
  maxPoints.value = selectedAssignment.value.questions.reduce(
    (sum, q) => sum + (q.points || 0),
    0
  )
}

async function selectSearchedAssignment() {
  const match = assignments.value.find(item => String(item.id) === String(route.query.assignment))
  if (match) { selectedAssignment.value = match; await onAssignmentChange() }
}
watch(() => route.query.assignment, selectSearchedAssignment)

const viewStudentResponse = (student) => {
  router.push({
    name: 'StudentAssignmentResponse',
    params: {
      assignmentId: selectedAssignment.value.id,
      studentId: student.student_id
    }
  })
}
</script>
