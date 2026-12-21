const issues = {
  MISSING_ACTIVE_ENROLLMENT: 'No active placement — review needed',
  INACTIVE_WITH_ACTIVE_ENROLLMENT: 'Inactive student has an active placement — review needed',
  INVALID_PLACEMENT: 'Class relationships need review',
  CONFLICTING_ACTIVE_ENROLLMENTS: 'Conflicting placements need review',
  COMPATIBILITY_FIELDS_MISMATCH: 'Class details need review',
}

export function placementIssue(student) {
  if (student?.outcome === 'REVIEW_REQUIRED') return 'Departure or participation needs review'
  if (student?.placement_context === 'historical_multiple_placements') return 'Multiple placements in the selected year'
  if (student?.placement_context === 'historical') return ''
  return issues[student?.placement_status] || ''
}

export function reportedPlacement(student, field) {
  if (student?.placement_context === 'historical_multiple_placements') {
    return [...new Set((student.historical_placements || []).map(row => row[field]).filter(Boolean))].join(' / ')
  }
  return student?.[field] || (field === 'class_level' ? placementIssue(student) : '') || '—'
}
