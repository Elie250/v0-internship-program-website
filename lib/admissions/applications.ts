import { supabaseAdmin } from '@/lib/supabaseAdmin'
import {
  APPLICATIONS_SCHEMA_HINT,
  COURSE_APPLICATION_STATUS_LABELS,
  isApplicationEditable,
  isMissingAdmissionSchemaError,
  type CourseApplicationStatus,
} from '@/lib/admissions/constants'
import {
  CORE_APPLICATION_FIELDS,
  buildCompetencyFieldDefinition,
  competencyFieldKey,
  validateResponseInput,
  type ApplicationFieldDefinition,
  type ResponseInput,
} from '@/lib/admissions/application-fields'
import {
  getPublishedAdmissionProfileForCourse,
  type AdmissionCompetency,
  type AdmissionEvidenceRequirement,
  type AdmissionProfile,
} from '@/lib/admissions/profiles'

export type ApplicationResponse = {
  id: string
  fieldKey: string
  answerKind: string
  answerText: string | null
  answerChoice: string | null
  competencyId: string | null
}

export type ApplicationEvidenceFile = {
  id: string
  evidenceRequirementId: string | null
  documentType: string
  storageKey: string
  originalFilename: string
  mimeType: string
  sizeBytes: number
  competencyId: string | null
  createdAt: string
}

export type CourseApplication = {
  id: string
  courseId: string
  userId: string
  admissionProfileId: string
  profileVersion: number
  status: CourseApplicationStatus
  statusLabel: string
  applicantName: string | null
  applicantEmail: string | null
  applicantPhone: string | null
  submittedAt: string | null
  withdrawnAt: string | null
  createdAt: string
  updatedAt: string
  responses: ApplicationResponse[]
  evidence: ApplicationEvidenceFile[]
  profile: AdmissionProfile | null
}

export type ApplicationListItem = {
  id: string
  courseId: string
  courseTitle: string | null
  userId: string
  applicantName: string | null
  applicantEmail: string | null
  status: CourseApplicationStatus
  statusLabel: string
  profileVersion: number
  submittedAt: string | null
  updatedAt: string
}

function db() {
  if (!supabaseAdmin) throw new Error('Database not configured')
  return supabaseAdmin
}

function mapResponse(row: Record<string, unknown>): ApplicationResponse {
  return {
    id: String(row.id),
    fieldKey: String(row.field_key),
    answerKind: String(row.answer_kind),
    answerText: row.answer_text != null ? String(row.answer_text) : null,
    answerChoice: row.answer_choice != null ? String(row.answer_choice) : null,
    competencyId: row.competency_id != null ? String(row.competency_id) : null,
  }
}

function mapEvidence(row: Record<string, unknown>): ApplicationEvidenceFile {
  return {
    id: String(row.id),
    evidenceRequirementId:
      row.evidence_requirement_id != null ? String(row.evidence_requirement_id) : null,
    documentType: String(row.document_type),
    storageKey: String(row.storage_key),
    originalFilename: String(row.original_filename),
    mimeType: String(row.mime_type),
    sizeBytes: Number(row.size_bytes ?? 0),
    competencyId: row.competency_id != null ? String(row.competency_id) : null,
    createdAt: String(row.created_at),
  }
}

function mapApplication(
  row: Record<string, unknown>,
  responses: ApplicationResponse[],
  evidence: ApplicationEvidenceFile[],
  profile: AdmissionProfile | null
): CourseApplication {
  const status = String(row.status) as CourseApplicationStatus
  return {
    id: String(row.id),
    courseId: String(row.course_id),
    userId: String(row.user_id),
    admissionProfileId: String(row.admission_profile_id),
    profileVersion: Number(row.profile_version),
    status,
    statusLabel: COURSE_APPLICATION_STATUS_LABELS[status] ?? status,
    applicantName: row.applicant_name != null ? String(row.applicant_name) : null,
    applicantEmail: row.applicant_email != null ? String(row.applicant_email) : null,
    applicantPhone: row.applicant_phone != null ? String(row.applicant_phone) : null,
    submittedAt: row.submitted_at != null ? String(row.submitted_at) : null,
    withdrawnAt: row.withdrawn_at != null ? String(row.withdrawn_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    responses,
    evidence,
    profile,
  }
}

export function buildApplicationFieldDefinitions(
  competencies: AdmissionCompetency[]
): ApplicationFieldDefinition[] {
  return [
    ...CORE_APPLICATION_FIELDS,
    ...competencies.map((c) =>
      buildCompetencyFieldDefinition({
        code: c.code,
        label: c.label,
        description: c.description,
      })
    ),
  ]
}

async function loadApplicationChildren(applicationId: string) {
  const client = db()
  const [responsesRes, evidenceRes] = await Promise.all([
    client
      .from('course_application_responses')
      .select('*')
      .eq('application_id', applicationId)
      .order('created_at', { ascending: true }),
    client
      .from('course_application_evidence')
      .select('*')
      .eq('application_id', applicationId)
      .is('deleted_at', null)
      .order('created_at', { ascending: true }),
  ])
  if (responsesRes.error) throw new Error(responsesRes.error.message)
  if (evidenceRes.error) throw new Error(evidenceRes.error.message)
  return {
    responses: (responsesRes.data ?? []).map((row) => mapResponse(row as Record<string, unknown>)),
    evidence: (evidenceRes.data ?? []).map((row) => mapEvidence(row as Record<string, unknown>)),
  }
}

async function hydrateApplication(
  row: Record<string, unknown>,
  options?: { includeProfile?: boolean }
): Promise<CourseApplication> {
  const children = await loadApplicationChildren(String(row.id))
  let profile: AdmissionProfile | null = null
  if (options?.includeProfile !== false) {
    const { getAdmissionProfile } = await import('@/lib/admissions/profiles')
    const result = await getAdmissionProfile(String(row.admission_profile_id))
    if (result.ok) profile = result.profile
  }
  return mapApplication(row, children.responses, children.evidence, profile)
}

export async function getCourseApplication(applicationId: string): Promise<
  { ok: true; application: CourseApplication } | { ok: false; error: string }
> {
  try {
    const { data, error } = await db()
      .from('course_applications')
      .select('*')
      .eq('id', applicationId)
      .maybeSingle()
    if (error) {
      if (isMissingAdmissionSchemaError(error.message)) {
        return { ok: false, error: APPLICATIONS_SCHEMA_HINT }
      }
      return { ok: false, error: error.message }
    }
    if (!data) return { ok: false, error: 'Application not found' }
    return { ok: true, application: await hydrateApplication(data as Record<string, unknown>) }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load application'
    if (isMissingAdmissionSchemaError(message)) return { ok: false, error: APPLICATIONS_SCHEMA_HINT }
    return { ok: false, error: message }
  }
}

export async function getApplicantApplicationForCourse(
  courseId: string,
  userId: string
): Promise<{ ok: true; application: CourseApplication | null } | { ok: false; error: string }> {
  try {
    // Prefer an editable draft / info-required row, else the latest non-withdrawn application.
    const { data: editable, error: editableError } = await db()
      .from('course_applications')
      .select('*')
      .eq('course_id', courseId)
      .eq('user_id', userId)
      .in('status', ['draft', 'additional_information_required'])
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (editableError) {
      if (isMissingAdmissionSchemaError(editableError.message)) {
        return { ok: false, error: APPLICATIONS_SCHEMA_HINT }
      }
      return { ok: false, error: editableError.message }
    }
    if (editable) {
      return {
        ok: true,
        application: await hydrateApplication(editable as Record<string, unknown>),
      }
    }

    const { data: latest, error: latestError } = await db()
      .from('course_applications')
      .select('*')
      .eq('course_id', courseId)
      .eq('user_id', userId)
      .neq('status', 'withdrawn')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (latestError) return { ok: false, error: latestError.message }
    if (!latest) return { ok: true, application: null }
    return {
      ok: true,
      application: await hydrateApplication(latest as Record<string, unknown>),
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load application'
    if (isMissingAdmissionSchemaError(message)) return { ok: false, error: APPLICATIONS_SCHEMA_HINT }
    return { ok: false, error: message }
  }
}

export async function ensureDraftApplication(input: {
  courseId: string
  userId: string
  applicantName?: string | null
  applicantEmail?: string | null
  applicantPhone?: string | null
}): Promise<{ ok: true; application: CourseApplication } | { ok: false; error: string }> {
  try {
    const existing = await getApplicantApplicationForCourse(input.courseId, input.userId)
    if (!existing.ok) return existing
    if (existing.application && isApplicationEditable(existing.application.status)) {
      return { ok: true, application: existing.application }
    }
    if (existing.application && existing.application.status !== 'withdrawn') {
      return {
        ok: false,
        error: `You already have an application in status “${existing.application.statusLabel}”.`,
      }
    }

    const published = await getPublishedAdmissionProfileForCourse(input.courseId)
    if (!published.ok) {
      return {
        ok: false,
        error: published.missing
          ? 'This course does not require a structured application. Use the standard enrol path.'
          : published.error,
      }
    }

    const { data, error } = await db()
      .from('course_applications')
      .insert([
        {
          course_id: input.courseId,
          user_id: input.userId,
          admission_profile_id: published.profile.id,
          profile_version: published.profile.version,
          status: 'draft',
          applicant_name: input.applicantName?.trim() || null,
          applicant_email: input.applicantEmail?.trim() || null,
          applicant_phone: input.applicantPhone?.trim() || null,
        },
      ])
      .select('*')
      .single()

    if (error) {
      if (isMissingAdmissionSchemaError(error.message)) {
        return { ok: false, error: APPLICATIONS_SCHEMA_HINT }
      }
      return { ok: false, error: error.message }
    }

    return {
      ok: true,
      application: await hydrateApplication(data as Record<string, unknown>),
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to start application'
    if (isMissingAdmissionSchemaError(message)) return { ok: false, error: APPLICATIONS_SCHEMA_HINT }
    return { ok: false, error: message }
  }
}

export async function saveApplicationResponses(input: {
  applicationId: string
  userId: string
  responses: ResponseInput[]
  contact?: {
    applicantName?: string | null
    applicantEmail?: string | null
    applicantPhone?: string | null
  }
}): Promise<{ ok: true; application: CourseApplication } | { ok: false; error: string }> {
  try {
    const loaded = await getCourseApplication(input.applicationId)
    if (!loaded.ok) return loaded
    const application = loaded.application
    if (application.userId !== input.userId) {
      return { ok: false, error: 'You can only edit your own application.' }
    }
    if (!isApplicationEditable(application.status)) {
      return { ok: false, error: 'This application can no longer be edited.' }
    }
    if (!application.profile) {
      return { ok: false, error: 'Admission profile for this application is missing.' }
    }

    const fields = buildApplicationFieldDefinitions(application.profile.competencies)
    const fieldByKey = new Map(fields.map((f) => [f.key, f]))
    const competencyByCode = new Map(
      application.profile.competencies.map((c) => [c.code, c] as const)
    )

    for (const response of input.responses) {
      const field = fieldByKey.get(response.fieldKey)
      if (!field) return { ok: false, error: `Unknown field: ${response.fieldKey}` }
      const validated = validateResponseInput(field, response)
      if (!validated.ok) return validated
    }

    const client = db()
    const now = new Date().toISOString()

    for (const response of input.responses) {
      const field = fieldByKey.get(response.fieldKey)!
      let competencyId: string | null = response.competencyId ?? null
      if (field.key.startsWith('competency:')) {
        const code = field.key.slice('competency:'.length)
        competencyId = competencyByCode.get(code)?.id ?? competencyId
      }

      const payload = {
        application_id: application.id,
        field_key: response.fieldKey,
        answer_kind: response.answerKind,
        answer_text: response.answerText?.trim() || null,
        answer_choice: response.answerChoice?.trim() || null,
        competency_id: competencyId,
        updated_at: now,
      }

      const { error } = await client.from('course_application_responses').upsert(payload, {
        onConflict: 'application_id,field_key',
      })
      if (error) return { ok: false, error: error.message }
    }

    if (input.contact) {
      const { error: contactError } = await client
        .from('course_applications')
        .update({
          applicant_name: input.contact.applicantName?.trim() || application.applicantName,
          applicant_email: input.contact.applicantEmail?.trim() || application.applicantEmail,
          applicant_phone: input.contact.applicantPhone?.trim() || application.applicantPhone,
          updated_at: now,
        })
        .eq('id', application.id)
      if (contactError) return { ok: false, error: contactError.message }
    } else {
      await client
        .from('course_applications')
        .update({ updated_at: now })
        .eq('id', application.id)
    }

    return getCourseApplication(application.id)
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to save application responses',
    }
  }
}

function requiredEvidenceMet(
  requirements: AdmissionEvidenceRequirement[],
  evidence: ApplicationEvidenceFile[]
): { ok: true } | { ok: false; error: string } {
  const required = requirements.filter((r) => r.isRequired)
  for (const req of required) {
    const found = evidence.some(
      (e) =>
        e.evidenceRequirementId === req.id ||
        (!e.evidenceRequirementId && e.documentType === req.documentType)
    )
    if (!found) {
      return { ok: false, error: `Required evidence missing: ${req.label}` }
    }
  }
  return { ok: true }
}

export async function submitApplication(input: {
  applicationId: string
  userId: string
  contact?: {
    applicantName?: string | null
    applicantEmail?: string | null
    applicantPhone?: string | null
  }
}): Promise<{ ok: true; application: CourseApplication } | { ok: false; error: string }> {
  try {
    const loaded = await getCourseApplication(input.applicationId)
    if (!loaded.ok) return loaded
    const application = loaded.application
    if (application.userId !== input.userId) {
      return { ok: false, error: 'You can only submit your own application.' }
    }
    if (!isApplicationEditable(application.status)) {
      return { ok: false, error: 'This application cannot be submitted in its current status.' }
    }
    if (!application.profile) {
      return { ok: false, error: 'Admission profile for this application is missing.' }
    }

    const name = (input.contact?.applicantName ?? application.applicantName)?.trim()
    const email = (input.contact?.applicantEmail ?? application.applicantEmail)?.trim()
    const phone = (input.contact?.applicantPhone ?? application.applicantPhone)?.trim()
    if (!name || !email || !phone) {
      return { ok: false, error: 'Name, email, and phone are required before submit.' }
    }

    const fields = buildApplicationFieldDefinitions(application.profile.competencies)
    const byKey = new Map(application.responses.map((r) => [r.fieldKey, r]))
    for (const field of fields) {
      const response = byKey.get(field.key)
      if (!response) {
        return { ok: false, error: `Please complete: ${field.label}` }
      }
      const validated = validateResponseInput(field, {
        answerKind: response.answerKind as ResponseInput['answerKind'],
        answerText: response.answerText,
        answerChoice: response.answerChoice,
      })
      if (!validated.ok) return validated
    }

    const evidenceCheck = requiredEvidenceMet(
      application.profile.evidenceRequirements,
      application.evidence
    )
    if (!evidenceCheck.ok) return evidenceCheck

    const now = new Date().toISOString()
    const { data, error } = await db()
      .from('course_applications')
      .update({
        status: 'under_review',
        applicant_name: name,
        applicant_email: email,
        applicant_phone: phone,
        submitted_at: application.submittedAt ?? now,
        updated_at: now,
      })
      .eq('id', application.id)
      .select('*')
      .single()

    if (error) return { ok: false, error: error.message }
    return {
      ok: true,
      application: await hydrateApplication(data as Record<string, unknown>),
    }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to submit application',
    }
  }
}

export async function withdrawApplication(input: {
  applicationId: string
  userId: string
}): Promise<{ ok: true; application: CourseApplication } | { ok: false; error: string }> {
  try {
    const loaded = await getCourseApplication(input.applicationId)
    if (!loaded.ok) return loaded
    if (loaded.application.userId !== input.userId) {
      return { ok: false, error: 'You can only withdraw your own application.' }
    }
    if (['withdrawn', 'direct_admission', 'conditional_admission', 'foundation_route', 'not_suitable'].includes(
      loaded.application.status
    )) {
      return { ok: false, error: 'This application can no longer be withdrawn.' }
    }

    const now = new Date().toISOString()
    const { data, error } = await db()
      .from('course_applications')
      .update({
        status: 'withdrawn',
        withdrawn_at: now,
        updated_at: now,
      })
      .eq('id', input.applicationId)
      .select('*')
      .single()
    if (error) return { ok: false, error: error.message }
    return {
      ok: true,
      application: await hydrateApplication(data as Record<string, unknown>),
    }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to withdraw application',
    }
  }
}

export async function listCourseApplicationsForStaff(options?: {
  courseId?: string
  status?: CourseApplicationStatus
  limit?: number
}): Promise<{ ok: true; applications: ApplicationListItem[]; warning?: string } | { ok: false; error: string }> {
  try {
    let query = db()
      .from('course_applications')
      .select('id, course_id, user_id, applicant_name, applicant_email, status, profile_version, submitted_at, updated_at')
      .order('updated_at', { ascending: false })
      .limit(options?.limit ?? 100)

    if (options?.courseId) query = query.eq('course_id', options.courseId)
    if (options?.status) query = query.eq('status', options.status)

    const { data, error } = await query
    if (error) {
      if (isMissingAdmissionSchemaError(error.message)) {
        return { ok: true, applications: [], warning: APPLICATIONS_SCHEMA_HINT }
      }
      return { ok: false, error: error.message }
    }

    const courseIds = [...new Set((data ?? []).map((row) => String(row.course_id)))]
    const titleById = new Map<string, string>()
    if (courseIds.length > 0) {
      const { data: courses } = await db().from('courses').select('id, title').in('id', courseIds)
      for (const course of courses ?? []) {
        titleById.set(String(course.id), String(course.title))
      }
    }

    return {
      ok: true,
      applications: (data ?? []).map((row) => {
        const status = String(row.status) as CourseApplicationStatus
        return {
          id: String(row.id),
          courseId: String(row.course_id),
          courseTitle: titleById.get(String(row.course_id)) ?? null,
          userId: String(row.user_id),
          applicantName: row.applicant_name != null ? String(row.applicant_name) : null,
          applicantEmail: row.applicant_email != null ? String(row.applicant_email) : null,
          status,
          statusLabel: COURSE_APPLICATION_STATUS_LABELS[status] ?? status,
          profileVersion: Number(row.profile_version),
          submittedAt: row.submitted_at != null ? String(row.submitted_at) : null,
          updatedAt: String(row.updated_at),
        }
      }),
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to list applications'
    if (isMissingAdmissionSchemaError(message)) {
      return { ok: true, applications: [], warning: APPLICATIONS_SCHEMA_HINT }
    }
    return { ok: false, error: message }
  }
}

export { competencyFieldKey }
