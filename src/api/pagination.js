// Load explicit bounded pages sequentially. Never treat a partial page as a full
// roster, and never fan out a school's worth of simultaneous requests.
function listError(code, message, httpStatus) {
  return Object.assign(new Error(message), { code, httpStatus })
}

export async function fetchAllPages(client, path, params = {}, pageSize = 100, identityKey = 'id') {
  const rows = []
  const ids = new Set()
  let count
  for (let page = 1; ; page += 1) {
    const { data, status } = await client.get(path, { params: { ...params, page, page_size: pageSize } })
    if (Array.isArray(data)) {
      if (page !== 1) throw listError('pagination_response_changed', 'The list response changed. Refresh and try again.', status)
      return data
    }
    if (!Array.isArray(data?.results)) throw listError('pagination_invalid_response', 'The complete list could not be loaded. Refresh and try again.', status)
    if (count === undefined) count = data.count
    if (count !== undefined && data.count !== count) throw listError('pagination_count_changed', 'The list changed while loading. Refresh before selecting students.', status)
    for (const row of data.results) {
      // Transition rows use Student identity: their current enrollment `id`
      // legitimately becomes null on departure or when placement is missing.
      const identity = row[identityKey]
      if (identityKey !== 'id' && identity == null) throw listError('pagination_missing_identity', 'The complete list could not be loaded. Refresh and try again.', status)
      if (identity !== undefined) {
        if (ids.has(identity)) throw listError('pagination_duplicate_identity', 'The list changed while loading. Refresh before selecting students.', status)
        ids.add(identity)
      }
      rows.push(row)
    }
    if (!data.next) {
      if (count !== undefined && rows.length !== count) throw listError('pagination_incomplete', 'The complete list could not be loaded. Refresh and try again.', status)
      return rows
    }
    if (!data.results.length) throw listError('pagination_empty_page', 'An empty page interrupted loading. Refresh and try again.', status)
  }
}
