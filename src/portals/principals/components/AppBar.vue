
<template>
  <header class="qr-appbar">
    <!-- LEFT: Menu and greeting -->
    <div class="qr-appbar-left">
      <button
        type="button"
        class="qr-icon-button qr-desktop-sidebar-toggle"
        :aria-label="props.sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'"
        :aria-expanded="!props.sidebarCollapsed"
        aria-controls="principal-sidebar"
        :title="props.sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'"
        @click="$emit('sidebar-toggle')"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path :d="props.sidebarCollapsed ? 'm9 18 6-6-6-6' : 'm15 18-6-6 6-6'" />
        </svg>
      </button>

      <button
        type="button"
        class="qr-icon-button qr-mobile-menu"
        :aria-label="props.mobileSidebarOpen ? 'Close navigation menu' : 'Open navigation menu'"
        :aria-expanded="props.mobileSidebarOpen"
        aria-controls="principal-sidebar-mobile"
        @click="emit('menu-toggle')"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      <div class="qr-greeting">
        <span class="qr-greeting-accent"></span>
        <h1 data-testid="app-title">{{ title }}</h1>
      </div>
    </div>

    <!-- CENTER: Search -->
    <div v-if="showSearch" ref="searchRoot" class="qr-search-wrap" :data-open="search.isOpen.value" @keydown="search.keydown">
      <button type="button" class="qr-search-mobile" aria-label="Open search" :aria-expanded="search.isOpen.value" @click="search.open">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="10.8" cy="10.8" r="7.2" /><path d="m16 16 5 5" /></svg>
      </button>
      <div class="qr-search" role="search" @click="search.open">
        <svg class="qr-search-icon" viewBox="0 0 24 24"
          fill="none" stroke="currentColor" stroke-width="1.9"
          stroke-linecap="round">
          <circle cx="10.8" cy="10.8" r="7.2" />
          <path d="m16 16 5 5" />
        </svg>

        <input
          ref="searchInput"
          v-model="searchQuery"
          type="search"
          role="combobox"
          autocomplete="off"
          maxlength="100"
          aria-autocomplete="list"
          aria-controls="qr-search-results"
          :aria-expanded="search.isOpen.value"
          :aria-activedescendant="search.activeId.value"
          @focus="search.open"
          placeholder="Search students, staff, invoices..."
          aria-label="Search"

        />

        <kbd class="qr-search-shortcut">Ctrl + K</kbd>
      </div>
      <div v-if="search.isOpen.value" id="qr-search-results" class="qr-search-results" role="listbox" aria-label="Search results" :aria-busy="search.loading.value">
        <div v-if="search.message.value" class="qr-search-status" :class="{ 'qr-search-error': search.error.value }" role="status">{{ search.message.value }}</div>
        <div v-for="group in search.groups.value" :key="group.type" role="group" :aria-label="group.label">
          <p class="qr-search-category" aria-hidden="true">{{ group.label }}</p>
          <button v-for="result in group.items" :id="'qr-search-result-' + result.index" :key="result.id" type="button" class="qr-search-result" role="option" tabindex="-1" :aria-selected="search.selected.value === result.index" @pointerdown.prevent @click="search.navigate(result)">
            <strong>{{ result.title }}</strong>
            <span>{{ result.description }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- RIGHT: Academic context and profile -->
    <div class="qr-appbar-right">
      <slot name="workspace-identity" />
      <SchoolSwitcher />
      <NotificationBell v-if="!managementIdentity(auth.user) || (schoolContext.workspace === 'principal' && schoolContext.selected)" />
      <div v-if="!managementIdentity(auth.user) || (schoolContext.workspace === 'principal' && schoolContext.selected)" class="qr-context-desktop">
        <AcademicContextSelector />
      </div>

      <!-- Mobile academic context -->
      <button
        v-if="!managementIdentity(auth.user) || (schoolContext.workspace === 'principal' && schoolContext.selected)"
        type="button"
        class="qr-icon-button qr-mobile-context"
        aria-label="Academic context"
        aria-haspopup="dialog"
        :aria-expanded="showMobileContext"
        @click="showMobileContext = !showMobileContext"
      >
        <svg viewBox="0 0 24 24" fill="none"
          stroke="currentColor" stroke-width="1.8"
          stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M8 3v4M16 3v4M3 10h18" />
        </svg>
      </button>

      <!-- Profile -->
      <div ref="profileRoot" class="qr-profile-root">
        <button
          type="button"
          class="qr-avatar"
          aria-label="Open profile menu"
          aria-haspopup="menu"
          :aria-expanded="showProfileMenu"
          @click="showProfileMenu = !showProfileMenu"
        >
          {{ userInitial }}
        </button>

        <transition name="qr-dropdown">
          <div
            v-if="showProfileMenu"
            class="qr-profile-dropdown"
            role="menu"
          >
            <div class="qr-profile-details">
              <div class="qr-profile-avatar">
                {{ userInitial }}
              </div>

              <div class="qr-profile-info">
                <strong>{{ fullName }}</strong>
                <span>{{ auth.user?.role === 'director' ? 'Director' : 'Principal' }}</span>
              </div>
            </div>

            <div class="qr-dropdown-divider"></div>

            <button
              type="button"
              class="qr-logout-action"
              role="menuitem"
              @click="handleLogout"
            >
              <svg viewBox="0 0 24 24" fill="none"
                stroke="currentColor" stroke-width="1.8"
                stroke-linecap="round" stroke-linejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <path d="m16 17 5-5-5-5M21 12H9" />
              </svg>

              Logout
            </button>
          </div>
        </transition>
      </div>
    </div>

    <!-- Mobile academic selector popover -->
    <transition name="qr-dropdown">
      <div
        v-if="showMobileContext"
        ref="contextRoot"
        class="qr-mobile-context-panel"
        role="dialog"
        aria-label="Academic context"
      >
        <div class="qr-context-heading">
          Academic Context
          <button
            type="button"
            aria-label="Close academic context"
            @click="showMobileContext = false"
          >
            &times;
          </button>
        </div>

        <AcademicContextSelector />
      </div>
    </transition>
  </header>
</template>

<script setup>
import { managementIdentity } from '@/schoolContext/transport.js'
import {
  computed,
  ref,
  watch,
  onMounted,
  onBeforeUnmount,
} from 'vue'

import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { useAcademicContextStore, academicIdentity } from '@/stores/academicContextStore'
import AcademicContextSelector from '@/components/AcademicContextSelector.vue'
import SchoolSwitcher from '@/components/SchoolSwitcher.vue'
import { useSchoolContextStore } from '@/stores/schoolContextStore'
import { useGlobalSearch } from '@/search/useGlobalSearch.js'
import NotificationBell from '@/components/NotificationBell.vue'

const props = defineProps({
  showSearch: { type: Boolean, default: true },
  title: {
    type: String,
    default: '',
  },
  sidebarCollapsed: {
    type: Boolean,
    default: false,
  },
  mobileSidebarOpen: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits([
  'menu-toggle',
  'sidebar-toggle',
  'logout',
])

const auth = useAuthStore()
const academicContext = useAcademicContextStore()
const schoolContext = useSchoolContextStore()
const route = useRoute()

const showProfileMenu = ref(false)
const showMobileContext = ref(false)
const profileRoot = ref(null)
const contextRoot = ref(null)
const search = useGlobalSearch()
const { root: searchRoot, input: searchInput, query: searchQuery } = search

const fullName = computed(() => {
  const firstName = auth.user?.first_name || ''
  const lastName = auth.user?.last_name || ''

  return `${firstName} ${lastName}`.trim() || (auth.user?.role === 'director' ? 'Director' : 'Principal')
})

const userInitial = computed(() =>
  fullName.value.charAt(0).toUpperCase()
)

/*
  Retain the existing academic-context initialization.
*/
watch(
  () => academicIdentity(auth.user),
  (id) => {
    if (id) academicContext.init().catch(() => {})
    else academicContext.clear()
  },
  { immediate: true }
)

watch(
  () => route.fullPath,
  () => {
    showProfileMenu.value = false
    showMobileContext.value = false
  }
)

function handleGlobalKeydown(event) {
  if (
    props.showSearch && (event.ctrlKey || event.metaKey) &&
    event.key.toLowerCase() === 'k'
  ) {
    event.preventDefault()

    search.open()
  }

  if (event.key === 'Escape') {
    search.close(true)
    showProfileMenu.value = false
    showMobileContext.value = false
  }
}

function handleDocumentClick(event) {
  search.outside(event)
  if (
    profileRoot.value &&
    !profileRoot.value.contains(event.target)
  ) {
    showProfileMenu.value = false
  }

  if (
    contextRoot.value &&
    !contextRoot.value.contains(event.target) &&
    !event.target.closest('.qr-mobile-context')
  ) {
    showMobileContext.value = false
  }
}

function handleLogout() {
  search.close()
  showProfileMenu.value = false
  emit('logout')
}

const refreshAcademicContext = () => academicContext.init().catch(() => {})

onMounted(() => {
  window.addEventListener('focus', refreshAcademicContext)
  document.addEventListener('keydown', handleGlobalKeydown)
  document.addEventListener('pointerdown', handleDocumentClick)
})

onBeforeUnmount(() => {
  window.removeEventListener('focus', refreshAcademicContext)
  document.removeEventListener('keydown', handleGlobalKeydown)
  document.removeEventListener('pointerdown', handleDocumentClick)
})
</script>

<style scoped src="../../../styles/portal-appbar.css"></style>
