import api from '../../../api/axios'
import { fetchAllPages } from '@/api/pagination'

export const listTerms = async () => {
    return fetchAllPages(api, '/terms/')
}

export const fetchTerms = async () => {
    return fetchAllPages(api, '/terms/')
}

export const fetchAcademicYears = async () => {
  const res = await api.get('/academic-years/')
  return res.data
}