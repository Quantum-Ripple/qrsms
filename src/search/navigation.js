import { communicationNames } from '@/communication/navigation.js'

const detail = name => result => ({ name, params: { id: result.id } })
const preview = (name, key) => result => ({ name, query: { [key]: result.id, student: result.navigation?.student_id } })

// Only known, existing destinations are accepted. The API never supplies URLs.
const routes = {
  principal: {
    student: detail('PrincipalStudentDetail'), parent: detail('ParentDetail'),
    teacher: detail('TeachersDetail'), staff: detail('OtherStaffDetail'),
    invoice: result => ({ ...detail('PrincipalGenerateInvoice')(result), query: { record: 'invoice' } }),
    payment: preview('PrincipalDetailedTransactions', 'payment'),
    expenditure: preview('PrincipalExpenditureSummary', 'expenditure'),
    attendance: detail('PrincipalAttendanceSessionDetail'),
  },
  finance: {
    student: result => ({ name: 'FinanceInvoices', query: { student: result.id } }),
    invoice: detail('InvoiceDetail'), payment: detail('PaymentDetails'), expenditure: detail('ExpenseDetails'),
  },
  teacher: {
    student: detail('TeacherStudentDetail'),
    class_subject: result => ({ name: 'TeachersStudentsPage', query: { assignment: result.id } }),
    assignment: result => ({ name: 'ResultsPage', query: { assignment: result.id } }),
    note: result => ({ name: 'TeachersAssignmentsPage', query: { tab: 'notes', note: result.id } }),
    attendance: result => ({ name: 'EditAttendance', params: { sessionId: result.id } }),
  },
  parent: {
    student: result => ({ name: 'ParentStudent', query: { student: result.id } }),
    invoice: preview('ParentInvoices', 'invoice'), payment: preview('ParentReceipts', 'payment'),
    assignment: detail('ParentAssignmentAttempt'),
    note: result => ({ name: 'ParentNotes', query: { note: result.id } }),
  },
  student: { assignment: detail('StudentAssignmentStart'), note: detail('NoteReader') },
}

export const categoryLabels = {
  student: 'Students', parent: 'Parents', teacher: 'Teachers', staff: 'Staff',
  invoice: 'Invoices', payment: 'Payments / receipts', expenditure: 'Expenditures',
  class_subject: 'Classes / subjects', assignment: 'Assignments', note: 'Notes',
  attendance: 'Attendance', announcement: 'Announcements',
}

export function resolveSearchResult(result, role) {
  if (!result?.id || !categoryLabels[result.entity_type]) return null
  if (result.entity_type === 'announcement') {
    const name = role === 'student' ? 'StudentEventDetail' : role === 'admin' ? 'AdminAnnouncementDetail' : communicationNames[role]?.detail
    return name ? { name, params: { id: result.id } } : null
  }
  return routes[role === 'admin' ? 'principal' : role]?.[result.entity_type]?.(result) || null
}
