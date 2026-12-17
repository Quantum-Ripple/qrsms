import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

// The principal and finance portals use the same drawer and compact rail.
// Reset the default only when crossing a size boundary; keep manual toggles
// while working at the same size.
export function usePortalNavigation() {
  const route = useRoute()
  const mobileSidebarOpen = ref(false)
  const desktopSidebarCollapsed = ref(window.matchMedia('(width < 80rem)').matches)
  let desktop, compact, previousOverflow, returnFocus

  function closeMobileSidebar() { mobileSidebarOpen.value = false }
  function toggleMobileSidebar() { mobileSidebarOpen.value = !mobileSidebarOpen.value }
  function viewportChanged() {
    desktopSidebarCollapsed.value = compact.matches
    if (desktop.matches) closeMobileSidebar()
  }
  function keydown(event) {
    if (!mobileSidebarOpen.value) return
    if (event.key === 'Escape') closeMobileSidebar()
    if (event.key !== 'Tab') return
    const drawer = document.querySelector('.portal-drawer')
    const items = [...(drawer?.querySelectorAll('a[href], button:not(:disabled)') || [])]
      .filter(item => item.tabIndex >= 0 && item.getClientRects().length)
    const first = items[0], last = items.at(-1)
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
  }
  function restoreOverflow() {
    if (previousOverflow !== undefined) {
      document.body.style.overflow = previousOverflow
      previousOverflow = undefined
    }
  }
  watch(mobileSidebarOpen, async open => {
    if (open) {
      returnFocus = document.activeElement
      previousOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      await nextTick()
      document.querySelector('.portal-drawer .qr-close')?.focus()
    } else {
      restoreOverflow()
      // Wait for the workspace's inert attribute to be removed before focus.
      await nextTick()
      returnFocus?.focus()
    }
  })
  watch(() => route.fullPath, closeMobileSidebar)
  onMounted(() => {
    desktop = window.matchMedia('(min-width: 48rem)')
    compact = window.matchMedia('(width < 80rem)')
    desktop.addEventListener('change', viewportChanged)
    compact.addEventListener('change', viewportChanged)
    document.addEventListener('keydown', keydown)
  })
  onBeforeUnmount(() => {
    desktop?.removeEventListener('change', viewportChanged)
    compact?.removeEventListener('change', viewportChanged)
    document.removeEventListener('keydown', keydown)
    restoreOverflow()
  })
  return { mobileSidebarOpen, desktopSidebarCollapsed, closeMobileSidebar, toggleMobileSidebar }
}
