'use server'

import { getAdminSession } from '@/app/actions/admin-context'
import { PERMISSIONS, hasPermission } from '@/lib/admin/permissions'
import {
  getCourseApplication,
  listCourseApplicationsForStaff,
} from '@/lib/admissions/applications'
import { createApplicationEvidenceDownloadUrl } from '@/lib/admissions/evidence'
import type { CourseApplicationStatus } from '@/lib/admissions/constants'

/** Staff may view applications with applications:view OR learning:students (D-ADM-09). */
async function requireApplicationViewer() {
  const session = await getAdminSession()
  if (!session) throw new Error('Unauthorized')
  const canView =
    hasPermission(session.user.permissions, PERMISSIONS.APPLICATIONS_VIEW) ||
    hasPermission(session.user.permissions, PERMISSIONS.LEARNING_STUDENTS) ||
    hasPermission(session.user.permissions, PERMISSIONS.APPLICATIONS_APPROVE)
  if (!canView) throw new Error('Forbidden')
  return session
}

export async function listAdmissionApplicationsAction(options?: {
  courseId?: string
  status?: CourseApplicationStatus
}) {
  await requireApplicationViewer()
  return listCourseApplicationsForStaff(options)
}

export async function getAdmissionApplicationAction(applicationId: string) {
  await requireApplicationViewer()
  return getCourseApplication(applicationId)
}

export async function getAdmissionEvidenceDownloadUrlAction(evidenceId: string) {
  const session = await requireApplicationViewer()
  return createApplicationEvidenceDownloadUrl({
    evidenceId,
    userId: session.user.id,
    allowStaff: true,
  })
}
