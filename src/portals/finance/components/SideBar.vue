<template>
  <aside
    class="qr-sidebar"
    :id="mobile ? 'finance-sidebar-mobile' : 'finance-sidebar'"
    :class="{
      'qr-sidebar--mobile': mobile,
      'qr-sidebar--desktop': !mobile,
      'qr-sidebar--collapsed': collapsed && !mobile,
    }"
  >
    <!-- BRAND HEADER -->
    <div class="qr-brand">
      <div class="qr-brand-content">
        <div class="qr-logo">
          <svg viewBox="0 0 56 56" fill="none" aria-hidden="true">
            <path
              d="M45 26A18 18 0 1 0 12 36"
              stroke="white"
              stroke-width="5.5"
              stroke-linecap="round"
            />
            <path
              d="M7 43C18 33 27 35 36 40C42 44 46 45 51 42"
              stroke="#f97316"
              stroke-width="5"
              stroke-linecap="round"
            />
            <path
              d="M12 48C23 41 32 43 39 47"
              stroke="#bfdbfe"
              stroke-width="3.5"
              stroke-linecap="round"
            />
          </svg>
        </div>

         <div class="qr-brand-text">
          <strong>QRSMS</strong>
          <span><i>Simple.Reliable.Trusted</i></span>
        </div>
      </div>

      <button
        v-if="mobile"
        type="button"
        class="qr-close"
        aria-label="Close menu"
        @click="$emit('close')"
      >
        &times;
      </button>
    </div>

    <!-- SCHOOL -->
    <div class="qr-school-section">
      <div class="qr-school-card">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
          class="qr-school-icon"
        >
          <path d="M3 21h18M5 21V9l7-5 7 5v12" />
          <path d="M9 21v-6h6v6M9 10h.01M15 10h.01" />
          <path d="M2 11l10-8 10 8" />
        </svg>

        <span class="qr-school-name">
          {{ title || 'Your School' }}
        </span>

        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          class="qr-school-chevron"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </div>
    </div>

    <!-- MAIN NAVIGATION -->
    <nav class="qr-navigation" aria-label="Finance navigation">
      <div
        v-for="item in items"
        :key="item.label"
        class="qr-nav-group"
      >
        <!-- EXPANDABLE MENU -->
        <button
          v-if="item.children?.length"
          type="button"
          class="qr-nav-item"
          :class="{ 'qr-nav-active': isGroupActive(item) }"
          :aria-label="collapsed ? item.label : undefined"
          :title="collapsed ? item.label : undefined"
          :aria-expanded="openSubmenu === item.label"
          @click="handleGroupClick(item.label)"
        >
          <svg
            class="qr-nav-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path
              v-for="(path, index) in getIcon(item.label)"
              :key="index"
              :d="path"
            />
          </svg>

          <span class="qr-nav-label">{{ item.label }}</span>

          <svg
            class="qr-nav-chevron"
            :class="{ 'qr-rotate': openSubmenu === item.label }"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="m9 5 7 7-7 7" />
          </svg>
        </button>

        <!-- STANDARD MENU -->
        <router-link
          v-else
          :to="item.route"
          class="qr-nav-item"
          :class="{ 'qr-nav-active': isActive(item.route) }"
          :aria-label="collapsed ? item.label : undefined"
          :title="collapsed ? item.label : undefined"
          :aria-current="isActive(item.route) ? 'page' : undefined"
          @click="$emit('navigate')"
        >
          <svg
            class="qr-nav-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path
              v-for="(path, index) in getIcon(item.label)"
              :key="index"
              :d="path"
            />
          </svg>

          <span class="qr-nav-label">{{ item.label }}</span>
        </router-link>

        <!-- CHILD ROUTES -->
        <div
          v-if="item.children?.length && openSubmenu === item.label"
          class="qr-submenu"
        >
          <router-link
            v-for="sub in item.children"
            :key="sub.label"
            :to="sub.route"
            class="qr-submenu-item"
            :class="{ 'qr-submenu-active': isActive(sub.route) }"
            :aria-current="isActive(sub.route) ? 'page' : undefined"
            :title="collapsed ? item.label : undefined"
            @click="$emit('navigate')"
          >
            {{ sub.label }}
          </router-link>
        </div>
      </div>
    </nav>

    <!-- FOOTER -->
    <div class="qr-sidebar-footer">
      <div class="qr-footer-divider"></div>

      <button
        type="button"
        class="qr-logout"
        @click="$emit('logout')"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <path d="m16 17 5-5-5-5M21 12H9" />
        </svg>

        <span>Logout</span>
      </button>

      <!-- Decorative brand waves -->
      <svg
        class="qr-footer-waves"
        viewBox="0 0 280 70"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 12C70 29 125 70 205 57C238 51 260 43 280 35V70H0Z"
          fill="#f97316"
        />
        <path
          d="M0 63C83 81 179 65 280 22V70H0Z"
          fill="#2563eb"
        />
        <path
          d="M0 69C95 73 190 65 280 52V70H0Z"
          fill="#1d4ed8"
        />
      </svg>
    </div>
  </aside>
</template>

<script setup>
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const props = defineProps({
  title: {
    type: String,
    default: '',
  },
  items: {
    type: Array,
    default: () => [],
  },
  mobile: {
    type: Boolean,
    default: false,
  },
  collapsed: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['navigate', 'logout', 'close', 'expand'])

const route = useRoute()
const router = useRouter()
const openSubmenu = ref(null)

function isActive(target) {
  if (!target?.name) return false
  if (route.meta.activeNav === target.name) return true

  // School Fee redirects to a tab inside its unnamed parent route.
  const targetRecord = router.resolve(target).matched.at(-1)

  return route.matched.some(
    (record) => record.name === target.name ||
      (targetRecord?.redirect && record.path === targetRecord.path)
  )
}

function isGroupActive(item) {
  return item.children?.some(
    (child) => isActive(child.route)
  ) ?? false
}

function toggleSubmenu(label) {
  openSubmenu.value =
    openSubmenu.value === label ? null : label
}

function handleGroupClick(label) {
  if (props.collapsed && !props.mobile) {
    openSubmenu.value = label
    emit('expand')
    return
  }

  toggleSubmenu(label)
}

function syncActiveGroup() {
  const activeGroup = props.items.find(isGroupActive)

  if (activeGroup) {
    openSubmenu.value = activeGroup.label
  }
}

watch(
  () => [route.fullPath, props.items],
  syncActiveGroup,
  { immediate: true }
)

/*
  SVG icons.
  No external icon package required.
*/
const icons = {
  Dashboard: [
    'm3 10 9-7 9 7',
    'M5 9v12h14V9',
    'M9 21v-7h6v7',
  ],
  'School Fee': [
    'M12 2C7 2 3 4 3 7s4 5 9 5 9-2 9-5-4-5-9-5Z',
    'M3 7v5c0 3 4 5 9 5s9-2 9-5V7',
    'M3 12v5c0 3 4 5 9 5s9-2 9-5v-5',
  ],
  'Payment Register': [
    'M5 3h14v18l-3-2-4 2-4-2-3 2V3Z',
    'M8 7h8M8 11h8M8 15h4',
  ],
  'Payment Verification': [
    'M5 3h14v18H5V3Z',
    'M8 7h8M8 11h4m-4 5 2 2 5-5',
  ],
  'Fee Invoices': [
    'M7 3h10a2 2 0 0 1 2 2v16l-7-3-7 3V5a2 2 0 0 1 2-2Z',
    'M9 8h6M9 12h6',
  ],
  'Generate Bills': [
    'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z',
    'M14 2v6h6M8 15h8M12 11v8',
  ],
  Expenditures: [
    'M3 5h18v15H3V5Z',
    'M3 10h18M16 15h2',
    'm8 14 3 3-3 3M5 17h6',
  ],
  'Transport Billing': [
    'M5 17h14M6 17v2h2v-2m8 0v2h2v-2',
    'M5 17l1-7h12l1 7M8 10l1.5-4h5L16 10',
    'M8 14h.01M16 14h.01',
  ],
  Payroll: [
    'M3 5h18v14H3V5Z',
    'M7 9h4M7 13h3M15 10a2 2 0 1 0 0 4',
    'M13 18v-1a3 3 0 0 1 6 0v1',
  ],
  Arrears: [
    'M12 3a9 9 0 1 0 9 9',
    'M12 7v5l3 3',
    'M16 3h5v5M21 3l-5 5',
  ],
  Announcements: [
    'M3 10v4h4l12 5V5L7 10H3Z',
    'M7 14l2 7h3l-2-6M22 9v6',
  ],
  'How to pay': [
    'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z',
    'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
  ],
  Settings: [
    'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
    'M19 12a7 7 0 0 0-.2-1.8L21 8l-3-3-2.2 2.2A7 7 0 0 0 14 7V4h-4v3a7 7 0 0 0-1.8.2L6 5 3 8l2.2 2.2A7 7 0 0 0 5 12c0 .6.1 1.2.2 1.8L3 16l3 3 2.2-2.2A7 7 0 0 0 10 17v3h4v-3a7 7 0 0 0 1.8-.2L18 19l3-3-2.2-2.2c.1-.6.2-1.2.2-1.8Z',
  ],
}

function getIcon(label) {
  if (label === 'Communication') return icons.Announcements
  return icons[label] || icons.Dashboard
}
</script>

<style scoped src="../../../styles/portal-sidebar.css"></style>
