import { operationalRole } from '../schoolContext/transport.js'
import { PAYMENTS } from '../constants/payment'

export const PROOF_STATUSES = Object.freeze([
  { value: 'PENDING', label: 'Pending' },
  { value: 'VERIFIED', label: 'Verified' },
  { value: 'REJECTED', label: 'Rejected' },
])
export const PAYMENT_FIELDS = Object.freeze([
  { key: 'amount', label: 'Amount (KES)' },
  { key: 'payment_method', label: 'Payment method' },
  { key: 'payment_date', label: 'Payment date' },
  { key: 'transaction_reference', label: 'Transaction reference' },
])
export const MAX_PROOF_SIZE = 5 * 1024 * 1024
export const schoolToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
export const paymentMethodLabel = (value) => PAYMENTS.find((item) => item.value === value)?.label || value || '—'
export const proofMoney = (value) => Number(value).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const proofDateTime = (value) => value ? new Date(value).toLocaleString('en-KE', { timeZone: 'Africa/Nairobi', dateStyle: 'medium', timeStyle: 'short' }) : '—'
export const canReviewPaymentProofs = (user) => user?.is_active !== false && ['finance', 'admin', 'principal', 'bursar'].includes(String(operationalRole(user) || '').toLowerCase())

export function validateProofFile(file) {
  if (!file) return 'Choose a receipt image or PDF.'
  if (!/\.(jpe?g|png|pdf)$/i.test(file.name)) return 'Use a JPG, JPEG, PNG or PDF file.'
  if (!file.size) return 'The attachment is empty. Choose another file.'
  if (file.size > MAX_PROOF_SIZE) return 'The attachment must be 5 MiB or smaller.'
  if (file.type && !['image/jpeg', 'image/png', 'application/pdf'].includes(file.type)) return 'Use a JPG, JPEG, PNG or PDF file.'
  return ''
}

export function validatePaymentDetails(details) {
  const amount = String(details.amount ?? '').trim()
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(amount) || Number(amount) < 0.01) return 'Enter a positive amount with at most two decimal places (maximum 9,999,999,999.99).'
  if (!PAYMENTS.some((item) => item.value === details.payment_method)) return 'Choose a payment method.'
  const date = String(details.payment_date || '')
  const parsed = new Date(`${date}T12:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return 'Choose a valid payment date.'
  if (date > schoolToday()) return 'Payment date cannot be in the future.'
  const reference = String(details.transaction_reference || '').trim()
  if (!reference) return 'Enter the transaction reference.'
  if (reference.length > 100) return 'Transaction reference must be 100 characters or fewer.'
  return ''
}

export function paymentDetails(source) {
  return Object.fromEntries(PAYMENT_FIELDS.map(({ key }) => [key, String(source?.[key] ?? '').trim()]))
}

export function paymentCorrections(original, confirmed) {
  const details = paymentDetails(confirmed)
  return Object.fromEntries(PAYMENT_FIELDS.filter(({ key }) => key === 'amount'
    ? Number(original[key]) !== Number(details[key])
    : String(original[key] ?? '') !== details[key]).map(({ key }) => [key, details[key]]))
}

// The history endpoint includes payments allocated from other students. Those
// cannot be linked: only posted payments actually recorded for this student can.
export function linkableStudentPayments(data, studentId) {
  return (data?.payments || []).filter((payment) => payment.status === 'posted' && String(payment.recorded_for) === String(studentId))
    .map((payment) => ({ id: payment.id, amount: String(payment.amount), payment_method: payment.method,
      payment_date: payment.date, transaction_reference: payment.reference || '' }))
}
