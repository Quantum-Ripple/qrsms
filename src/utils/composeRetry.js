const PREFIX = 'qrsms:pending-compose:'

function storageKey(userId, schoolId) {
  return `${PREFIX}${userId}:${schoolId}`
}

export function readPendingCompose(userId, schoolId) {
  if (!userId || !schoolId || typeof localStorage === 'undefined') return null
  try {
    const stored = localStorage.getItem(storageKey(userId, schoolId))
    if (!stored) return null
    const value = JSON.parse(stored)
    return value?.request_id && value?.payload ? value : null
  } catch {
    return null
  }
}

export function savePendingCompose(userId, schoolId, value) {
  if (!userId || !schoolId || typeof localStorage === 'undefined') {
    throw new Error('A signed-in account and school are required to save a compose retry.')
  }
  localStorage.setItem(storageKey(userId, schoolId), JSON.stringify(value))
}

export function clearPendingCompose(userId, schoolId) {
  if (!userId || !schoolId || typeof localStorage === 'undefined') return
  localStorage.removeItem(storageKey(userId, schoolId))
}

export function clearAllPendingCompose() {
  if (typeof localStorage === 'undefined') return
  for (let index = localStorage.length - 1; index >= 0; index -= 1) {
    const key = localStorage.key(index)
    if (key?.startsWith(PREFIX)) localStorage.removeItem(key)
  }
}

export function clearUserPendingCompose(userId) {
  if (!userId || typeof localStorage === 'undefined') return
  const userPrefix = `${PREFIX}${userId}:`
  for (let index = localStorage.length - 1; index >= 0; index -= 1) {
    const key = localStorage.key(index)
    if (key?.startsWith(userPrefix)) localStorage.removeItem(key)
  }
}
