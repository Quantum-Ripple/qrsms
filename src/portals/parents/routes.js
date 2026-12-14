import { communicationRoutes } from '@/communication/routes.js'
import Dashboard from './views/Dashboard.vue'
import MyProfile from './views/MyProfile.vue'

import AttendancePage from './views/Attendance.vue'
import GradesPage from './views/Grades.vue'
import Settings from './views/Settings.vue'
import FeeStatements from './components/Finance/FeeStatements.vue'
import FeeStructure from './components/Finance/FeeStructure.vue'
import FeeSummary from './components/Finance/FeeSummary.vue'
import OnlinePayment from './components/Finance/OnlinePayment.vue'
const ProofOfPayment = () => import('./views/ProofOfPayment.vue')

import NotesPage from './views/Notes.vue'
import AssignmentsPage from './views/Assignment.vue'
import AssignmentAttempt from './components/lms/AssignmentAttempt.vue'
import AssignmentResults from './components/lms/AssignmentResults.vue'



import Assessment from './views/Assessment.vue'
import HowToPay from './views/Howtopay.vue'
import HowToPayDetail from './views/Howtopaydetail.vue'

import Invoices from './components/Finance/Invoices.vue'
import Receipts from './components/Finance/Receipts.vue'

export default [
  ...communicationRoutes('parent'),
 
  { path: '', name: 'ParentDashboard', component: Dashboard },



  // Keep existing student-page links working after the profile rename.
  { path: 'profile', name: 'ParentProfile', component: MyProfile },
  { path: 'students', name: 'ParentStudent', redirect: to => ({ name: 'ParentProfile', query: to.query, hash: to.hash }) },

  // Assignments
  { path: 'assignments', name: 'ParentAssignments', component: AssignmentsPage },
  { path: 'notes', name: 'ParentNotes', component: NotesPage },

  // Attendance
  { path: 'attendance', name: 'ParentAttendance', component: AttendancePage },

  // Grades
  { path: 'grades', name: 'ParentGrade', component: GradesPage },
  { path: 'assessments', name: 'ParentAssessment', component: Assessment },

  // Finance nested routes
  {
    path: 'finance',
    name: 'ParentFinance',
    redirect: { name: 'ParentFeeSummary' }, // default subpage
    children: [
      { path: 'overview', name: 'ParentFeeSummary', component: FeeSummary },
      { path: 'fee-structure', name: 'ParentFeeStructure', component: FeeStructure },
      { path: 'fee-statement', name: 'ParentFeeStatements', component: FeeStatements },
      { path: 'online-payment', name: 'ParentOnlinePayment', component: OnlinePayment },
      { path: 'proof-of-payment', name: 'ParentProofOfPayment', component: ProofOfPayment },
      { path: 'proof-of-payment/:id', name: 'ParentPaymentProofDetail', component: ProofOfPayment, meta: { activeNav: 'ParentProofOfPayment' } },
    ],
  },


  { path: "assignments", name: "ParentAssignments", component: AssignmentsPage },
  { path: "assignments/:id/attempt", name: "ParentAssignmentAttempt", component: AssignmentAttempt },
  { path: "assignments/:id/result", name: "ParentAssignmentResult", component: AssignmentResults },
  // Settings
  { path: 'settings', name: 'ParentSettings', component: Settings },

  { path: 'how-to-pay', name: 'ParentHowToPay', component: HowToPay },
  { path: 'how-to-pay/:id', name: 'ParentHowToPayDetail', component: HowToPayDetail },

  { path: 'invoices', name: 'ParentInvoices', component: Invoices },
  { path: 'receipts', name: 'ParentReceipts', component: Receipts },
]

