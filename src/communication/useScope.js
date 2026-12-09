import { onBeforeUnmount } from 'vue'
import { useAuthStore } from '@/stores/authStore'
import { communicationIdentity } from './navigation.js'

export function useCommunicationScope(role = null) {
  const auth = useAuthStore()
  const identity = communicationIdentity(auth.user)
  let active = true
  onBeforeUnmount(() => { active = false })
  return () => active && !!identity && communicationIdentity(auth.user) === identity && (!role || auth.user?.role === role)
}
