import api from './axios'

const WRITABLE = ['date', 'amount', 'category', 'description', 'supplier_payee', 'payment_method', 'transaction_reference', 'notes', 'correction_reason']

export function expenditurePayload(source) {
  const values = Object.fromEntries(WRITABLE.filter(key => source[key] !== undefined).map(key => [key, source[key]]))
  if (!source.attachment) return values
  const body = new FormData()
  for (const [key, value] of Object.entries(values)) body.append(key, value ?? '')
  body.append('attachment', source.attachment)
  return body
}

export const listExpenditures = async (params, signal) => (await api.get('expenditures/', { params, signal })).data
export const getExpenditure = async id => (await api.get(`expenditures/${id}/`)).data
export const createExpenditure = async (values, operationId) => (await api.post('expenditures/', expenditurePayload(values), { headers: { 'Idempotency-Key': operationId } })).data
export const correctExpenditure = async (id, values) => (await api.patch(`expenditures/${id}/`, expenditurePayload(values))).data
export const voidExpenditure = async (id, reason) => (await api.post(`expenditures/${id}/void/`, { reason })).data
export const getExpenditureHistory = async id => (await api.get(`expenditures/${id}/history/`)).data
export const getExpenditureDocuments = async id => (await api.get(`expenditures/${id}/documents/`)).data
export const listExpenditureCategories = async () => (await api.get('expenditure-categories/')).data
export const createExpenditureCategory = async name => (await api.post('expenditure-categories/', { name })).data
export const changeExpenditureCategory = async (id, values) => (await api.patch(`expenditure-categories/${id}/`, Object.fromEntries(['name', 'is_archived'].filter(key => values[key] !== undefined).map(key => [key, values[key]])))).data

async function blobRequest(url, config) {
  try { return (await api.get(url, { ...config, responseType: 'blob' })).data }
  catch (error) {
    if (error.response?.data instanceof Blob) {
      try { error.response.data = JSON.parse(await error.response.data.text()) } catch { /* Keep the original failure. */ }
    }
    throw error
  }
}
export const getExpenditureDocument = (id, documentId) => blobRequest(`expenditures/${id}/documents/${documentId}/`, {})
export const exportExpenditures = (params, fileFormat) => blobRequest('expenditures/export/', { params: { ...params, file_format: fileFormat } })
export const getExpenditureAnalysis = async (params, signal) => (await api.get('expenditures/analysis/', { params, signal })).data
export const exportExpenditureAnalysis = (params, fileFormat) => blobRequest('expenditures/analysis-export/', { params: { ...params, file_format: fileFormat } })
