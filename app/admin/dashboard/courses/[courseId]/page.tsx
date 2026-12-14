import { notFound, redirect } from 'next/navigation'
import { getAdminSession } from '@/app/actions/admin-context'
import { getCurrentUser } from '@/app/actions/auth-service'
import { isDeliveryRole } from '@/lib/admin/access-control'
import { findNavItem } from '@/lib/admin/nav'
import { hasPermission } from '@/lib/admin/permissions'
import { queryAssignableLecturers } from '@/lib/admin/data/lecturers'
import { queryAssignableMentors } from '@/lib/admin/data/mentors-registry'
import { normalizeCourseRow } from '@/lib/platform/courses'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { CourseEditWorkspace } from '@/components/admin/course-edit-workspace'
import type { CourseAdminRecord } from '@/components/admin/course-form'

export default async function AdminCourseEditPage({
  params,
}: {
  params: Promise<{ courseId: string }>
}) {
  const session = await getAdminSession()
  if (!session) {
    const user = await getCurrentUser()
    if (user && isDeliveryRole(user.role)) {
      redirect('/lecturer/dashboard')
    }
    redirect('/auth/login')
  }

  const navItem = findNavItem('courses')
  if (!navItem || !hasPermission(session.user.permissions, navItem.permission)) {
    notFound()
  }

  const { courseId } = await params
  if (!supabaseAdmin) {
    return (
      <CourseEditWorkspace
        courseId={courseId}
        initialCourse={null}
        initialError="Database not configured"
        lecturers={[]}
        mentors={[]}
      />
    )
  }

  const [{ data, error }, lecturerResult, mentorResult] = await Promise.all([
    supabaseAdmin.from('courses').select('*').eq('id', courseId).maybeSingle(),
    queryAssignableLecturers(),
    queryAssignableMentors(),
  ])

  if (error) {
    return (
      <CourseEditWorkspace
        courseId={courseId}
        initialCourse={null}
        initialError={error.message}
        lecturers={lecturerResult.lecturers}
        mentors={mentorResult.mentors}
      />
    )
  }

  if (!data) notFound()

  const normalized = normalizeCourseRow(data as Record<string, unknown> & { id: string; title: string })
  const initialCourse = {
    ...data,
    ...normalized,
    program: data.program ?? data.difficulty ?? '',
    program_type: normalized.program_type,
  } as CourseAdminRecord

  return (
    <CourseEditWorkspace
      courseId={courseId}
      initialCourse={initialCourse}
      lecturers={lecturerResult.lecturers}
      mentors={mentorResult.mentors}
    />
  )
}
