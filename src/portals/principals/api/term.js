
import api from '../../../api/axios'
import { fetchAllPages } from '@/api/pagination'


export const listTerms = async () => {
  return fetchAllPages(api, '/terms/')
}

export const fetchTerms = async () => {
    return fetchAllPages(api, '/terms/')
}


export const createTerm = async (payload) => {
  const response = await api.post('/terms/', payload)
  return response.data
}
export const deleteTerm = async (id) => {
  const response = await api.delete(`/terms/${id}/`)
  return response.data
}


export default {
  listTerms,
  createTerm,
  deleteTerm
}


