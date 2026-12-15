import { supabaseAdmin } from '@/lib/supabaseAdmin'
import {
  ACADEMIC_ADMISSION_OUTCOMES,
  ADMISSION_COURSE_LEVELS,
  DIAGNOSTIC_ASSESSMENT_MODES,
  ADMISSION_EVIDENCE_DOCUMENT_TYPES,
  PLC_PILOT_COURSE_ID,
  PLC_PILOT_PUBLISH_ALLOWED,
  SCHEMA_HINT,
  isMissingAdmissionSchemaError,
  profileActivatesAdmissionWorkflow,
  type AcademicAdmissionOutcome,
  type AdmissionCourseLevel,
  type AdmissionEvidenceDocumentType,
  type AdmissionProfileStatus,
  type DiagnosticAssessmentMode,
} from '@/lib/admissions/constants'
import { PLC_PILOT_PROFILE_SEED } from '@/lib/admissions/plc-pilot-profile'
import { logAdminAction } from '@/lib/admin/audit-log'

export type AdmissionCompetency = {
  id: string
  code: string
  label: string
  description: string | null
  sortOrder: number
  isRequired: boolean
  essentialSafetyOrFoundation: boolean
}

export type AdmissionEvidenceRequirement = {
  id: string
  documentType: AdmissionEvidenceDocumentType
  label: string
  guidance: string | null
  isRequired: boolean
  appliesToCompetencyId: string | null
  sortOrder: number
}

export type AdmissionOutcomeGuidance = {
  id: string
  outcome: AcademicAdmissionOutcome
  guidance: string
  sortOrder: number
}

export type AdmissionProfile = {
  id: string
  courseId: string
  version: number
  status: AdmissionProfileStatus
  title: string
  courseLevel: AdmissionCourseLevel
  targetLearners: string | null
  entryPrerequisites: string | null
  acceptableAlternatives: string | null
  reviewerGuidance: string | null
  diagnosticAssessmentMode: DiagnosticAssessmentMode
  availableOutcomes: AcademicAdmissionOutcome[]
  notes: string | null
  supersedesProfileId: string | null
  createdAt: string
  updatedAt: string
  publishedAt: string | null
  competencies: AdmissionCompetency[]
  evidenceRequirements: AdmissionEvidenceRequirement[]
  outcomeGuidance: AdmissionOutcomeGuidance[]
}

export type AdmissionProfileListItem = {
  id: string
  courseId: string
  courseTitle: string | null
  version: number
  status: AdmissionProfileStatus
  title: string
  courseLevel: AdmissionCourseLevel
  diagnosticAssessmentMode: DiagnosticAssessmentMode
  updatedAt: string
  publishedAt: string | null
  competencyCount: number
}

export type CompetencyInput = {
  code: string
  label: string
  description?: string | null
  sortOrder?: number
  isRequired?: boolean
  essentialSafetyOrFoundation?: boolean
}

export type EvidenceInput = {
  documentType: AdmissionEvidenceDocumentType
  label: string
  guidance?: string | null
  isRequired?: boolean
  sortOrder?: number
}

export type OutcomeGuidanceInput = {
  outcome: AcademicAdmissionOutcome
  guidance: string
  sortOrder?: number
}

export type AdmissionProfileDraftInput = {
  courseId: string
  title: string
  courseLevel: AdmissionCourseLevel
  targetLearners?: string | null
  entryPrerequisites?: string | null
  acceptableAlternatives?: string | null
  reviewerGuidance?: string | null
  diagnosticAssessmentMode?: DiagnosticAssessmentMode
  availableOutcomes?: AcademicAdmissionOutcome[]
  notes?: string | null
  competencies: CompetencyInput[]
  evidenceRequirements?: EvidenceInput[]
  outcomeGuidance?: OutcomeGuidanceInput[]
}

type Actor = {
  id?: string | null
  email?: string | null
  role?: string | null
}

function db() {
  if (!supabaseAdmin) throw new Error('Database not configured')
  return supabaseAdmin
}

function asOutcomes(value: unknown): AcademicAdmissionOutcome[] {
  if (!Array.isArray(value)) return [...ACADEMIC_ADMISSION_OUTCOMES]
  const filtered = value.filter((item): item is AcademicAdmissionOutcome =>
    ACADEMIC_ADMISSION_OUTCOMES.includes(item as AcademicAdmissionOutcome)
  )
  return filtered.length ? filtered : [...ACADEMIC_ADMISSION_OUTCOMES]
}

function mapCompetency(row: Record<string, unknown>): AdmissionCompetency {
  return {
    id: String(row.id),
    code: String(row.code),
    label: String(row.label),
    description: (row.description as string | null) ?? null,
    sortOrder: Number(row.sort_order ?? 0),
    isRequired: Boolean(row.is_required),
    essentialSafetyOrFoundation: Boolean(row.essential_safety_or_foundation),
  }
}

function mapEvidence(row: Record<string, unknown>): AdmissionEvidenceRequirement {
  return {
    id: String(row.id),
    documentType: row.document_type as AdmissionEvidenceDocumentType,
    label: String(row.label),
    guidance: (row.guidance as string | null) ?? null,
    isRequired: Boolean(row.is_required),
    appliesToCompetencyId: (row.applies_to_competency_id as string | null) ?? null,
    sortOrder: Number(row.sort_order ?? 0),
  }
}

function mapOutcome(row: Record<string, unknown>): AdmissionOutcomeGuidance {
  return {
    id: String(row.id),
    outcome: row.outcome as AcademicAdmissionOutcome,
    guidance: String(row.guidance),
    sortOrder: Number(row.sort_order ?? 0),
  }
}

function mapProfile(
  row: Record<string, unknown>,
  competencies: AdmissionCompetency[],
  evidence: AdmissionEvidenceRequirement[],
  outcomes: AdmissionOutcomeGuidance[]
): AdmissionProfile {
  return {
    id: String(row.id),
    courseId: String(row.course_id),
    version: Number(row.version),
    status: row.status as AdmissionProfileStatus,
    title: String(row.title),
    courseLevel: row.course_level as AdmissionCourseLevel,
    targetLearners: (row.target_learners as string | null) ?? null,
    entryPrerequisites: (row.entry_prerequisites as string | null) ?? null,
    acceptableAlternatives: (row.acceptable_alternatives as string | null) ?? null,
    reviewerGuidance: (row.reviewer_guidance as string | null) ?? null,
    diagnosticAssessmentMode: row.diagnostic_assessment_mode as DiagnosticAssessmentMode,
    availableOutcomes: asOutcomes(row.available_outcomes),
    notes: (row.notes as string | null) ?? null,
    supersedesProfileId: (row.supersedes_profile_id as string | null) ?? null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    publishedAt: (row.published_at as string | null) ?? null,
    competencies,
    evidenceRequirements: evidence,
    outcomeGuidance: outcomes,
  }
}

function validateDraftInput(input: AdmissionProfileDraftInput): string | null {
  if (!input.courseId?.trim()) return 'Course is required.'
  if (!input.title?.trim()) return 'Title is required.'
  if (!ADMISSION_COURSE_LEVELS.includes(input.courseLevel)) return 'Invalid course level.'
  const mode = input.diagnosticAssessmentMode ?? 'none'
  if (!DIAGNOSTIC_ASSESSMENT_MODES.includes(mode)) return 'Invalid diagnostic mode.'
  if (!input.competencies?.length) return 'At least one entry competency is required.'
  for (const competency of input.competencies) {
    if (!competency.code?.trim() || !competency.label?.trim()) {
      return 'Each competency needs a code and label.'
    }
  }
  for (const evidence of input.evidenceRequirements ?? []) {
    if (!ADMISSION_EVIDENCE_DOCUMENT_TYPES.includes(evidence.documentType)) {
      return `Invalid evidence type: ${evidence.documentType}`
    }
    if (!evidence.label?.trim()) return 'Each evidence requirement needs a label.'
  }
  for (const outcome of input.outcomeGuidance ?? []) {
    if (!ACADEMIC_ADMISSION_OUTCOMES.includes(outcome.outcome)) {
      return `Invalid outcome: ${outcome.outcome}`
    }
    if (!outcome.guidance?.trim()) return 'Outcome guidance cannot be empty.'
  }
  return null
}

async function loadChildren(profileId: string) {
  const client = db()
  const [competenciesRes, evidenceRes, outcomesRes] = await Promise.all([
    client
      .from('course_admission_competencies')
      .select('*')
      .eq('profile_id', profileId)
      .order('sort_order', { ascending: true }),
    client
      .from('course_admission_evidence_requirements')
      .select('*')
      .eq('profile_id', profileId)
      .order('sort_order', { ascending: true }),
    client
      .from('course_admission_outcome_guidance')
      .select('*')
      .eq('profile_id', profileId)
      .order('sort_order', { ascending: true }),
  ])

  if (competenciesRes.error) throw new Error(competenciesRes.error.message)
  if (evidenceRes.error) throw new Error(evidenceRes.error.message)
  if (outcomesRes.error) throw new Error(outcomesRes.error.message)

  return {
    competencies: (competenciesRes.data ?? []).map((row) => mapCompetency(row as Record<string, unknown>)),
    evidence: (evidenceRes.data ?? []).map((row) => mapEvidence(row as Record<string, unknown>)),
    outcomes: (outcomesRes.data ?? []).map((row) => mapOutcome(row as Record<string, unknown>)),
  }
}

export async function hasPublishedAdmissionProfile(courseId: string): Promise<boolean> {
  try {
    const { data, error } = await db()
      .from('course_admission_profiles')
      .select('id, status')
      .eq('course_id', courseId)
      .eq('status', 'published')
      .maybeSingle()
    if (error) {
      if (isMissingAdmissionSchemaError(error.message)) return false
      throw new Error(error.message)
    }
    return profileActivatesAdmissionWorkflow(data?.status)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (isMissingAdmissionSchemaError(message)) return false
    throw error
  }
}

/** Load the published profile that activates the applicant workflow for a course. */
export async function getPublishedAdmissionProfileForCourse(courseId: string): Promise<
  { ok: true; profile: AdmissionProfile } | { ok: false; error: string; missing?: boolean }
> {
  try {
    const { data, error } = await db()
      .from('course_admission_profiles')
      .select('*')
      .eq('course_id', courseId)
      .eq('status', 'published')
      .maybeSingle()

    if (error) {
      if (isMissingAdmissionSchemaError(error.message)) {
        return { ok: false, error: SCHEMA_HINT, missing: true }
      }
      return { ok: false, error: error.message }
    }
    if (!data || !profileActivatesAdmissionWorkflow(data.status as string)) {
      return { ok: false, error: 'No published admission profile for this course.', missing: true }
    }

    const children = await loadChildren(String(data.id))
    return {
      ok: true,
      profile: mapProfile(
        data as Record<string, unknown>,
        children.competencies,
        children.evidence,
        children.outcomes
      ),
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load published admission profile'
    if (isMissingAdmissionSchemaError(message)) {
      return { ok: false, error: SCHEMA_HINT, missing: true }
    }
    return { ok: false, error: message }
  }
}

/** Batch helper for catalogue: course IDs that have an active published admission profile. */
export async function listPublishedAdmissionProfileCourseIds(
  courseIds: string[]
): Promise<Set<string>> {
  const ids = [...new Set(courseIds.map((id) => id.trim()).filter(Boolean))]
  if (ids.length === 0) return new Set()
  try {
    const { data, error } = await db()
      .from('course_admission_profiles')
      .select('course_id, status')
      .in('course_id', ids)
      .eq('status', 'published')
    if (error) {
      if (isMissingAdmissionSchemaError(error.message)) return new Set()
      throw new Error(error.message)
    }
    return new Set(
      (data ?? [])
        .filter((row) => profileActivatesAdmissionWorkflow(row.status as string))
        .map((row) => String(row.course_id))
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (isMissingAdmissionSchemaError(message)) return new Set()
    throw error
  }
}

export async function listAdmissionProfiles(): Promise<{
  ok: true
  profiles: AdmissionProfileListItem[]
  warning?: string
} | { ok: false; error: string }> {
  try {
    const { data, error } = await db()
      .from('course_admission_profiles')
      .select('id, course_id, version, status, title, course_level, diagnostic_assessment_mode, updated_at, published_at')
      .order('updated_at', { ascending: false })

    if (error) {
      if (isMissingAdmissionSchemaError(error.message)) {
        return { ok: true, profiles: [], warning: SCHEMA_HINT }
      }
      return { ok: false, error: error.message }
    }

    const courseIds = [...new Set((data ?? []).map((row) => String(row.course_id)))]
    let titles = new Map<string, string>()
    if (courseIds.length) {
      const { data: courses } = await db().from('courses').select('id, title').in('id', courseIds)
      titles = new Map((courses ?? []).map((course) => [String(course.id), String(course.title)]))
    }

    const profiles: AdmissionProfileListItem[] = []
    for (const row of data ?? []) {
      const { count } = await db()
        .from('course_admission_competencies')
        .select('*', { count: 'exact', head: true })
        .eq('profile_id', row.id)
      profiles.push({
        id: String(row.id),
        courseId: String(row.course_id),
        courseTitle: titles.get(String(row.course_id)) ?? null,
        version: Number(row.version),
        status: row.status as AdmissionProfileStatus,
        title: String(row.title),
        courseLevel: row.course_level as AdmissionCourseLevel,
        diagnosticAssessmentMode: row.diagnostic_assessment_mode as DiagnosticAssessmentMode,
        updatedAt: String(row.updated_at),
        publishedAt: (row.published_at as string | null) ?? null,
        competencyCount: count ?? 0,
      })
    }

    return { ok: true, profiles }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to list admission profiles'
    if (isMissingAdmissionSchemaError(message)) {
      return { ok: true, profiles: [], warning: SCHEMA_HINT }
    }
    return { ok: false, error: message }
  }
}

export async function getAdmissionProfile(profileId: string): Promise<
  { ok: true; profile: AdmissionProfile } | { ok: false; error: string }
> {
  try {
    const { data, error } = await db()
      .from('course_admission_profiles')
      .select('*')
      .eq('id', profileId)
      .maybeSingle()

    if (error) {
      if (isMissingAdmissionSchemaError(error.message)) return { ok: false, error: SCHEMA_HINT }
      return { ok: false, error: error.message }
    }
    if (!data) return { ok: false, error: 'Admission profile not found' }

    const children = await loadChildren(String(data.id))
    return {
      ok: true,
      profile: mapProfile(data as Record<string, unknown>, children.competencies, children.evidence, children.outcomes),
    }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to load admission profile',
    }
  }
}

async function insertChildren(
  profileId: string,
  input: Pick<AdmissionProfileDraftInput, 'competencies' | 'evidenceRequirements' | 'outcomeGuidance'>
) {
  const client = db()
  const competencyRows = input.competencies.map((item, index) => ({
    profile_id: profileId,
    code: item.code.trim(),
    label: item.label.trim(),
    description: item.description?.trim() || null,
    sort_order: item.sortOrder ?? index + 1,
    is_required: item.isRequired !== false,
    essential_safety_or_foundation: Boolean(item.essentialSafetyOrFoundation),
  }))

  const { error: competencyError } = await client
    .from('course_admission_competencies')
    .insert(competencyRows)
  if (competencyError) throw new Error(competencyError.message)

  if (input.evidenceRequirements?.length) {
    const { error: evidenceError } = await client.from('course_admission_evidence_requirements').insert(
      input.evidenceRequirements.map((item, index) => ({
        profile_id: profileId,
        document_type: item.documentType,
        label: item.label.trim(),
        guidance: item.guidance?.trim() || null,
        is_required: Boolean(item.isRequired),
        sort_order: item.sortOrder ?? index + 1,
      }))
    )
    if (evidenceError) throw new Error(evidenceError.message)
  }

  if (input.outcomeGuidance?.length) {
    const { error: outcomeError } = await client.from('course_admission_outcome_guidance').insert(
      input.outcomeGuidance.map((item, index) => ({
        profile_id: profileId,
        outcome: item.outcome,
        guidance: item.guidance.trim(),
        sort_order: item.sortOrder ?? index + 1,
      }))
    )
    if (outcomeError) throw new Error(outcomeError.message)
  }
}

export async function createDraftAdmissionProfile(
  input: AdmissionProfileDraftInput,
  actor?: Actor
): Promise<{ ok: true; profile: AdmissionProfile } | { ok: false; error: string }> {
  const validationError = validateDraftInput(input)
  if (validationError) return { ok: false, error: validationError }

  try {
    const client = db()
    const { data: course, error: courseError } = await client
      .from('courses')
      .select('id, title')
      .eq('id', input.courseId)
      .maybeSingle()
    if (courseError) return { ok: false, error: courseError.message }
    if (!course) return { ok: false, error: 'Course not found' }

    const { data: existingDraft } = await client
      .from('course_admission_profiles')
      .select('id')
      .eq('course_id', input.courseId)
      .eq('status', 'draft')
      .maybeSingle()
    if (existingDraft) {
      return { ok: false, error: 'This course already has a draft admission profile. Edit the existing draft.' }
    }

    const { data: maxVersionRow } = await client
      .from('course_admission_profiles')
      .select('version')
      .eq('course_id', input.courseId)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle()
    const nextVersion = Number(maxVersionRow?.version ?? 0) + 1

    const now = new Date().toISOString()
    const { data: created, error: createError } = await client
      .from('course_admission_profiles')
      .insert({
        course_id: input.courseId,
        version: nextVersion,
        status: 'draft',
        title: input.title.trim(),
        course_level: input.courseLevel,
        target_learners: input.targetLearners?.trim() || null,
        entry_prerequisites: input.entryPrerequisites?.trim() || null,
        acceptable_alternatives: input.acceptableAlternatives?.trim() || null,
        reviewer_guidance: input.reviewerGuidance?.trim() || null,
        diagnostic_assessment_mode: input.diagnosticAssessmentMode ?? 'none',
        available_outcomes: input.availableOutcomes?.length
          ? input.availableOutcomes
          : [...ACADEMIC_ADMISSION_OUTCOMES],
        notes: input.notes?.trim() || null,
        created_at: now,
        updated_at: now,
        created_by: actor?.id ?? null,
        updated_by: actor?.id ?? null,
      })
      .select('*')
      .single()

    if (createError || !created) {
      if (isMissingAdmissionSchemaError(createError?.message)) {
        return { ok: false, error: SCHEMA_HINT }
      }
      return { ok: false, error: createError?.message ?? 'Failed to create draft profile' }
    }

    await insertChildren(String(created.id), input)

    await logAdminAction({
      actorId: actor?.id,
      actorEmail: actor?.email,
      actorRole: actor?.role,
      action: 'admission_profile.draft_created',
      module: 'admissions',
      targetType: 'course_admission_profile',
      targetId: String(created.id),
      summary: `Created draft admission profile v${nextVersion} for ${course.title}`,
      metadata: { courseId: input.courseId, version: nextVersion, status: 'draft' },
    })

    return getAdmissionProfile(String(created.id))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create draft profile'
    if (isMissingAdmissionSchemaError(message)) return { ok: false, error: SCHEMA_HINT }
    return { ok: false, error: message }
  }
}

export async function updateDraftAdmissionProfile(
  profileId: string,
  input: Omit<AdmissionProfileDraftInput, 'courseId'>,
  actor?: Actor
): Promise<{ ok: true; profile: AdmissionProfile } | { ok: false; error: string }> {
  const validationError = validateDraftInput({ ...input, courseId: 'pending' })
  if (validationError && validationError !== 'Course is required.') {
    return { ok: false, error: validationError }
  }
  if (!input.title?.trim()) return { ok: false, error: 'Title is required.' }
  if (!input.competencies?.length) return { ok: false, error: 'At least one entry competency is required.' }

  try {
    const client = db()
    const { data: existing, error: existingError } = await client
      .from('course_admission_profiles')
      .select('*')
      .eq('id', profileId)
      .maybeSingle()
    if (existingError) {
      if (isMissingAdmissionSchemaError(existingError.message)) return { ok: false, error: SCHEMA_HINT }
      return { ok: false, error: existingError.message }
    }
    if (!existing) return { ok: false, error: 'Admission profile not found' }
    if (existing.status !== 'draft') {
      return { ok: false, error: 'Only draft admission profiles can be edited. Published versions are immutable.' }
    }

    const now = new Date().toISOString()
    const { error: updateError } = await client
      .from('course_admission_profiles')
      .update({
        title: input.title.trim(),
        course_level: input.courseLevel,
        target_learners: input.targetLearners?.trim() || null,
        entry_prerequisites: input.entryPrerequisites?.trim() || null,
        acceptable_alternatives: input.acceptableAlternatives?.trim() || null,
        reviewer_guidance: input.reviewerGuidance?.trim() || null,
        diagnostic_assessment_mode: input.diagnosticAssessmentMode ?? 'none',
        available_outcomes: input.availableOutcomes?.length
          ? input.availableOutcomes
          : [...ACADEMIC_ADMISSION_OUTCOMES],
        notes: input.notes?.trim() || null,
        updated_at: now,
        updated_by: actor?.id ?? null,
      })
      .eq('id', profileId)
      .eq('status', 'draft')

    if (updateError) return { ok: false, error: updateError.message }

    await client.from('course_admission_outcome_guidance').delete().eq('profile_id', profileId)
    await client.from('course_admission_evidence_requirements').delete().eq('profile_id', profileId)
    await client.from('course_admission_competencies').delete().eq('profile_id', profileId)
    await insertChildren(profileId, input)

    await logAdminAction({
      actorId: actor?.id,
      actorEmail: actor?.email,
      actorRole: actor?.role,
      action: 'admission_profile.draft_updated',
      module: 'admissions',
      targetType: 'course_admission_profile',
      targetId: profileId,
      summary: `Updated draft admission profile ${profileId}`,
      metadata: { status: 'draft' },
    })

    return getAdmissionProfile(profileId)
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to update draft profile',
    }
  }
}

/**
 * Publish a draft profile. Archives any currently published profile for the course.
 * PLC pilot publish is blocked until PLC_PILOT_PUBLISH_ALLOWED is authorised.
 */
export async function publishAdmissionProfile(
  profileId: string,
  actor?: Actor
): Promise<{ ok: true; profile: AdmissionProfile } | { ok: false; error: string }> {
  try {
    const loaded = await getAdmissionProfile(profileId)
    if (!loaded.ok) return loaded
    const profile = loaded.profile

    if (profile.status !== 'draft') {
      return { ok: false, error: 'Only a draft admission profile can be published.' }
    }
    if (profile.courseId === PLC_PILOT_COURSE_ID && !PLC_PILOT_PUBLISH_ALLOWED) {
      return {
        ok: false,
        error:
          'PLC admission profile publish requires separate management authorization. The pilot profile must remain draft.',
      }
    }
    if (!profile.competencies.length) {
      return { ok: false, error: 'Add at least one entry competency before publishing.' }
    }

    const client = db()
    const { error: publishError } = await client.rpc('publish_course_admission_profile', {
      p_profile_id: profileId,
      p_actor_id: actor?.id ?? null,
    })

    if (publishError) {
      if (/publish_course_admission_profile|Could not find the function/i.test(publishError.message)) {
        return {
          ok: false,
          error:
            'Publish function is not installed. Run scripts/108-course-admission-profiles.sql and scripts/110-course-admission-profile-publish.sql in the development database.',
        }
      }
      return { ok: false, error: publishError.message }
    }

    await logAdminAction({
      actorId: actor?.id,
      actorEmail: actor?.email,
      actorRole: actor?.role,
      action: 'admission_profile.published',
      module: 'admissions',
      targetType: 'course_admission_profile',
      targetId: profileId,
      summary: `Published admission profile ${profile.title} v${profile.version}`,
      metadata: { courseId: profile.courseId, version: profile.version },
    })

    return getAdmissionProfile(profileId)
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to publish admission profile',
    }
  }
}

export async function ensurePlcDraftAdmissionProfile(actor?: Actor): Promise<
  { ok: true; profile: AdmissionProfile; created: boolean } | { ok: false; error: string }
> {
  try {
    const client = db()
    const { data: existing, error } = await client
      .from('course_admission_profiles')
      .select('id, status')
      .eq('course_id', PLC_PILOT_COURSE_ID)
      .order('version', { ascending: false })

    if (error) {
      if (isMissingAdmissionSchemaError(error.message)) return { ok: false, error: SCHEMA_HINT }
      return { ok: false, error: error.message }
    }

    const draft = (existing ?? []).find((row) => row.status === 'draft')
    if (draft) {
      const loaded = await getAdmissionProfile(String(draft.id))
      if (!loaded.ok) return loaded
      if (loaded.profile.status !== 'draft') {
        return { ok: false, error: 'PLC profile is not draft — aborting to protect unpublished requirement.' }
      }
      return { ok: true, profile: loaded.profile, created: false }
    }

    if ((existing ?? []).some((row) => row.status === 'published')) {
      return {
        ok: false,
        error: 'A published PLC admission profile already exists. P1 will not create a conflicting draft automatically.',
      }
    }

    const seed = PLC_PILOT_PROFILE_SEED
    const created = await createDraftAdmissionProfile(
      {
        courseId: seed.courseId,
        title: seed.title,
        courseLevel: seed.courseLevel,
        targetLearners: seed.targetLearners,
        entryPrerequisites: seed.entryPrerequisites,
        acceptableAlternatives: seed.acceptableAlternatives,
        reviewerGuidance: seed.reviewerGuidance,
        diagnosticAssessmentMode: seed.diagnosticAssessmentMode,
        availableOutcomes: seed.availableOutcomes,
        notes: seed.notes,
        competencies: seed.competencies.map((item) => ({
          code: item.code,
          label: item.label,
          description: item.description,
          sortOrder: item.sortOrder,
          isRequired: item.isRequired,
          essentialSafetyOrFoundation: item.essentialSafetyOrFoundation,
        })),
        evidenceRequirements: seed.evidenceRequirements.map((item) => ({
          documentType: item.documentType,
          label: item.label,
          guidance: item.guidance,
          isRequired: item.isRequired,
          sortOrder: item.sortOrder,
        })),
        outcomeGuidance: seed.outcomeGuidance.map((item) => ({
          outcome: item.outcome,
          guidance: item.guidance,
          sortOrder: item.sortOrder,
        })),
      },
      actor
    )

    if (!created.ok) return created
    if (created.profile.status !== 'draft') {
      return { ok: false, error: 'PLC seed produced a non-draft profile — aborting.' }
    }
    if (created.profile.publishedAt) {
      return { ok: false, error: 'PLC seed unexpectedly set published_at — aborting.' }
    }

    return { ok: true, profile: created.profile, created: true }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to ensure PLC draft profile',
    }
  }
}
