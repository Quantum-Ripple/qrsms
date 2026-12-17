// Synthetic school data only. All API traffic is intercepted in the browser.
export const longName = 'Alexandria Wanjiru Nthoki Mutua-Mwangi'
const term = { id: 1, name: 'Term 3', academic_year: 1, academic_year_name: '2026 Academic Year' }
const year = { id: 1, name: '2026 Academic Year', year: 2026, terms: [term], is_current: true }
export const student = { id: 1, student_id: 1, student: 1, full_name: longName, student_name: longName,
  first_name: 'Alexandria', last_name: 'Mutua-Mwangi', admission_number: 'QRSMS-2026-000123',
  class_level: 'Grade 8', class_level_name: 'Grade 8', stream: 'East', stream_name: 'East', gender: 'Female',
  parents: [], enrollments: [], is_active: true }
export const payment = { id: 1, ...student, student_id: 1, amount: '12345678.50', date: '2026-12-01',
  payment_method: 'Bank', status: 'POSTED', reference: 'BANK-2026-1234567890', allocations: [] }
const invoice = { id: 1, student: 1, student_name: longName, admission_number: student.admission_number,
  class_level: 'Grade 8', class_level_name: 'Grade 8', term: 1, term_name: 'Term 3', amount_due: '12345678.50', amount_paid: '1234567.50', balance: '11111111.00', status: 'PARTIAL', items: [], payments: [payment] }
const employee = { id: 1, full_name: longName, first_name: 'Alexandria', last_name: 'Mutua-Mwangi', phone: '+254712345678', email: 'alexandria.mwangi@example.test', gender: 'Female', teaching_assignments: [] }
const proof = { id: 1, student: 1, student_name: longName, admission_number: student.admission_number, amount: '12345678.50', payment_method: 'BANK', payment_date: '2026-12-01', transaction_reference: 'BANK-2026-1234567890', status: 'PENDING', notes: '', attachment_name: '', submitted_by_name: longName }
export function fixture(url, role, state = 'populated') {
  const parsed = new URL(url)
  const p = parsed.pathname.replace(/^\/api\/v1\//, '').replace(/\/$/, '')
  const list = rows => state === 'empty' ? [] : rows
  const paged = rows => ({ count: list(rows).length, results: list(rows), next: null, previous: null })
  if (p === 'token/refresh') return { access: 'responsive-fixture-token' }
  if (p === 'users/me') return { id: 1, role, school: 1, first_name: 'Alexandria', last_name: 'Mutua-Mwangi', school_name: 'QRSMS Demonstration School', teaching_assignments: [] }
  if (p === 'academic-context') return { years: [year], current_year_id: 1, current_term_id: 1 }
  if (p === 'terms') return [term]
  if (p === 'academic-years') return [year]
  if (p === 'class-levels') return [{ id: 1, name: 'Grade 8' }]
  if (p === 'streams') return [{ id: 1, name: 'East' }]
  if (p === 'class-instances') return [{ id: 1, display_name: 'Grade 8 East', class_level: 1, stream: 1, academic_year: 1 }]
  if (/schools\/\d+\/statistics/.test(p)) return { total_students: 1234, total_teachers: 78, total_parents: 2100, total_staff: 42,
    male_students: 600, female_students: 634, students_per_class_level: [{ class_level_name: 'Grade 8 East', student_count: 123 }] }
  if (p === 'overview') return Object.fromEntries(['fees_collected','outstanding_balances','expected_fees',
    'school_fees_collected','school_fees_expected','school_fees_outstanding','transport_collected','transport_expected','transport_outstanding'].map(key => [key, 123456789.50]))
  if (p === 'fees-by-month') return list([{ month: 12, month_name: 'December', collected_amount: 12345678.50 }])
  if (p === 'fees-by-class') return list([{ class_level: 'Grade 8 East', collected_amount: 12345678.50 }])
  if (p === 'students' || p === 'students/inactive') return paged([student])
  if (p === 'students/next-admission-number') return { admission_number: 'QRSMS-2026-000124' }
  if (/^(students|student)\/1$/.test(p)) return student
  if (p === 'payments') return parsed.searchParams.has('page') ? paged([payment]) : list([payment])
  if (p === 'payments/1') return payment
  if (p === 'payments/methods') return [{ value: 'Cash', label: 'Cash' }, { value: 'Bank', label: 'Bank' }, { value: 'Mpesa', label: 'M-Pesa' }]
  if (p === 'invoices') return paged([invoice])
  if (p === 'invoices/1') return invoice
  if (p === 'teachers' || p === 'non-teaching-staff') return paged([employee])
  if (p === 'teachers/1' || p === 'non-teaching-staff/1' || p === 'parents/1') return employee
  if (p === 'fee-structures/1') return { id: 1, class_level: 1, class_level_name: 'Grade 8', term: 1, term_name: 'Term 3', year: 2026, tuition_fee: '12345678.50', total: '12345678.50' }
  if (p === 'parents') return paged([{ id: 1, full_name: longName, first_name: 'Alexandria', last_name: 'Mutua-Mwangi', phone: '+254712345678', email: 'alexandria.mwangi@example.test', children: [student] }])
  if (p === 'attendance-principal/compliance') return { date_range: { start: '2026-12-01', end: '2026-12-16' }, attendance_rate: { percentage: 97, present: 970, total: 1000 }, submission: { submitted: 1, total: 1 }, classes: list([{ class_instance_id: 1, display_name: 'Grade 8 East', class_teacher: longName, status: 'SUBMITTED' }]) }
  if (p === 'exams/dashboard') return { total_exams: 0, active_exams: 0, completed_exams: 0, exams: [] }
  if (p === 'campaigns/1/stats') return { campaign: { id: 1, body: 'School term information for families', created_at: '2026-12-01', sender_name: 'QRSMS', status: 'completed', credits_reserved: 100, credits_released: 0, credits_used: 100 }, total: 100, queued: 0, delivered: 100, sent: 0, processing: 0, failed: 0, skipped: 0, unknown: 0, delivery_rate: 100 }
  if (p === 'attendance-principal/roll-call') return { class_instance: 'Grade 8 East', students: list([{student_id:1,name:longName,admission_number:student.admission_number}]), records: [], date: '2026-12-16', summary: { total: 0, present: 0, absent: 0 } }
  if (p === 'results/filters') return { exams: [], grades: [], streams: [] }
  if (p === 'payment-proofs') return paged([proof])
  if (p === 'payment-proofs/1') return proof
  if (p === 'payroll/runs/1') return { id: 1, year: 2026, month: 12, status: 'DRAFT', gross_total: '12345678.50', net_total: '12345678.50', lines: [] }
  if (p === 'wallet') return { balance: 1000, price_per_sms: 1 }
  if (/summary|counts|unread-count/.test(p)) return { count: 0, unread_count: 0, total: 0, pending: 0, verified: 0, rejected: 0 }
  if (/configurations/.test(p)) return []
  if (/settings|readiness/.test(p)) return {}
  return []
}
