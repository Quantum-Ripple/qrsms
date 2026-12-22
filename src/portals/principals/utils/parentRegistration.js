export function emptyParent() {
  return { first_name: '', last_name: '', email: '', phone: '', relationship: '', address: '' }
}

export function parentPayloads(parents) {
  const allowed = ['id', 'first_name', 'middle_name', 'last_name', 'email', 'phone', 'relationship', 'address']
  return parents.filter(parent => parent.id || allowed.slice(1).some(key => parent[key])).map(parent => {
    const payload = {}
    // Selecting a sibling's parent must not overwrite contacts from a stale DTO.
    const fields = parent.id ? ['id', ...(parent._editedFields || [])] : allowed
    for (const key of fields.filter(key => allowed.includes(key))) {
      if (parent[key] !== undefined) payload[key] = parent[key]
    }
    return payload
  })
}
