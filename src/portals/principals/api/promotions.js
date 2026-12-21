import api from '../../../api/axios'
import { fetchAllPages } from '../../../api/pagination'



export const getAcademicYears = async () => ({ data: await fetchAcademicYears() })

export const createAcademicYear = (data) =>
  api.post("/academic-years/", data);




export const fetchClassInstances = async (params = {}) => {
  // params: { academic_year, page }
  return fetchAllPages(api, '/class-instances/', params)
}


export const fetchEnrollments = async (params = {}) => {
  // params: { class_instance, class_instance_id, active_only=true, status, page }
  const normalizedParams = {
    ...params,
    ...(params.class_instance ? { class_instance_id: params.class_instance } : {}),
  }

  return fetchAllPages(api, '/enrollments/', normalizedParams)
}


export const promoteStudents = async (payload) => {
  /*
    payload:
    {
      source_class_instance: Number,
      target_class_instance?: Number,
      student_ids: Number[],
      action: "PROMOTE" | "REPEAT" | "TRANSFER" | "GRADUATE"
    }
  */
  const response = await api.post('/promote/', payload)
  return response.data
}

export const fetchTransitionOverview = async (params) => (await api.get('/transitions/', { params })).data
export const fetchTransitionStudents = async (params, pageSize = 100) =>
  fetchAllPages(api, '/transitions/', { ...params, detail: true }, pageSize, 'student')
export const fetchLifecycleOperations = async () => (await api.get('/lifecycle-operations/')).data.results
export const fetchLifecycleOperation = async (id) => (await api.get(`/lifecycle-operations/${encodeURIComponent(id)}/`)).data

export const createClassInstance = async (payload) => {
  /*
    payload:
    {
      academic_year: Number,
      class_level: Number,
      stream: Number
    }
  */
  const res = await api.post('/class-instances/', payload)
  return res.data
}

export const fetchAcademicYears = async () => {
  return fetchAllPages(api, '/academic-years/')
}
export const fetchClassLevels = async () => {
  return fetchAllPages(api, '/class-levels/')
}


export const generateNextYearStructure = async (payload) => {
  /*
    payload:
    {
      source_academic_year: Number,
      target_academic_year: Number
    }
  */
  const res = await api.post(
    '/class-instances/generate-next-year/',
    payload
  )
  return res.data
}
