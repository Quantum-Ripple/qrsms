
<template>
  <div class="portal-shell flex h-screen h-[100dvh] min-w-0 overflow-hidden bg-[#f8fafc] text-slate-900">
    <SimpleSideBar
      :items="navItems"
      :title="sidebarTitle"
      :collapsed="desktopSidebarCollapsed"
      @expand="desktopSidebarCollapsed = false"
      @logout="onLogout"
    />

    <div class="portal-frame flex min-w-0 flex-1 flex-col" :inert="mobileSidebarOpen || undefined">
      <SimpleAppBar
        :title="pageTitle"
        :sidebar-collapsed="desktopSidebarCollapsed"
        :mobile-sidebar-open="mobileSidebarOpen"
        @menu-toggle="toggleMobileSidebar"
        @sidebar-toggle="desktopSidebarCollapsed = !desktopSidebarCollapsed"
        @logout="onLogout"
      />

      <main
        id="principal-content"
        class="portal-content flex-1 overflow-y-auto overscroll-contain"
      >
        <div class="portal-workspace">
          <p v-if="schoolContext.error" class="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">{{ schoolContext.error }}</p>
          <div v-if="managementIdentity(auth.user) && schoolContext.selected" class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-950" aria-label="School workspace">
            <span><strong>{{ auth.user?.role === 'director' ? 'Director' : 'Principal' }}</strong> · {{ schoolContext.schoolName }} · School operations</span>
            <div class="flex flex-wrap gap-4"><RouterLink v-if="schoolContext.canOversee" to="/director" class="font-medium underline">Institution overview</RouterLink><RouterLink v-if="schoolContext.canReport" to="/principal-reports" class="font-medium underline">Consolidated reports</RouterLink></div>
          </div>
          <router-view v-if="!managementIdentity(auth.user) || (schoolContext.workspace === 'principal' && schoolContext.selected && !schoolContext.switching)" :key="`${schoolContext.scopeKey}:${$route.path}`" />
          <div v-else class="rounded-xl bg-white p-5 text-sm text-slate-600" role="status">
            {{ schoolContext.loading || schoolContext.switching ? 'Loading authorized school workspace…' : 'Choose an authorized school to continue.' }}
            <button v-if="!schoolContext.loading && !schoolContext.loaded" class="ml-3 underline" @click="schoolContext.init().catch(() => {})">Retry</button>
          </div>
        </div>
      </main>
    </div>

    <Teleport to="body">
      <transition name="drawer-fade">
        <div
          v-if="mobileSidebarOpen"
          class="portal-drawer fixed inset-0 z-[60] flex md:hidden" role="dialog" aria-modal="true" aria-label="Navigation"
        >
          <button
            type="button"
            aria-label="Close navigation"
            tabindex="-1"
            class="absolute inset-0 bg-slate-950/45"
            @click="closeMobileSidebar"
          />

          <SimpleSideBar
            class="relative z-10 h-full max-w-[85vw] shadow-xl"
            :items="navItems"
            :title="sidebarTitle"
            mobile
            @navigate="closeMobileSidebar"
            @close="closeMobileSidebar"
            @logout="onLogout"
          />
        </div>
      </transition>
    </Teleport>

    <BottomBar :inert="mobileSidebarOpen || undefined" />
  </div>
</template>

<script setup>
import { managementIdentity } from '@/schoolContext/transport.js'
import { computed, watch, ref, onMounted, onBeforeUnmount } from 'vue'
import { usePortalNavigation } from '@/composables/usePortalNavigation'
import '@/styles/admin-portals.css'
import { useRoute } from 'vue-router'
import SimpleAppBar from '../components/AppBar.vue'
import SimpleSideBar from '../components/SideBar.vue'
import BottomBar from '../components/BottomBar.vue'
import Auth from '../api/Auth'
import { useAuthStore } from '@/stores/authStore'
import { useSchoolContextStore } from '@/stores/schoolContextStore'
import { communicationSidebar } from '@/communication/navigation.js'

const navItems = computed(() => [
  {
    label: 'Dashboard',
    route: { name: 'PrincipalDashboard' },
  },
  {
    label: 'Students',
    route: { name: 'PrincipalStudents' },
  },
  {
    label: 'Staff',
    children: [
      { label: 'Teachers', route: { name: 'PrincipalTeachers' } },
      { label: 'Non-Teaching Staff', route: { name: 'PrincipalOtherStaff' } },
    ],
  },
  {
    label: 'Parents',
    route: { name: 'ParentsList' },
  },
  {
    label: 'Finance',
    children: [
      { label: 'Fee Overview', route: { name: 'PrincipalFeeOverview' } },
      { label: 'Detailed Transactions', route: { name: 'PrincipalDetailedTransactions' } },
      { label: 'Expenditure Summary', route: { name: 'PrincipalExpenditureSummary' } },
      { label: 'Payroll', route: { name: 'PrincipalPayroll' } },
    ],
  },
  {
    label: 'Attendance',
    route: { name: 'PrincipalAttendanceManagement' },
  },
  {
    label: 'Academics',
    children: [
      { label: 'Create Assessments', route: { name: 'ExamManagement' } },
      { label: 'Results', route: { name: 'ClassResultsView' } },
      { label: 'Release Results', route: { name: 'ReleaseResults' } },
    ],
  },
  {
    label: 'Reports',
    route: { name: 'PrincipalReports' },
  },
  {
    label: 'Promotions',
    route: { name: 'Promotions' },
  },
  auth.user?.role === 'admin' ? { label: 'Announcements', route: { name: 'AdminAnnouncements' } } : communicationSidebar('principal'),
  {
    label: 'Calendar',
    route: { name: 'PrincipalCalendar' },
  },
  {
    label: 'Configurations',
    route: { name: 'Configurations' },
  },
  {
    label: 'Settings',
    route: { name: 'PrincipalSettings' },
  },
])

const auth = useAuthStore()
const schoolContext = useSchoolContextStore()
const route = useRoute()

const { mobileSidebarOpen, desktopSidebarCollapsed, closeMobileSidebar, toggleMobileSidebar } = usePortalNavigation()
const sidebarTitle = computed(() => managementIdentity(auth.user) ? schoolContext.schoolName : auth.user?.school_name || '')

function markDirty(event) {
  if (!event.target?.closest?.('.qr-appbar') && event.target?.closest?.('form, [role="dialog"]')) schoolContext.dirty = true
}
onMounted(() => {
  document.addEventListener('input', markDirty, true)
  document.addEventListener('change', markDirty, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('input', markDirty, true)
  document.removeEventListener('change', markDirty, true)
})

const currentHour = ref(new Date().getHours())

const greeting = computed(() =>
  currentHour.value < 12
    ? 'Good morning'
    : currentHour.value < 17
      ? 'Good afternoon'
      : 'Good evening'
)

const pageTitle = computed(() =>
  `${greeting.value}${auth.user?.first_name ? `, ${auth.user.first_name}` : ''}`
)

watch(
  () => route.fullPath,
  () => {
    closeMobileSidebar()
    currentHour.value = new Date().getHours()
  }
)

async function onLogout() {
  closeMobileSidebar()

  if (window.confirm('Are you sure you want to log out?')) {
    await Auth.logout()
  }
}
</script>

<style scoped>
.drawer-fade-enter-active,
.drawer-fade-leave-active {
  transition: opacity 0.18s ease;
}

.drawer-fade-enter-from,
.drawer-fade-leave-to {
  opacity: 0;
}
</style>
