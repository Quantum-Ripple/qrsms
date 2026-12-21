import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import api from '@/api/axios'
import { useSchoolContextStore } from '@/stores/schoolContextStore'

export function useInstitutionalReport(props) {
  const context=useSchoolContextStore(), router=useRouter()
  const schools=computed(()=>props.capability==='director'?context.oversightAssignments:context.assignments)
  const selected=ref(schools.value.map(s=>s.school_id)), terms=ref({}), catalog=ref([])
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Nairobi',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
  const fromDate=ref(today.slice(0,8)+'01'),toDate=ref(today),salaryYear=ref(today.slice(0,4)),salaryMonth=ref(Number(today.slice(5,7)))
  const report=ref(null),loading=ref(false),exporting=ref(false),error=ref(''),controlsOpen=ref(false),preset=ref('month')
  let active=true,serial=0,catalogSerial=0,controller,catalogController,ready=false
  const chosen=computed(()=>schools.value.filter(s=>selected.value.includes(s.school_id)))
  const commonTerm=computed(()=>{
    const rows=catalog.value.filter(s=>selected.value.includes(s.school_id)).map(s=>{
      const selectedTerm=terms.value[s.school_id]
      if(!selectedTerm)return s.period
      const term=s.terms.find(t=>String(t.id)===String(selectedTerm))
      return term?{...term,term_id:term.id}:null
    })
    return rows.length===selected.value.length&&rows.length&&rows.every(p=>p?.term_id&&p.start_date&&p.end_date&&p.start_date===rows[0].start_date&&p.end_date===rows[0].end_date)?rows[0]:null
  })
  function setPreset(value){
    preset.value=value
    if(value==='term'&&commonTerm.value){fromDate.value=commonTerm.value.start_date;toDate.value=commonTerm.value.end_date<today?commonTerm.value.end_date:today}
    if(value==='month'){fromDate.value=today.slice(0,8)+'01';toDate.value=today}
    if(value==='year'){fromDate.value=today.slice(0,4)+'-01-01';toDate.value=today}
  }
  const parameters=()=>({capability:props.capability,schools:selected.value.join(','),from:fromDate.value,to:toDate.value,
    terms:JSON.stringify(Object.fromEntries(Object.entries(terms.value).filter(([id,v])=>v&&selected.value.some(s=>String(s)===id)))),
    ...(salaryYear.value?{salary_year:salaryYear.value}:{}),...(salaryMonth.value?{salary_month:salaryMonth.value}:{}),
    ...(['academics','reports'].includes(props.section)?{include:'academics'}:{})})
  function invalidate(){serial++;controller?.abort();report.value=null;loading.value=false;error.value=''}
  watch([selected,terms,fromDate,toDate,salaryYear,salaryMonth],invalidate,{deep:true,flush:'sync'})
  async function loadCatalog(){
    const call=++catalogSerial;catalogController?.abort();catalogController=new AbortController()
    try{const {data}=await api.get('institutional/catalog/',{params:{capability:props.capability,schools:schools.value.map(s=>s.school_id).join(',')},signal:catalogController.signal,_schoolReport:true});if(active&&call===catalogSerial)catalog.value=data.schools}
    catch(failure){if(active&&call===catalogSerial&&failure.code!=='ERR_CANCELED')error.value=failure.response?.data?.detail||'School periods could not be loaded.'}
  }
  async function loadReport(){
    invalidate();if(!selected.value.length)return
    const call=serial;loading.value=true;controller=new AbortController()
    try{const {data}=await api.get('institutional/report/',{params:parameters(),signal:controller.signal,_schoolReport:true});if(active&&call===serial){report.value=data;controlsOpen.value=false}}
    catch(failure){if(active&&call===serial&&failure.code!=='ERR_CANCELED')error.value=typeof failure.response?.data?.detail==='string'?failure.response.data.detail:'The report could not be loaded. Check access and reporting dates, then try again.'}
    finally{if(active&&call===serial)loading.value=false}
  }
  async function exportCsv(purpose='financial'){
    const call=serial;exporting.value=true
    try{const {data}=await api.get('institutional/report/',{params:{...parameters(),export:'csv',purpose},responseType:'blob',_schoolReport:true});if(!active||call!==serial)return;const url=URL.createObjectURL(data),link=document.createElement('a');link.href=url;link.download=`qrsms-${purpose}-report.csv`;link.click();URL.revokeObjectURL(url)}
    catch{if(active&&call===serial)error.value='The export could not be verified. Refresh the report before trying again.'}
    finally{if(active)exporting.value=false}
  }
  async function manage(id){if(await context.enterWorkspace('principal',id))await router.push('/principal')}
  watch(()=>props.section,()=>{if(ready&&['academics','reports'].includes(props.section)&&(!report.value||report.value.schools.some(s=>!Object.hasOwn(s,'academic'))))void loadReport()})
  onMounted(async()=>{if(context.features.institutional_reporting&&schools.value.length){await loadCatalog();if(!active)return;if(commonTerm.value&&commonTerm.value.start_date<=today)setPreset('term');ready=true;await loadReport()}})
  onBeforeUnmount(()=>{active=false;serial++;catalogSerial++;controller?.abort();catalogController?.abort()})
  return {context,schools,selected,terms,catalog,fromDate,toDate,salaryYear,salaryMonth,report,loading,exporting,error,controlsOpen,preset,chosen,commonTerm,today,setPreset,loadReport,exportCsv,manage}
}
