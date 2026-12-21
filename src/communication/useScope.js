import { onBeforeUnmount } from 'vue'
import { useAuthStore } from '@/stores/authStore'
import { communicationIdentity } from './navigation.js'
import { operationalRole } from '@/schoolContext/transport.js'

export function useCommunicationScope(role = null) {
  const auth = useAuthStore()
  const identity = communicationIdentity(auth.user)
  let active = true
  onBeforeUnmount(() => { active = false })
  return () => active && !!identity && communicationIdentity(auth.user) === identity && (!role || operationalRole(auth.user) === role)
}
