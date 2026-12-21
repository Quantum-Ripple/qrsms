<template>
  <div class="portal-shell institution-shell flex h-screen min-w-0 overflow-hidden bg-slate-50 text-slate-900">
    <SideBar :items="items" :title="capability === 'director' ? 'Institution' : 'Principal reports'" :collapsed="desktopSidebarCollapsed" @expand="desktopSidebarCollapsed = false" @logout="auth.logout()" />
    <div class="portal-frame flex min-w-0 flex-1 flex-col" :inert="mobileSidebarOpen || undefined">
      <AppBar :title="capability==='director'?'Director workspace':'Principal reports'" :show-search="false" :sidebar-collapsed="desktopSidebarCollapsed" :mobile-sidebar-open="mobileSidebarOpen" @menu-toggle="toggleMobileSidebar" @sidebar-toggle="desktopSidebarCollapsed=!desktopSidebarCollapsed" @logout="auth.logout()"><template #workspace-identity><div class="institution-identity"><strong>{{ name }}</strong><span>{{ auth.user?.role==='director'?'Director':'Principal' }}</span></div></template></AppBar>
      <main id="institution-content" class="portal-content flex-1 overflow-y-auto overscroll-contain"><div class="portal-workspace">
        <p v-if="context.error" class="ins-note" role="status">{{ context.error }}</p>
        <InstitutionalReport v-if="!context.loading && !context.switching && context.workspace === (capability === 'director' ? 'director' : 'principal-reports')" :capability="capability" :section="section" :key="`${capability}:${context.generation}`" />
        <p v-else class="ins-panel" role="status">Validating authorized workspace…</p>
      </div></main>
    </div>
    <Teleport to="body"><div v-if="mobileSidebarOpen" class="portal-drawer fixed inset-0 z-[60] flex md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
      <button class="absolute inset-0 bg-slate-950/45" aria-label="Close navigation" tabindex="-1" @click="closeMobileSidebar" />
      <SideBar class="relative z-10 h-full max-w-[85vw] shadow-xl" :items="items" :title="capability==='director'?'Institution':'Principal reports'" mobile @navigate="closeMobileSidebar" @close="closeMobileSidebar" @logout="auth.logout()" />
    </div></Teleport>
  </div>
</template>
<script setup>
import { computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { useSchoolContextStore } from '@/stores/schoolContextStore'
import { usePortalNavigation } from '@/composables/usePortalNavigation'
import SideBar from '../principals/components/SideBar.vue'
import AppBar from '../principals/components/AppBar.vue'
import InstitutionalReport from '@/institutional/InstitutionalReport.vue'
import '@/styles/admin-portals.css'
import '@/institutional/institutional.css'
const props = defineProps({ capability: { type: String, default: 'director' }, section: { type: String, default: 'overview' } })
const auth = useAuthStore(), context = useSchoolContextStore(), route = useRoute()
const { mobileSidebarOpen, desktopSidebarCollapsed, closeMobileSidebar, toggleMobileSidebar } = usePortalNavigation()
const name = computed(() => `${auth.user?.first_name || ''} ${auth.user?.last_name || ''}`.trim() || auth.user?.email || '')
const items = computed(() => {
  const name = props.capability === 'director' ? 'DirectorPortal' : 'PrincipalInstitutionalReports'
  return ['Overview', 'Schools', 'Finance', 'Academics', 'Reports'].map(label => ({ label, route: { name, params: { section: label.toLowerCase() } } }))
})
watch(() => route.fullPath, closeMobileSidebar)
</script>
