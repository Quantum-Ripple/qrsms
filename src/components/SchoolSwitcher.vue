<template>
  <label v-if="context.workspace === 'principal' && (context.assignments.length > 1 || (context.assignments.length && !context.selected))" class="school-switcher">
    <span class="sr-only">Active school</span>
    <select aria-label="Active school" :value="context.schoolId ?? ''" :disabled="context.switching || context.pendingWrites > 0" @change="change">
      <option v-if="!context.selected" disabled value="">Choose a school</option>
      <option v-for="assignment in context.assignments" :key="assignment.school_id" :value="assignment.school_id">{{ assignment.school_name }}</option>
    </select>
  </label>
</template>

<script setup>
import { useSchoolContextStore } from '@/stores/schoolContextStore'
const context = useSchoolContextStore()
async function change(event) {
  await context.switchSchool(event.target.value)
  event.target.value = context.schoolId ?? ''
}
</script>

<style scoped>
.school-switcher { display: flex; min-width: 0; max-width: min(15rem, 32vw); }
select { width: 100%; min-width: 0; padding: .4rem 1.4rem .4rem .5rem; border: 1px solid #cbd5e1; border-radius: .5rem; background: white; color: #0f172a; font-size: .8rem; text-overflow: ellipsis; }
select:disabled { opacity: .6; }
@media (max-width: 640px) { .school-switcher { max-width: 30vw; } select { font-size: .72rem; padding-left: .3rem; } }
</style>
