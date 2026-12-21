import { createRouter, createWebHistory } from 'vue-router'
import Auth from '../api/Auth'
import { useSchoolContextStore } from '@/stores/schoolContextStore'
import { communicationAccess } from '@/communication/navigation.js'
import { managementIdentity } from '@/schoolContext/transport.js'

import LoginPage from '../views/LoginPage.vue'
import PrivacyPage from '../views/privacy.vue'
import TermsPage from '../views/terms.vue'

import StudentRoutes from '../portals/students/routes'
import TeacherRoutes from '../portals/teachers/routes'
import PrincipalRoutes from '../portals/principals/routes'
import FinanceRoutes from '../portals/finance/routes'
import ParentRoutes from '../portals/parents/routes'

import StaffPassword from '../views/StaffPassword.vue'


const ROLE_TO_PORTAL_PATH = {
  student: '/student',
  teacher: '/teachers',
  principal: '/principal',
  director: '/director',
  admin: '/principal',
  finance: '/finance',
  parent: '/parent',
}

const PORTAL_PREFIX_TO_ROLE = {
  student: 'student',
  teachers: 'teacher',
  principal: 'principal',
  director: 'director',
  'principal-reports': 'principal-reports',
  finance: 'finance',
  parent: 'parent',
}

function normalizeRole(role) {
  return (role || '').toString().toLowerCase()
}



function getPortalPrefix(path) {
  const firstSegment = (path || '').split('/').filter(Boolean)[0]
  return firstSegment || ''
}

function getPortalPathForUser(user) {
  const role = normalizeRole(user?.role)
  return ROLE_TO_PORTAL_PATH[role] || null
}

const routes = [
  {
    path: '/',
    redirect: '/login',
    meta: { public: true }
  },
  {
    path: '/login',
    name: 'Login',
    component: LoginPage,
    meta: { public: true }
  },

{
  path: '/password-reset',
  name: 'PasswordReset',
  component: StaffPassword,
  meta: { public: true },
},
{
  path: '/staff/password',
  name: 'StaffPassword',
  redirect: to => ({ name: 'PasswordReset', query: to.query, hash: to.hash }),
  meta: { public: true },
},

  {
    path: '/privacy',
    name: 'PrivacyPolicy',
    component: PrivacyPage,
    meta: { public: true }
  },
  {
    path: '/terms',
    name: 'TermsOfUse',
    component: TermsPage,
    meta: { public: true }
  },
  {
    path: '/student',
    name: 'StudentPortal',
    component: () => import('../portals/students/layouts/DashboardLayout.vue'),
    children: StudentRoutes,
    meta: { requiresAuth: true, portalRole: 'student' }
  },
  {
    path: '/teachers',
    name: 'TeacherPortal',
    component: () => import('../portals/teachers/layouts/DashboardLayout.vue'),
    children: TeacherRoutes,
    meta: { requiresAuth: true, portalRole: 'teacher' }
  },
  {
    path: '/director/:section(overview|schools|finance|academics|reports)?',
    name: 'DirectorPortal',
    component: () => import('../portals/directors/InstitutionalWorkspace.vue'),
    props: route => ({ capability: 'director', section: route.params.section || 'overview' }),
    meta: { requiresAuth: true, portalRole: 'director', institutionDefault: 'overview' }
  },
  {
    path: '/principal-reports/:section(overview|schools|finance|academics|reports)?',
    name: 'PrincipalInstitutionalReports',
    component: () => import('../portals/directors/InstitutionalWorkspace.vue'),
    props: route => ({ capability: 'principal', section: route.params.section || 'reports' }),
    meta: { requiresAuth: true, portalRole: 'principal-reports', institutionDefault: 'reports' }
  },
  {
    path: '/access-unavailable', name: 'AccessUnavailable',
    component: () => import('../views/AccessUnavailable.vue'), meta: { requiresAuth: true }
  },
  {
    path: '/principal',
    name: 'PrincipalPortal',
    component: () => import('../portals/principals/layouts/DashboardLayout.vue'),
    children: PrincipalRoutes,
    meta: { requiresAuth: true, portalRole: 'principal' }
  },
    {
    path: '/finance',
    name: 'FinancePortal',
    component: () => import('../portals/finance/layouts/DashboardLayout.vue'),
    children: FinanceRoutes,
    meta: { requiresAuth: true, portalRole: 'finance' }
  },
  {
    path: '/parent',
    name: 'ParentPortal',
    component: () => import('../portals/parents/layouts/DashboardLayout.vue'),
    children: ParentRoutes,
    meta: { requiresAuth: true, portalRole: 'parent' }
  }
]



const router = createRouter({
  history: createWebHistory(),
  routes
})


router.beforeEach(async (to, from, next) => {
  const isAuthenticated = Auth.isAuthenticated()
  const user = Auth.getUser()
  const userPortalPath = getPortalPathForUser(user)
  const requestedPortalPrefix = getPortalPrefix(to.path)
  const requestedPortalRole = PORTAL_PREFIX_TO_ROLE[requestedPortalPrefix]

  if (to.meta.public) {
    if (isAuthenticated && (to.path === '/' || to.path === '/login') && userPortalPath) {
      return next(userPortalPath)
    }
    return next()
  }

  if (!isAuthenticated) {
    return next('/login')
  }

  if (!userPortalPath) {
    Auth.logout()
    return next('/login')
  }

  if (requestedPortalRole) {
    if (managementIdentity(user)) {
      const context = useSchoolContextStore()
      await context.init({ select: context.workspace === 'principal' }).catch(() => {})
      if (['principal', 'director', 'principal-reports'].includes(requestedPortalRole)) {
        if (requestedPortalRole === 'director' && !context.canOversee) return next(user.role === 'principal' || context.assignments.length ? '/principal' : '/access-unavailable')
        if (requestedPortalRole === 'principal-reports' && !context.canReport) return next(userPortalPath)
        if (!await context.enterWorkspace(requestedPortalRole)) return next(false)
        const result = communicationAccess(to, user)
        return next(result === true ? undefined : result)
      }
    }
    const normalizedUserRole = normalizeRole(user?.role)
    const expectedPortalPath = ROLE_TO_PORTAL_PATH[normalizedUserRole]

    if (!expectedPortalPath) {
      Auth.logout()
      return next('/login')
    }

    if (!to.path.startsWith(expectedPortalPath)) {
      return next(expectedPortalPath)
    }
  }
  const communicationResult = communicationAccess(to, user)
  if (communicationResult !== true) return next(communicationResult)
  next()
})

export default router
