<template>
  <article class="ins-stat" :class="'ins-stat--'+tone" :title="hint">
    <div class="ins-stat-top"><p>{{ label }}</p><span v-if="symbol" class="ins-stat-symbol" aria-hidden="true">{{ symbol }}</span></div>
    <strong>{{ value }}</strong>
  </article>
</template>
<script setup>
defineProps({label:String,value:[String,Number],hint:String,symbol:String,tone:{type:String,default:'blue'}})
</script>
