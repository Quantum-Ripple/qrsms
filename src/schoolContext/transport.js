// One module instance per browser tab. No shared storage or server session selector.
let binding = null
let nextRequestId = 0
const active = new Map()

export function bindSchoolTransport(controller) { binding = controller }

export const managementIdentity = user => ['principal', 'director'].includes(user?.role)

export function operationalRole(user) {
  const context = binding?.capture?.()
  return user?.role === 'director' && context?.actorId === user.id && (context.workspace || 'principal') === 'principal' && context.schoolId
    ? 'principal' : user?.role
}

export function operationalSchoolId(user) {
  const context = binding?.capture?.()
  if (managementIdentity(user) && context?.actorId === user.id) return (context.workspace || 'principal') === 'principal' ? context.schoolId : null
  if (user?.role === 'director') return null
  return user?.school?.id ?? user?.school_id ?? user?.school ?? null
}

export function operationalSchoolName(user) {
  const context = binding?.capture?.()
  return managementIdentity(user) && context?.actorId === user.id
    ? context.schoolName : user?.school_name || ''
}

export function operationalScope(user) {
  const context = binding?.capture?.()
  return `${user?.id ?? ''}:${operationalSchoolId(user) ?? ''}:${user?.role || ''}:${context && context.actorId === user?.id ? context.generation : 0}`
}

function identityRequest(url) {
  return /(?:^|\/)(?:token\/(?:refresh\/)?|logout\/|users\/me\/|password-change\/|auth\/|fcm\/(?:register|deactivate)\/|school-access\/contexts\/)/.test(url || '')
}

export class SchoolContextChanged extends Error {
  constructor(context) {
    super('The school context changed. Review this operation in its original school before retrying.')
    this.code = 'ERR_SCHOOL_CONTEXT_CHANGED'
    this.schoolContext = context
  }
}

export function captureSchoolRequest(config = {}, method = 'get', url = config.url) {
  if (config._schoolCaptured || identityRequest(url)) return config
  const snapshot = binding?.capture?.()
  if (!snapshot) return config
  const context = Object.freeze({ ...snapshot, schoolId: config._schoolReport ? null : config._schoolTarget ?? snapshot.schoolId })
  if (!config._schoolValidation && (snapshot.switching || (!config._schoolReport && (!context.schoolId || (context.workspace || 'principal') !== 'principal')))) throw new SchoolContextChanged(context)
  if (config._schoolReport && !['director', 'principal-reports'].includes(context.workspace)) throw new SchoolContextChanged(context)
  const requestId = ++nextRequestId
  const controller = typeof AbortController === 'function' && !config.signal ? new AbortController() : null
  const prepared = { ...config, _schoolCaptured: true, _schoolContext: context, _schoolRequestId: requestId,
    headers: { ...config.headers, ...(!config._schoolReport ? { 'X-School-ID': String(context.schoolId), 'X-School-Workspace': config._schoolWorkspace || 'principal' } : {}) },
    ...(controller ? { signal: controller.signal } : {}) }
  active.set(requestId, { context, controller, write: !['get', 'head', 'options'].includes(method.toLowerCase()) })
  binding?.flightsChanged?.(pendingSchoolWrites())
  return prepared
}

export function validateSchoolRequest(config) {
  if (config?._schoolContext && !config._schoolValidation && binding && !binding.isCurrent(config._schoolContext)) {
    throw new SchoolContextChanged(config._schoolContext)
  }
}

export function finishSchoolRequest(config) {
  if (config?._schoolRequestId) active.delete(config._schoolRequestId)
  binding?.flightsChanged?.(pendingSchoolWrites())
}

export function pendingSchoolWrites() { return [...active.values()].filter(item => item.write).length }

export function abortSchoolReads() {
  for (const item of active.values()) if (!item.write) item.controller?.abort()
}

export function schoolAccessDenied(config, error) {
  if (config?._schoolContext && error.response?.status === 403 &&
      ['school_access_revoked', 'school_context_denied', 'school_assurance_required'].includes(error.response?.data?.code)) {
    binding?.denied?.(config._schoolContext)
  }
}
