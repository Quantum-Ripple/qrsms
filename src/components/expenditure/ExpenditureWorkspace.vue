<template>
  <div class="min-w-0 space-y-4">
    <div class="portal-tabs flex gap-5 overflow-x-auto border-b border-slate-200" role="tablist" aria-label="Expenditure sections" @keydown.left.prevent="selectTab(tab === 'analysis' ? 'register' : 'analysis', true)" @keydown.right.prevent="selectTab(tab === 'analysis' ? 'register' : 'analysis', true)">
      <button v-for="item in tabs" :id="`expense-tab-${item.value}`" :key="item.value" type="button" role="tab" :aria-selected="tab === item.value" :aria-controls="`expense-panel-${item.value}`" :tabindex="tab === item.value ? 0 : -1" class="whitespace-nowrap border-b-2 px-2 py-3 text-sm font-medium" :class="tab === item.value ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600'" @click="selectTab(item.value)">{{ item.label }}</button>
    </div>
    <div :id="`expense-panel-${tab}`" role="tabpanel" :aria-labelledby="`expense-tab-${tab}`" class="min-w-0">
      <KeepAlive :key="scope" :max="2">
        <component :is="tab === 'analysis' ? ExpenditureAnalysis : ExpenditureRegister" :key="tab" :read-only="readOnly" :drilldown="drilldown" :revision="revision" @drilldown="openRegister" @changed="revision++" />
      </KeepAlive>
    </div>
  </div>
</template>
<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { academicIdentity } from '../../stores/academicContextStore'
import ExpenditureRegister from './ExpenditureRegister.vue'
import ExpenditureAnalysis from './ExpenditureAnalysis.vue'
defineProps({ readOnly: Boolean })
const route = useRoute(), router = useRouter()
const tab = computed(() => route.query.expense_tab === 'analysis' ? 'analysis' : 'register')
const scope = computed(() => academicIdentity()), drilldown = ref(null), revision = ref(0)
const tabs = [{ value: 'register', label: 'Expenditure Register' }, { value: 'analysis', label: 'Expenditure Analysis' }]
async function selectTab(value, focus = false) {
  await router.replace({ query: { ...route.query, expense_tab: value } })
  if (focus) { await nextTick(); document.getElementById(`expense-tab-${value}`)?.focus() }
}
function openRegister(value) { drilldown.value = value; selectTab('register') }
watch(scope, () => { drilldown.value = null; revision.value = 0 })
</script>
