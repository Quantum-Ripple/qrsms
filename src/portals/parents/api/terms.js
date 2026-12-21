import api from '../../../api/axios'
import { fetchAllPages } from '@/api/pagination'



export const fetchTerms = async () => {
    return fetchAllPages(api, '/terms/')
}
export const fetchOfficialPeriod = async () => (await api.get('academic-context/')).data
