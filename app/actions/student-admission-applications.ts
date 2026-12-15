'use server'

import { getCurrentUser } from '@/app/actions/auth-service'
import {
  ensureDraftApplication,
  getApplicantApplicationForCourse,
  getCourseApplication,
  saveApplicationResponses,
  submitApplication,
  withdrawApplication,
  buildApplicationFieldDefinitions,
} from '@/lib/admissions/applications'
import { getPublishedAdmissionProfileForCourse } from '@/lib/admissions/profiles'
import {
  softDeleteApplicationEvidence,
  createApplicationEvidenceDownloadUrl,
} from '@/lib/admissions/evidence'
import type { ResponseInput } from '@/lib/admissions/application-fields'
import { ADMISSION_COURSE_LEVEL_LABELS } from '@/lib/admissions/constants'

async function requireStudent() {
  const user = await getCurrentUser()
  if (!user?.id) return { ok: false as const, error: 'Please sign in to continue.', status: 401 }
  if (user.role !== 'student' && user.role !== 'registered') {
    return { ok: false as const, error: 'Course applications are for student accounts.', status: 403 }
  }
  return { ok: true as const, user }
}

export async function getCourseAdmissionRequirementsAction(courseId: string) {
  const published = await getPublishedAdmissionProfileForCourse(courseId)
  if (!published.ok) {
    return {
      ok: true as const,
      requiresApplication: false as const,
      profile: null,
    }
  }
  const profile = published.profile
  return {
    ok: true as const,
    requiresApplication: true as const,
    profile: {
      id: profile.id,
      title: profile.title,
      version: profile.version,
      courseLevel: profile.courseLevel,
      courseLevelLabel: ADMISSION_COURSE_LEVEL_LABELS[profile.courseLevel],
      targetLearners: profile.targetLearners,
      entryPrerequisites: profile.entryPrerequisites,
      acceptableAlternatives: profile.acceptableAlternatives,
      competencies: profile.competencies.map((c) => ({
        id: c.id,
        code: c.code,
        label: c.label,
        description: c.description,
        isRequired: c.isRequired,
        essentialSafetyOrFoundation: c.essentialSafetyOrFoundation,
      })),
      evidenceRequirements: profile.evidenceRequirements.map((e) => ({
        id: e.id,
        documentType: e.documentType,
        label: e.label,
        guidance: e.guidance,
        isRequired: e.isRequired,
      })),
      fields: buildApplicationFieldDefinitions(profile.competencies),
    },
  }
}

export async function getMyCourseApplicationAction(courseId: string) {
  const auth = await requireStudent()
  if (!auth.ok) return auth

  const requirements = await getCourseAdmissionRequirementsAction(courseId)
  if (!requirements.ok || !requirements.requiresApplication) {
    return {
      ok: false as const,
      error: 'This course does not use the structured admission application.',
    }
  }

  const existing = await getApplicantApplicationForCourse(courseId, auth.user.id)
  if (!existing.ok) return { ok: false as const, error: existing.error }

  return {
    ok: true as const,
    requirements,
    application: existing.application,
    user: {
      id: auth.user.id,
      firstName: auth.user.firstName,
      lastName: auth.user.lastName,
      email: auth.user.email,
    },
  }
}

export async function startCourseApplicationAction(input: {
  courseId: string
  applicantPhone?: string | null
}) {
  const auth = await requireStudent()
  if (!auth.ok) return auth

  const name = [auth.user.firstName, auth.user.lastName].filter(Boolean).join(' ').trim()
  return ensureDraftApplication({
    courseId: input.courseId,
    userId: auth.user.id,
    applicantName: name || null,
    applicantEmail: auth.user.email,
    applicantPhone: input.applicantPhone ?? null,
  })
}

export async function saveMyApplicationResponsesAction(input: {
  applicationId: string
  responses: ResponseInput[]
  contact?: {
    applicantName?: string | null
    applicantEmail?: string | null
    applicantPhone?: string | null
  }
}) {
  const auth = await requireStudent()
  if (!auth.ok) return auth
  return saveApplicationResponses({
    applicationId: input.applicationId,
    userId: auth.user.id,
    responses: input.responses,
    contact: input.contact,
  })
}

export async function submitMyApplicationAction(input: {
  applicationId: string
  contact?: {
    applicantName?: string | null
    applicantEmail?: string | null
    applicantPhone?: string | null
  }
}) {
  const auth = await requireStudent()
  if (!auth.ok) return auth
  return submitApplication({
    applicationId: input.applicationId,
    userId: auth.user.id,
    contact: input.contact,
  })
}

export async function withdrawMyApplicationAction(applicationId: string) {
  const auth = await requireStudent()
  if (!auth.ok) return auth
  return withdrawApplication({ applicationId, userId: auth.user.id })
}

export async function deleteMyApplicationEvidenceAction(input: {
  applicationId: string
  evidenceId: string
}) {
  const auth = await requireStudent()
  if (!auth.ok) return auth
  return softDeleteApplicationEvidence({
    applicationId: input.applicationId,
    evidenceId: input.evidenceId,
    userId: auth.user.id,
  })
}

export async function getMyApplicationEvidenceDownloadUrlAction(evidenceId: string) {
  const auth = await requireStudent()
  if (!auth.ok) return auth
  return createApplicationEvidenceDownloadUrl({
    evidenceId,
    userId: auth.user.id,
  })
}

export async function reloadApplicationAction(applicationId: string) {
  const auth = await requireStudent()
  if (!auth.ok) return auth
  const result = await getCourseApplication(applicationId)
  if (!result.ok) return result
  if (result.application.userId !== auth.user.id) {
    return { ok: false as const, error: 'Not authorised.' }
  }
  return result
}
