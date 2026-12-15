/** Pilot course — PLC Programming Fundamentals (do not rename in P1). */
export const PLC_PILOT_COURSE_ID = '009a706d-79ab-4f91-b9c2-a8a924d2bf3c'

/**
 * Management gate: publishing the PLC pilot profile activates the new admission workflow.
 * Remains false until separately authorised. Do not flip in P1.
 */
export const PLC_PILOT_PUBLISH_ALLOWED = false

export const ADMISSION_PROFILE_STATUSES = ['draft', 'published', 'archived'] as const
export type AdmissionProfileStatus = (typeof ADMISSION_PROFILE_STATUSES)[number]

export const ADMISSION_COURSE_LEVELS = [
  'beginner',
  'general_interest',
  'general_technical',
  'intermediate',
  'advanced',
  'specialized_safety',
] as const
export type AdmissionCourseLevel = (typeof ADMISSION_COURSE_LEVELS)[number]

export const DIAGNOSTIC_ASSESSMENT_MODES = ['none', 'optional', 'required'] as const
export type DiagnosticAssessmentMode = (typeof DIAGNOSTIC_ASSESSMENT_MODES)[number]

export const ACADEMIC_ADMISSION_OUTCOMES = [
  'direct_admission',
  'conditional_admission',
  'foundation_route',
  'not_suitable',
] as const
export type AcademicAdmissionOutcome = (typeof ACADEMIC_ADMISSION_OUTCOMES)[number]

export const ADMISSION_EVIDENCE_DOCUMENT_TYPES = [
  'academic_certificate',
  'technical_training_certificate',
  'employment_or_internship_record',
  'project_report',
  'portfolio',
  'project_photograph',
  'other_evidence',
] as const
export type AdmissionEvidenceDocumentType = (typeof ADMISSION_EVIDENCE_DOCUMENT_TYPES)[number]

export const COURSE_APPLICATION_STATUSES = [
  'draft',
  'submitted',
  'under_review',
  'additional_information_required',
  'withdrawn',
  'direct_admission',
  'conditional_admission',
  'foundation_route',
  'not_suitable',
] as const
export type CourseApplicationStatus = (typeof COURSE_APPLICATION_STATUSES)[number]

/** Statuses where the applicant may still edit responses / evidence. */
export const COURSE_APPLICATION_EDITABLE_STATUSES: CourseApplicationStatus[] = [
  'draft',
  'additional_information_required',
]

/** Academic terminal outcomes (review happens in P3; listed for forward compatibility). */
export const COURSE_APPLICATION_TERMINAL_STATUSES: CourseApplicationStatus[] = [
  'withdrawn',
  'direct_admission',
  'conditional_admission',
  'foundation_route',
  'not_suitable',
]

export const COURSE_APPLICATION_STATUS_LABELS: Record<CourseApplicationStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'Under review',
  additional_information_required: 'Additional information required',
  withdrawn: 'Withdrawn',
  direct_admission: 'Direct admission',
  conditional_admission: 'Conditional admission',
  foundation_route: 'Foundation route',
  not_suitable: 'Not suitable',
}

export const ADMISSION_PROFILE_STATUS_LABELS: Record<AdmissionProfileStatus, string> = {
  draft: 'Draft',
  published: 'Published',
  archived: 'Archived',
}

export const ADMISSION_COURSE_LEVEL_LABELS: Record<AdmissionCourseLevel, string> = {
  beginner: 'Beginner',
  general_interest: 'General interest / social learning',
  general_technical: 'General technical',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  specialized_safety: 'Specialized / safety-critical',
}

export const SCHEMA_HINT =
  'Admission profiles are not ready. Run scripts/108-course-admission-profiles.sql (then optionally scripts/109-plc-admission-profile-draft-seed.sql) in the development database.'

export const APPLICATIONS_SCHEMA_HINT =
  'Admission applications are not ready. Run scripts/111-course-admission-applications.sql in the development database (after 108–110).'

export function isMissingAdmissionSchemaError(message: string | undefined): boolean {
  if (!message) return false
  return (
    /course_admission_/i.test(message) ||
    /course_application_/i.test(message) ||
    /course_applications/i.test(message) ||
    /does not exist/i.test(message) ||
    /schema cache/i.test(message) ||
    /could not find/i.test(message)
  )
}

export function isApplicationEditable(status: string | null | undefined): boolean {
  return COURSE_APPLICATION_EDITABLE_STATUSES.includes(
    String(status ?? '') as CourseApplicationStatus
  )
}

/** New applicant workflow activates only when a published profile exists. */
export function profileActivatesAdmissionWorkflow(status: string | null | undefined): boolean {
  return String(status ?? '') === 'published'
}
