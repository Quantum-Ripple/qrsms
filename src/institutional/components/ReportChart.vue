<template>
  <div class="ins-chart" :class="{'ins-chart--small':small,'ins-chart--ring':type==='doughnut'}"><canvas ref="canvas" role="img" :aria-label="title" /></div>
  <div v-if="type==='doughnut'" class="ins-chart-legend" tabindex="0" role="region" :aria-label="title+' legend'"><ul><li v-for="(label,i) in labels" :key="label"><i :style="{background:series[0]?.colors?.[i]||colors[i%colors.length]}" aria-hidden="true"/>{{ label }}</li></ul></div>
  <details class="ins-chart-values"><summary>View chart values</summary><div class="portal-table-scroll" tabindex="0" :aria-label="title+' values'"><table><thead><tr><th>Period / category</th><th v-for="s in series" :key="s.label">{{ s.label }}</th></tr></thead><tbody><tr v-for="(label,i) in labels" :key="i"><th><button v-if="selectable" type="button" class="text-blue-700 underline" @click="$emit('select', i)">{{ label }}</button><template v-else>{{ label }}</template></th><td v-for="s in series" :key="s.label">{{ s.values[i] == null ? 'Unavailable' : currency ? money(s.values[i]) : s.values[i] }}</td></tr></tbody></table></div></details>
</template>
<script setup>
import { nextTick,onBeforeUnmount,onMounted,ref,watch } from 'vue'
import { Chart,BarController,BarElement,LineController,LineElement,PointElement,DoughnutController,ArcElement,CategoryScale,LinearScale,Tooltip,Legend,Filler } from 'chart.js'
import { money } from '../format.js'
Chart.register(BarController,BarElement,LineController,LineElement,PointElement,DoughnutController,ArcElement,CategoryScale,LinearScale,Tooltip,Legend,Filler)
const props=defineProps({title:String,labels:{type:Array,default:()=>[]},series:{type:Array,default:()=>[]},type:{type:String,default:'bar'},currency:{type:Boolean,default:true},max:Number,small:Boolean,selectable:Boolean})
const emit=defineEmits(['select'])
const canvas=ref(null);let chart
const colors=['#2563eb','#f97316','#10b981','#8b5cf6','#f59e0b','#64748b','#06b6d4','#ec4899']
function draw(){
  chart?.destroy();if(!canvas.value?.getContext)return
  const ring=props.type==='doughnut'
  chart=new Chart(canvas.value,{type:props.type,data:{labels:props.labels,datasets:props.series.map((s,i)=>({label:s.label,data:s.values.map(v=>v==null?null:Number(v)),backgroundColor:ring?(s.colors||colors):(s.color||colors[i])+(props.type==='line'?'18':''),borderColor:s.color||colors[i],borderWidth:props.type==='line'?2.5:0,borderRadius:5,maxBarThickness:42,tension:.3,fill:props.type==='line',pointRadius:3,pointHoverRadius:6}))},
    options:{responsive:true,maintainAspectRatio:false,animation:false,cutout:ring?'73%':undefined,interaction:{mode:'index',intersect:false},onClick:(_event,elements)=>{if(props.selectable&&elements.length)emit('select',elements[0].index)},plugins:{legend:{display:!ring&&props.series.length>1,position:'bottom',labels:{usePointStyle:true,boxWidth:8,padding:18,font:{size:11},color:'#475569'}},tooltip:{callbacks:{label:ctx=>{const v=props.series[ctx.datasetIndex]?.values[ctx.dataIndex];return `${ctx.dataset.label}: ${props.currency?money(v):v??'Unavailable'}`}}}},
      ...(ring?{}:{scales:{x:{grid:{display:false},ticks:{maxRotation:0,autoSkip:true,color:'#64748b',font:{size:11}},border:{display:false}},y:{beginAtZero:true,max:props.max,grid:{color:'#eef2f7'},border:{display:false},ticks:{maxTicksLimit:5,color:'#64748b',font:{size:11},callback:v=>props.currency?new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(v):v}}}})}})
}
onMounted(draw);watch(()=>[props.labels,props.series,props.type],async()=>{await nextTick();draw()},{deep:true});onBeforeUnmount(()=>chart?.destroy())
</script>
