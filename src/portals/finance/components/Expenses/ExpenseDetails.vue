<template><ExpenseDetail :id="route.params.id" /></template>
<script setup>
import { useRoute } from 'vue-router'
import ExpenseDetail from '../../../../components/expenditure/ExpenseDetail.vue'
const route = useRoute()
</script>
