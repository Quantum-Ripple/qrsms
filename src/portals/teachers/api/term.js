import api from '../../../api/axios'
import { fetchAllPages } from '@/api/pagination'

export async function listTerms() {
  return fetchAllPages(api, '/terms/');
}