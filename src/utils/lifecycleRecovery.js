// Mirrors the existing compose retry convention. Cache IDs and reviewed intent,
// never student names/contact details, and never replay without a user action.
const key = (user, school) => `qrsms:lifecycle:${user}:${school}`
export function readLifecyclePending(user, school) {
  if (!user || !school) return null
  try {
    const value = JSON.parse(localStorage.getItem(key(user, school)))
    return typeof value?.operation_id === 'string' && Array.isArray(value.student_ids) &&
      value.student_ids.length && value.expected_enrollment_ids && Number.isInteger(value.source_class_instance) ? value : null
  } catch { return null }
}
export function saveLifecyclePending(user, school, pending) {
  if (!user || !school) throw new Error('A signed-in account and school are required for operation recovery.')
  localStorage.setItem(key(user, school), JSON.stringify(pending))
}
export function clearLifecyclePending(user, school) {
  try { localStorage.removeItem(key(user, school)) } catch { /* The server receipt remains authoritative. */ }
}
