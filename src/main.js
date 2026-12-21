import { createApp } from 'vue'
import App from './App.vue'
import router from './routers'
import './style.css'

import Toast from "vue-toastification"
import "vue-toastification/dist/index.css"
import { VueQueryPlugin, QueryClient } from "@tanstack/vue-query"
import { createPinia } from 'pinia'
import { useAuthStore } from './stores/authStore'
import { configureSchoolWorkspace } from './stores/schoolContextStore'

const options = {
  timeout: 3000,
  position: "top-right",
}

const app = createApp(App)
const pinia = createPinia()
const queryClient = new QueryClient()

app.use(pinia)
   .use(Toast, options)
   .use(VueQueryPlugin, { queryClient })

const schoolContext = configureSchoolWorkspace(queryClient)

useAuthStore().boot().finally(async () => {
  if (['principal', 'director'].includes(useAuthStore().user?.role)) await schoolContext.init().catch(() => {})
  app.use(router)
  app.mount('#app')
})
