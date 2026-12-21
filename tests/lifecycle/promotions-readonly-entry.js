// Diagnostic entry only, never imported by the production application.
// All school HTTP is served by the authorized GET-only PostgreSQL read-only bridge.
import { createApp, h, ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import Toast from 'vue-toastification'
import 'vue-toastification/dist/index.css'
import '../../src/style.css'
import api from '../../src/api/axios.js'
import { useAuthStore } from '../../src/stores/authStore.js'
import { fetchTransitionStudents } from '../../src/portals/principals/api/promotions.js'

const bridge='http://127.0.0.1:8767'
// Initialize the application's existing auth/router import graph first, as the
// normal entry does; importing its routed component first creates a TDZ cycle.
const {default:Promotions}=await import('../../src/portals/principals/views/Promotions.vue')
const context=await (await fetch(`${bridge}/__context/`)).json()
const pinia=createPinia();setActivePinia(pinia)
const auth=useAuthStore();auth.user=context.user;auth.ready=true
api.defaults.baseURL=context.api
const calls=[]
api.interceptors.request.use(config=>{
  if(!['get','options'].includes((config.method||'get').toLowerCase()))throw new Error('The diagnostic browser never performs writes.')
  calls.push({path:config.url,params:config.params,method:config.method})
  return config
})
const component=ref(null)
window.__promotionsReadonly={context,calls,get vm(){return component.value},fetchTransitionStudents}
createApp({render:()=>h(Promotions,{ref:component})}).use(pinia).use(Toast).mount('#app')
