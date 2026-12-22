<template><ExpenseForm :expense="expense" :categories="categories" @close="$emit('close')" @saved="$emit('refresh')" @categories-changed="loadCategories" /></template>
<script setup>
import { onMounted, ref } from 'vue'
import ExpenseForm from '../../../../components/expenditure/ExpenseForm.vue'
import { listExpenditureCategories } from '../../../../api/expenditures'
defineProps({ expense: Object })
defineEmits(['close', 'refresh'])
const categories = ref([])
async function loadCategories() { categories.value = await listExpenditureCategories() }
onMounted(loadCategories)
</script>
