import api from './axios'

export async function searchRecords(query, signal) {
  const { data } = await api.get('search/', { params: { q: query }, signal })
  return data.results || []
}
