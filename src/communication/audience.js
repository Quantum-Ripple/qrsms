import api from '@/api/axios'

// Explicit page requests preserve pagination metadata on OptionalPagination APIs.
export async function allOptions(path, current) {
  const rows = []
  for (let page = 1; ; page += 1) {
    const { data } = await api.get(path, { params: { page } })
    if (!current()) return []
    rows.push(...(Array.isArray(data) ? data : data.results || []))
    if (Array.isArray(data) || !data.next) return rows
  }
}

export function emptyAudience(personalized = false) {
  return { selection: 'all', class_level_ids: [], stream_ids: [], student_ids: [], parent_ids: [],
    fee_condition: personalized ? 'outstanding' : 'none', fees_unpaid: false, balance_above: '', term: '' }
}

export function audienceFilters(value, personalized = false) {
  const selection = value.selection || 'all'
  return {
    selection,
    ...(selection === 'academic' ? { class_level_ids: value.class_level_ids, stream_ids: value.stream_ids } : {}),
    ...(selection === 'students' ? { student_ids: value.student_ids } : {}),
    ...(selection === 'parents' ? { parent_ids: value.parent_ids } : {}),
    ...(value.fees_unpaid ? { fees_unpaid: true } : { fee_condition: value.fee_condition || (personalized ? 'outstanding' : 'none') }),
    ...(value.fee_condition === 'above' ? { balance_above: String(value.balance_above) } : {}),
    ...((value.fees_unpaid || value.fee_condition !== 'none') && value.term ? { term: Number(value.term) } : {}),
  }
}

export function restoreAudience(filters = {}, personalized = false) {
  const value = { ...emptyAudience(personalized), ...filters }
  if (filters.class_level || filters.stream) {
    value.selection = 'academic'
    // Legacy grade+stream means their intersection, so show the selected stream.
    value.class_level_ids = filters.stream ? [] : [filters.class_level]
    value.stream_ids = filters.stream ? [filters.stream] : []
  }
  return value
}

export function campaignAudience(campaign) {
  return campaign.audience_summary || (campaign.is_personalized ? 'Personalized fee reminders' : campaign.target_audience?.replaceAll('_', ' ')) || 'SMS recipients'
}
