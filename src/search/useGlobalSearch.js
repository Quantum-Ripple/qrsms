import { operationalRole } from '@/schoolContext/transport.js'
import { operationalScope } from '@/schoolContext/transport.js'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { searchRecords } from '@/api/search.js'
import { categoryLabels, resolveSearchResult } from './navigation.js'
import '@/styles/global-search.css'

export function useGlobalSearch() {
  const auth = useAuthStore()
  const route = useRoute()
  const router = useRouter()
  const root = ref(null)
  const input = ref(null)
  const isOpen = ref(false)
  const query = ref('')
  const results = ref([])
  const loading = ref(false)
  const error = ref('')
  const selected = ref(-1)
  let timer, controller, generation = 0
  let previousFocus

  const groups = computed(() => {
    const grouped = new Map()
    results.value.forEach((result, index) => {
      if (!grouped.has(result.entity_type)) grouped.set(result.entity_type, { type: result.entity_type, label: categoryLabels[result.entity_type], items: [] })
      grouped.get(result.entity_type).items.push({ ...result, index })
    })
    return [...grouped.values()]
  })
  const activeId = computed(() => selected.value >= 0 ? `qr-search-result-${selected.value}` : undefined)
  const message = computed(() => query.value.trim().length < 2 ? 'Type at least 2 characters to search.'
    : loading.value ? 'Searching…' : error.value || (!results.value.length ? 'No results found.' : ''))

  function cancel() {
    generation += 1
    clearTimeout(timer)
    controller?.abort()
    controller = null
    loading.value = false
  }
  function close(restoreFocus = false) {
    const wasOpen = isOpen.value
    isOpen.value = false
    cancel()
    results.value = []
    selected.value = -1
    if (restoreFocus && wasOpen) {
      if (previousFocus && previousFocus !== input.value) previousFocus.focus?.()
      else input.value?.blur?.()
    }
  }
  async function open() {
    if (!isOpen.value) {
      previousFocus = document.activeElement
      isOpen.value = true
    }
    await nextTick()
    input.value?.focus()
  }
  function outside(event) {
    if (isOpen.value && !root.value?.contains(event.target)) close()
  }
  async function navigate(result) {
    const current = generation
    const target = resolveSearchResult(result, operationalRole(auth.user))
    if (!target || !router.hasRoute(target.name)) return
    // Parent learner endpoints use the existing child store's selection.
    if (auth.user?.role === 'parent' && ['assignment', 'note'].includes(result.entity_type)) {
      const { useChildStore } = await import('@/portals/parents/store/childStore.js')
      const child = useChildStore()
      await child.load()
      if (current !== generation) return
      const match = child.children.find(student => Number(student.id) === Number(result.navigation?.student_id))
      if (!match) return
      child.select(match.id)
    }
    if (auth.user?.role === 'teacher' && result.entity_type === 'class_subject') {
      const { useClassStore } = await import('@/stores/classStore.js')
      if (current !== generation) return
      const assignment = auth.user.teaching_assignments?.find(item => Number(item.id) === Number(result.id))
      if (!assignment) return
      useClassStore().setClass(assignment)
    }
    close()
    await router.push(target)
  }
  function keydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault()
      close(true)
    } else if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault()
      if (!results.value.length) return
      const step = event.key === 'ArrowDown' ? 1 : -1
      selected.value = (selected.value + step + results.value.length) % results.value.length
      nextTick(() => root.value?.querySelector(`#${activeId.value}`)?.scrollIntoView({ block: 'nearest' }))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (selected.value >= 0) navigate(results.value[selected.value])
    } else if (event.key === 'Tab') close()
  }

  watch([query, isOpen], () => {
    cancel()
    results.value = []
    error.value = ''
    selected.value = -1
    const text = query.value.trim()
    if (!isOpen.value || text.length < 2) return
    const current = generation
    loading.value = true
    timer = setTimeout(async () => {
      controller = new AbortController()
      try {
        const rows = await searchRecords(text, controller.signal)
        if (current !== generation) return
        results.value = rows.filter(result => {
          const target = resolveSearchResult(result, operationalRole(auth.user))
          return target && router.hasRoute(target.name)
        })
        selected.value = results.value.length ? 0 : -1
      } catch (err) {
        if (current === generation && err?.code !== 'ERR_CANCELED' && err?.name !== 'AbortError') error.value = 'Search is unavailable. Please try again.'
      } finally {
        if (current === generation) loading.value = false
      }
    }, 300)
  }, { flush: 'sync' })
  watch(() => route.fullPath, () => close())
  watch(() => [operationalScope(auth.user), auth.sessionGeneration], () => {
    close()
    query.value = ''
  })
  onBeforeUnmount(cancel)
  return { root, input, isOpen, query, groups, loading, error, selected, activeId, message, open, close, outside, keydown, navigate }
}
