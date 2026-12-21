import api from '@/api/axios'
export const saveYear = (id, data) => id ? api.patch(`/academic-years/${id}/`, data) : api.post('/academic-years/', data)
export const saveTerm = (id, data) => id ? api.patch(`/terms/${id}/`, data) : api.post('/terms/', data)
export const getUsage = (kind, id) => api.get(`/${kind}/${id}/usage/`)
export const reviewDates = (kind, id, data) => api.post(`/${kind}/${id}/date-review/`, data)
export const removeConfiguration = (kind, id) => api.delete(`/${kind}/${id}/`)
export const changeOfficialPeriod = data => api.post('/academic-period/', data)
export function usageLabel(key) { return key.split('.')[1]?.replace(/([a-z])([A-Z])/g, '$1 $2') || key }
export function configurationError(error) {
  const data = error?.response?.data
  if (typeof data === 'string') return data
  if (data?.detail) return String(data.detail)
  if (data && typeof data === 'object') return Object.entries(data).map(([key, value]) => `${key.replaceAll('_', ' ')}: ${Array.isArray(value) ? value.join(' ') : value}`).join(' ')
  return error?.message || 'The change could not be saved. Retry after refreshing.'
}
