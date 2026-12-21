
import api from '../../../api/axios'
import { fetchAllPages } from '../../../api/pagination'

export default {
  
  async list(params = {}) {
    const res = await api.get('/students/', { params })
    return res.data
  },

  /*async listAll(params = {}) {
    const allResults = []
    let page = 1

    while (true) {
      const response = await api.get('/students/', {
        params: { ...params, page }
      })
      const data = response.data

      if (Array.isArray(data)) {
        return data
      }

      const results = Array.isArray(data?.results) ? data.results : []
      if (!results.length) {
        break
      }

      allResults.push(...results)

      if (!data?.next) {
        break
      }

      page += 1
    }

    return allResults
  },
*/
async listAll(params = {}) {
  return fetchAllPages(api, '/students/', params, 200)
},
  
  async listpaginate(page = 1, search = '', filters = {}) {
    const params = { ...filters, page }

    if (search.trim()) {
        params.search = search.trim()
    }

    const res = await api.get('/students/', { params })

    return res.data
},

  /*async listpaginate(page = 1) {
    return api.get(`/students/?page=${page}`).then(res => res.data)
  },*/

 
  async get(id) {
    const res = await api.get(`/students/${id}/`)
    return res.data
  },

  async create(payload) {
    const res = await api.post('/students-with-parents/', payload)
    return res.data
  },

  async update(id, payload) {
    const res = await api.patch(`/students/${id}/`, payload)
    
    return res.data
  },

  
  async remove(id) {
    const res = await api.delete(`/students/${id}/`)
    return res.status === 204 || res.status === 200
  },
    async listInactive(page = 1, search = '', outcome = '') {
    const params = { page }
    if (search.trim()) params.search = search.trim()
    if (outcome) params.outcome = outcome
    const res = await api.get('/students/inactive/', { params })
    return res.data
  },

  async reinstate(studentId, classInstanceId, expectedLastEnrollmentId, note = '') {
    const res = await api.post('/enrollments/place/', { student: studentId, class_instance: classInstanceId,
      ...(expectedLastEnrollmentId !== undefined ? { expected_last_enrollment_id: expectedLastEnrollmentId } : {}), note })
    return res.data
  },
}


export const fetchNextAdmissionNumber = () => {
  return api.get("/students/next-admission-number/")
}
