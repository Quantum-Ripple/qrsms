import api from './axios'

// Relative paths retain the shared client's /api/v1/ base and token refresh flow.
export const submitPaymentProof = async (payload) => {
  const form = new FormData()
  for (const field of ['student', 'amount', 'payment_method', 'payment_date', 'transaction_reference', 'attachment', 'notes']) {
    if (payload[field] != null) form.append(field, payload[field])
  }
  // The browser supplies the multipart boundary.
  return (await api.post('payment-proofs/', form)).data
}

export const listPaymentProofs = async (params = {}) =>
  (await api.get('payment-proofs/', { params })).data

export const getPaymentProof = async (id) =>
  (await api.get(`payment-proofs/${encodeURIComponent(id)}/`)).data

export const getPaymentProofAttachment = async (id) => {
  try {
    return (await api.get(`payment-proofs/${encodeURIComponent(id)}/attachment/`, { responseType: 'blob' })).data
  } catch (error) {
    // Axios also returns JSON error bodies as Blobs for this request.
    if (error.response?.data instanceof Blob && error.response.data.type.includes('json')) {
      try { error.response.data = JSON.parse(await error.response.data.text()) } catch { /* Use the normal fallback. */ }
    }
    throw error
  }
}

export const verifyPaymentProof = async (id, corrections = {}) =>
  (await api.post(`payment-proofs/${encodeURIComponent(id)}/verify/`, corrections)).data

export const linkPaymentProof = (id, paymentId, corrections = {}) =>
  verifyPaymentProof(id, { ...corrections, payment: paymentId })

export const rejectPaymentProof = async (id, rejectionReason) =>
  (await api.post(`payment-proofs/${encodeURIComponent(id)}/reject/`, { rejection_reason: rejectionReason })).data

export const getPaymentProofSummary = async (params = {}) =>
  (await api.get('payment-proofs/summary/', { params })).data
