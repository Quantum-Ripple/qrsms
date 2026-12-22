export const EXPENDITURE_METHODS = [
  { value: 'cash', label: 'Cash' }, { value: 'mpesa', label: 'M-Pesa' },
  { value: 'bank', label: 'Bank Transfer' }, { value: 'cheque', label: 'Cheque' }, { value: 'other', label: 'Other' },
]
export const EXPENDITURE_SOURCES = { manual: 'Manual', payroll: 'Payroll', historical_payroll: 'Reviewed historical payroll' }
export const schoolToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
export function expenseMoney(value) {
  const raw = String(value ?? '0.00')
  const [whole, fraction = ''] = raw.replace(/^-/, '').split('.')
  return `KES ${raw.startsWith('-') ? '-' : ''}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${fraction.padEnd(2, '0').slice(0, 2)}`
}
export const expenseDate = value => value ? new Date(`${value}T12:00:00`).toLocaleDateString('en-KE', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Unknown'
export const expenseTime = value => value ? new Date(value).toLocaleString('en-KE', { timeZone: 'Africa/Nairobi' }) : 'Unknown (historical record)'
export const methodLabel = value => EXPENDITURE_METHODS.find(method => method.value === value)?.label || 'Not recorded'
export function validateExpenseFile(file) {
  if (!file) return ''
  if (!/\.(pdf|jpe?g|png|webp)$/i.test(file.name)) return 'Choose a PDF, JPG, PNG or WebP receipt or invoice.'
  if (!file.size || file.size > 5 * 1024 * 1024) return 'Choose a nonempty file no larger than 5 MB.'
  return ''
}
export function validateExpense(values, editing = false) {
  const errors = {}
  if (!values.date || values.date > schoolToday()) errors.date = 'Choose an expense date that is not in the future.'
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(String(values.amount)) || Number(values.amount) <= 0) errors.amount = 'Enter a positive KES amount with at most two decimal places.'
  if (!values.category) errors.category = 'Choose a category.'
  if (!values.description?.trim()) errors.description = 'Enter a description.'
  if (editing && String(values.correction_reason || '').trim().length < 8) errors.correction_reason = 'Explain the correction in at least 8 characters.'
  const fileError = validateExpenseFile(values.attachment)
  if (fileError) errors.attachment = fileError
  return errors
}
export function saveExpenseBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url; link.download = filename; link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const HISTORY_LABELS = { date: 'Expense date', amount: 'Amount', category_name: 'Category', description: 'Description',
  supplier_payee: 'Supplier/payee', payment_method: 'Recorded payment method', transaction_reference: 'External reference', notes: 'Notes',
  is_void: 'Voided', void_reason: 'Void reason', current_document_id: 'Supporting document' }
export function expenseChanges(event) {
  return Object.entries(HISTORY_LABELS).filter(([key]) => String(event.before?.[key] ?? '') !== String(event.after?.[key] ?? ''))
    .map(([key, label]) => ({ key, label, before: event.before?.[key], after: event.after?.[key] }))
}
