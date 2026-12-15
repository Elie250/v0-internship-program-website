'use server'

import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { getCurrentUser } from '@/app/actions/auth-service'
import {
  formatAccessDate,
  getEnrollmentAccessState,
  isContentUnlocked,
  type EnrollmentAccessRow,
} from '@/lib/enrollment/access'
import {
  ENROLLMENT_STATUS_LABELS,
  ACCESS_STATE_LABELS,
  PENDING_ENROLLMENT_STATUSES,
  type AccessState,
} from '@/lib/enrollment/constants'
import { getEnrollEligibility, type EnrollEligibility } from '@/lib/enrollment/eligibility'
import { COHORT_FULL_MESSAGE, isCohortFull } from '@/lib/enrollment/seats'
import { withCurriculumCompletion } from '@/lib/enrollment/curriculum-complete'
import {
  CAREER_PROGRAM_TYPES,
  isFreeProgram,
  PROGRAM_TYPE_LABELS,
  STUDENT_TRACKS,
  type ProgramType,
  type StudentTrackId,
} from '@/lib/enrollment/program-types'
import { getPublishedCourses } from '@/lib/platform/queries'
import type { Course } from '@/types/platform'
import {
  buildStudentAnnouncementFeed,
  type StudentAnnouncementFeed,
} from '@/lib/learning/student-announcement-feed'
import { filterUnlockedLessons, isLessonUnlocked } from '@/lib/learning/drip-content'
import {
  queryLessonProgress,
  summarizeCourseProgress,
  type CourseProgressSummary,
} from '@/lib/learning/lesson-progress'
import { programmeReportHrefForEnrollment } from '@/lib/learning/course-report-access'
import { cataloguePriceLabel, listActivePackages, type CoursePricingPackageRow } from '@/lib/enrollment/packages'
import { queryPublishedCourseLessons } from '@/lib/learning/published-lessons'
import { listCourseModulesForStudent } from '@/lib/learning/course-modules'
import { listPublishedCourseOutcomesForStudent } from '@/lib/learning/curriculum-outcomes'
import type { StudentLessonBlock } from '@/lib/learning/lesson-blocks'

export type { EnrollEligibility } from '@/lib/enrollment/eligibility'
export type { CourseProgressSummary } from '@/lib/learning/lesson-progress'

export type StudentLesson = {
  id: string
  course_id: string
  title: string
  content_type: string
  content_url: string | null
  sort_order: number
  module_id?: string | null
  body?: StudentLessonBlock[]
  completed?: boolean
  locked?: boolean
  unlockLabel?: string | null
  unlock_at?: string | null
  unlock_after_content_id?: string | null
}

export type StudentCourseModule = {
  id: string
  title: string
  summary: string | null
  sortOrder: number
}

export type StudentCourseOutcome = {
  id: string
  scope: 'programme' | 'course'
  code: string | null
  statement: string
  sortOrder: number
}

export type StudentCourse = {
  enrollmentId: string
  id: string
  title: string
  description: string | null
  thumbnail: string | null
  duration: string | null
  difficulty: string | null
  accessState: AccessState
  accessStartsAt: string | null
  accessEndsAt: string | null
  accessLabel: string
  lessons: StudentLesson[]
  modules: StudentCourseModule[]
  outcomes: StudentCourseOutcome[]
  progress: CourseProgressSummary
  /** Set only when this enrollment's user_id is the signed-in student. */
  programmeReportHref: string | null
}

export type StudentEnrollmentItem = {
  id: string
  courseId: string
  courseTitle: string
  status: string
  statusLabel: string
  accessState: AccessState
  accessLabel: string
  amountDue: number
  createdAt: string
  accessStartsAt: string | null
  accessEndsAt: string | null
  rejectionReason: string | null
}

export type CatalogCourseItem = {
  id: string
  title: string
  description: string | null
  thumbnail: string | null
  difficulty: string | null
  duration: string | null
  pricing: number | null
  priceLabel: string
  categoryName: string | null
  programType: ProgramType
  programTypeLabel: string
  isFree: boolean
  scheduledAt: string | null
  location: string | null
  meetingLink: string | null
  action: 'enroll' | 'apply' | 'open' | 'pending' | 'disabled' | 'retry'
  actionLabel: string
  actionHref: string | null
  statusNote: string | null
  requiresAdmissionApplication?: boolean
}

export type StudentPortalData = {
  user: {
    firstName?: string
    lastName?: string
    email: string
    phone?: string | null
    profilePhotoUrl?: string | null
  }
  activeCourses: StudentCourse[]
  upcomingCourses: StudentCourse[]
  expiredCourses: StudentCourse[]
  pendingEnrollments: StudentEnrollmentItem[]
  rejectedEnrollments: StudentEnrollmentItem[]
  catalogCourses: CatalogCourseItem[]
  enrollEligibility: EnrollEligibility
  webinars: Array<{
    id: string
    title: string
    description: string | null
    scheduled_at: string | null
    meeting_link: string | null
    recording_url: string | null
    thumbnail_url: string | null
    is_paid: boolean
    price: number | null
    host_name: string | null
    host_role: string | null
  }>
  announcementFeed: StudentAnnouncementFeed
  /** @deprecated Use announcementFeed.all */
  announcements: Array<{
    id: string
    title: string
    message: string
    created_at: string
    creatorLabel?: string
  }>
}

type JoinedCourse = {
  id: string
  title: string
  description: string | null
  thumbnail: string | null
  duration: string | null
  difficulty: string | null
  program_type?: string | null
}

function normalizeJoinedCourse(course: JoinedCourse | JoinedCourse[] | null | undefined): JoinedCourse | null {
  if (!course) return null
  if (Array.isArray(course)) return course[0] ?? null
  return course
}

function accessLabelFor(state: AccessState, startsAt?: string | null, endsAt?: string | null): string {
  if (state === 'upcoming' && startsAt) return `Access opens ${formatAccessDate(startsAt)}`
  if (state === 'active' && endsAt) return `Access until ${formatAccessDate(endsAt)}`
  if (state === 'expired' && endsAt) return `Access ended ${formatAccessDate(endsAt)}`
  return ACCESS_STATE_LABELS[state]
}

function buildStudentCourse(
  row: {
    id: string
    course_id: string
    user_id?: string | null
    access_starts_at?: string | null
    access_ends_at?: string | null
    status: string
    course: JoinedCourse | JoinedCourse[] | null
  },
  lessons: StudentLesson[],
  progressRecords: { contentId: string; courseId: string; completed: boolean; completedAt: string | null; lastOpenedAt: string }[],
  sessionUserId: string,
  modulesByCourseId: Map<string, StudentCourseModule[]>,
  outcomesByCourseId: Map<string, StudentCourseOutcome[]>
): StudentCourse | null {
  const course = normalizeJoinedCourse(row.course)
  if (!course) return null

  const accessRow: EnrollmentAccessRow = {
    status: row.status,
    access_starts_at: row.access_starts_at,
    access_ends_at: row.access_ends_at,
  }
  const accessState = getEnrollmentAccessState(accessRow)
  const courseLessons = isContentUnlocked(accessRow)
    ? lessons.filter((l) => l.course_id === course.id)
    : []

  const courseProgressRecords = progressRecords.filter((p) => p.courseId === course.id)
  const completedSet = new Set(
    courseProgressRecords.filter((p) => p.completed).map((p) => p.contentId)
  )
  const publishedIds = new Set(courseLessons.map((lesson) => lesson.id))

  const lessonsWithDrip = courseLessons.map((lesson) => {
    const unlocked = isLessonUnlocked(lesson, completedSet, Date.now(), publishedIds)
    let unlockLabel: string | null = null
    if (!unlocked) {
      const unlockAt = lesson.unlock_at
      const afterId = lesson.unlock_after_content_id
      const publishedPrerequisite = afterId ? publishedIds.has(afterId) : false
      if (unlockAt && new Date(unlockAt).getTime() > Date.now()) {
        unlockLabel = `Unlocks ${formatAccessDate(unlockAt)}`
      } else if (publishedPrerequisite) {
        unlockLabel = 'Complete the previous lesson first'
      }
    }
    return {
      ...lesson,
      locked: !unlocked,
      unlockLabel,
    }
  })

  const accessibleLessons = filterUnlockedLessons(
    lessonsWithDrip,
    completedSet,
    Date.now(),
    publishedIds
  )

  const lessonsWithProgress = lessonsWithDrip.map((lesson) => ({
    ...lesson,
    completed: completedSet.has(lesson.id),
  }))
  const progress = summarizeCourseProgress(
    accessibleLessons.map((l) => l.id),
    courseProgressRecords
  )

  return {
    enrollmentId: row.id,
    id: course.id,
    title: course.title,
    description: course.description,
    thumbnail: course.thumbnail,
    duration: course.duration,
    difficulty: course.difficulty,
    accessState,
    accessStartsAt: row.access_starts_at ?? null,
    accessEndsAt: row.access_ends_at ?? null,
    accessLabel: accessLabelFor(accessState, row.access_starts_at, row.access_ends_at),
    programmeReportHref: programmeReportHrefForEnrollment(row.user_id, sessionUserId, course.id),
    lessons: lessonsWithProgress,
    modules: modulesByCourseId.get(course.id) ?? [],
    outcomes: outcomesByCourseId.get(course.id) ?? [],
    progress,
  }
}

function buildCatalogCourse(
  course: Course,
  enrollmentRows: Array<{
    course_id: string
    status: string
    access_starts_at?: string | null
    access_ends_at?: string | null
    program_type?: string | null
    curriculumComplete?: boolean
  }>,
  globalEligibility: EnrollEligibility,
  activePackages: ReturnType<typeof listActivePackages> = [],
  admittedCount = 0,
  requiresAdmissionApplication = false
): CatalogCourseItem {
  const row = enrollmentRows.find(
    (r) => r.course_id === course.id && !['cancelled'].includes(String(r.status))
  )
  const programType = course.program_type ?? 'training'
  const courseEligibility = getEnrollEligibility(
    enrollmentRows.map((r) => ({
      id: '',
      course_id: r.course_id,
      status: r.status,
      access_starts_at: r.access_starts_at,
      access_ends_at: r.access_ends_at,
      program_type: r.program_type ?? null,
      curriculumComplete: r.curriculumComplete,
    })),
    course.id,
    programType
  )

  const free = activePackages.length === 0 && isFreeProgram(course.pricing)
  const priceDisplay = cataloguePriceLabel({
    legacyPricing: course.pricing,
    activePackages,
  })

  const meta = {
    programType,
    programTypeLabel: PROGRAM_TYPE_LABELS[programType],
    isFree: free,
    scheduledAt: course.scheduled_at ?? null,
    location: course.location ?? null,
    meetingLink: course.meeting_link ?? null,
  }

  const base = {
    id: course.id,
    title: course.title,
    description: course.description,
    thumbnail: course.thumbnail,
    difficulty: course.difficulty,
    duration: course.duration,
    pricing: course.pricing,
    priceLabel: priceDisplay.label,
    categoryName: course.category?.name ?? null,
    ...meta,
  }

  if (row) {
    const status = String(row.status)
    if (PENDING_ENROLLMENT_STATUSES.includes(status as (typeof PENDING_ENROLLMENT_STATUSES)[number])) {
      return {
        ...base,
        action: 'pending',
        actionLabel: free ? 'Enrollment pending' : 'Payment under review',
        actionHref: null,
        statusNote: free
          ? 'Your enrollment is being processed.'
          : 'Waiting for admin to verify your MoMo receipt.',
      }
    }
    if (status === 'payment_rejected') {
      return {
        ...base,
        action:
          courseEligibility.canEnroll && !isCohortFull(course.max_seats, admittedCount)
            ? 'retry'
            : 'disabled',
        actionLabel:
          courseEligibility.canEnroll && !isCohortFull(course.max_seats, admittedCount)
            ? free
              ? 'Try again'
              : 'Resubmit payment'
            : 'Unavailable',
        actionHref:
          courseEligibility.canEnroll && !isCohortFull(course.max_seats, admittedCount)
            ? `/student/courses/${course.id}/enroll`
            : null,
        statusNote:
          courseEligibility.canEnroll && isCohortFull(course.max_seats, admittedCount)
            ? COHORT_FULL_MESSAGE
            : courseEligibility.canEnroll
              ? free
                ? 'Previous enrollment could not be completed — you can try again.'
                : 'Previous payment was not verified — you can submit again.'
              : (courseEligibility.reason ?? globalEligibility.reason),
      }
    }
    if (status === 'admitted') {
      const accessState = getEnrollmentAccessState({
        status,
        access_starts_at: row.access_starts_at,
        access_ends_at: row.access_ends_at,
      })
      if (accessState === 'active') {
        return {
          ...base,
          action: 'open',
          actionLabel: programType === 'webinar' && course.meeting_link ? 'Join program' : 'Open course',
          actionHref: `/student/courses/${course.id}`,
          statusNote: accessLabelFor(accessState, row.access_starts_at, row.access_ends_at),
        }
      }
      if (accessState === 'upcoming') {
        return {
          ...base,
          action: 'disabled',
          actionLabel: 'Starts soon',
          actionHref: null,
          statusNote: accessLabelFor(accessState, row.access_starts_at, row.access_ends_at),
        }
      }
    }
  }

  const canEnroll = courseEligibility.canEnroll
  const cohortFull = isCohortFull(course.max_seats, admittedCount)
  const openForEnroll = canEnroll && !cohortFull

  if (openForEnroll && requiresAdmissionApplication) {
    return {
      ...base,
      action: 'apply',
      actionLabel: 'Apply for admission',
      actionHref: `/student/courses/${course.id}/apply`,
      statusNote:
        'This programme requires a learning-journey application before payment or enrolment.',
      requiresAdmissionApplication: true,
    }
  }

  return {
    ...base,
    action: openForEnroll ? 'enroll' : 'disabled',
    actionLabel: openForEnroll ? (free ? 'Enroll free' : 'Enroll & pay') : 'Unavailable',
    actionHref: openForEnroll ? `/student/courses/${course.id}/enroll` : null,
    statusNote: openForEnroll
      ? free
        ? 'Free programme — instant access after you enroll.'
        : null
      : cohortFull
        ? COHORT_FULL_MESSAGE
        : (courseEligibility.reason ?? globalEligibility.reason),
    requiresAdmissionApplication,
  }
}

export async function getStudentPortalData(options?: {
  catalogTrack?: StudentTrackId
  catalogProgramType?: ProgramType
}): Promise<
  { success: true; data: StudentPortalData } | { success: false; error: string }
> {
  const user = await getCurrentUser()
  if (!user?.email || !user?.id) {
    return { success: false, error: 'Please log in to access your learning portal.' }
  }

  if (!supabaseAdmin) {
    return { success: false, error: 'Learning portal is temporarily unavailable.' }
  }

  const email = String(user.email).trim()
  const userId = String(user.id)

  const { data: byUserId, error: byUserError } = await supabaseAdmin
    .from('course_enrollments')
    .select(
      'id, user_id, status, amount_due, created_at, course_id, access_starts_at, access_ends_at, course:courses(id, title, description, thumbnail, duration, difficulty, program_type)'
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  const { data: byEmailOnly, error: byEmailError } = await supabaseAdmin
    .from('course_enrollments')
    .select(
      'id, user_id, status, amount_due, created_at, course_id, access_starts_at, access_ends_at, course:courses(id, title, description, thumbnail, duration, difficulty, program_type)'
    )
    .ilike('applicant_email', email)
    .is('user_id', null)
    .order('created_at', { ascending: false })

  if (byUserError || byEmailError) {
    return { success: false, error: byUserError?.message ?? byEmailError?.message ?? 'Failed to load enrollments' }
  }

  const seen = new Set<string>()
  const rows = [...(byUserId ?? []), ...(byEmailOnly ?? [])].filter((row) => {
    if (seen.has(row.id)) return false
    seen.add(row.id)
    return true
  })

  const pendingRows = rows.filter((r) =>
    PENDING_ENROLLMENT_STATUSES.includes(String(r.status) as (typeof PENDING_ENROLLMENT_STATUSES)[number])
  )
  const rejectedRows = rows.filter((r) => r.status === 'payment_rejected')

  const admittedRows = rows.filter((r) => r.status === 'admitted')
  const activeAdmittedIds = admittedRows
    .filter((r) =>
      isContentUnlocked({
        status: r.status,
        access_starts_at: r.access_starts_at,
        access_ends_at: r.access_ends_at,
      })
    )
    .map((r) => r.course_id)
    .filter(Boolean)

  let lessons: StudentLesson[] = []
  if (activeAdmittedIds.length) {
    try {
      const published = await queryPublishedCourseLessons(activeAdmittedIds)
      lessons = published.map((row) => ({
        id: row.id,
        course_id: row.course_id,
        title: row.title,
        content_type: row.content_type,
        content_url: row.content_url,
        sort_order: row.sort_order,
        module_id: row.module_id ?? null,
        body: row.body,
        unlock_at: row.unlock_at ?? null,
        unlock_after_content_id: row.unlock_after_content_id ?? null,
      }))
    } catch {
      lessons = []
    }
  }

  let progressRecords: Awaited<ReturnType<typeof queryLessonProgress>>['records'] = []
  if (activeAdmittedIds.length) {
    try {
      const progressResult = await queryLessonProgress(userId, activeAdmittedIds)
      progressRecords = progressResult.records
    } catch {
      progressRecords = []
    }
  }

  const modulesByCourseId = new Map<string, StudentCourseModule[]>()
  const outcomesByCourseId = new Map<string, StudentCourseOutcome[]>()
  const uniqueCourseIds = [...new Set(admittedRows.map((row) => String(row.course_id)).filter(Boolean))]
  await Promise.all(
    uniqueCourseIds.map(async (cid) => {
      const [mods, outs] = await Promise.all([
        listCourseModulesForStudent(cid),
        listPublishedCourseOutcomesForStudent(cid),
      ])
      modulesByCourseId.set(
        cid,
        mods.map((m) => ({
          id: m.id,
          title: m.title,
          summary: m.summary,
          sortOrder: m.sortOrder,
        }))
      )
      outcomesByCourseId.set(
        cid,
        outs
          .filter((o) => o.scope === 'programme' || o.scope === 'course')
          .map((o) => ({
            id: o.id,
            scope: o.scope as 'programme' | 'course',
            code: o.code,
            statement: o.statement,
            sortOrder: o.sortOrder,
          }))
      )
    })
  )

  const allCourses = admittedRows
    .map((row) =>
      buildStudentCourse(
        row as Parameters<typeof buildStudentCourse>[0],
        lessons,
        progressRecords,
        userId,
        modulesByCourseId,
        outcomesByCourseId
      )
    )
    .filter((c): c is StudentCourse => c !== null)

  const activeCourses = allCourses.filter((c) => c.accessState === 'active')
  const upcomingCourses = allCourses.filter((c) => c.accessState === 'upcoming')
  const expiredCourses = allCourses.filter((c) => c.accessState === 'expired')

  let webinars: StudentPortalData['webinars'] = []
  const hasAnyAdmitted = activeCourses.length > 0 || upcomingCourses.length > 0
  if (hasAnyAdmitted) {
    const first = await supabaseAdmin
      .from('webinars')
      .select(
        'id, title, description, scheduled_at, meeting_link, recording_url, thumbnail_url, is_paid, price, host_name, host_role'
      )
      .eq('status', 'published')
      .order('scheduled_at', { ascending: true })
    let rows = (first.data ?? []) as Record<string, unknown>[]
    if (first.error) {
      const fallback = await supabaseAdmin
        .from('webinars')
        .select(
          'id, title, description, scheduled_at, meeting_link, recording_url, is_paid, price, host_name, host_role'
        )
        .eq('status', 'published')
        .order('scheduled_at', { ascending: true })
      rows = (fallback.data ?? []) as Record<string, unknown>[]
    }
    webinars = rows.map((w) => ({
      id: String(w.id),
      title: String(w.title ?? ''),
      description: (w.description as string | null) ?? null,
      scheduled_at: (w.scheduled_at as string | null) ?? null,
      meeting_link: (w.meeting_link as string | null) ?? null,
      recording_url: (w.recording_url as string | null) ?? null,
      thumbnail_url: (w.thumbnail_url as string | null) ?? null,
      is_paid: Boolean(w.is_paid),
      price: w.price != null ? Number(w.price) : null,
      host_name: (w.host_name as string | null) ?? null,
      host_role: (w.host_role as string | null) ?? null,
    }))
  }

  const admittedCourseIds = [
    ...new Set(admittedRows.map((r) => r.course_id).filter(Boolean) as string[]),
  ]
  const courseTitleById = new Map<string, string>()
  for (const row of admittedRows) {
    const title = normalizeJoinedCourse(row.course as JoinedCourse | JoinedCourse[] | null)?.title
    if (row.course_id && title) courseTitleById.set(row.course_id, title)
  }

  const announcementFeed = await buildStudentAnnouncementFeed({
    admittedCourseIds,
    courseTitleById,
    includeWebinars: hasAnyAdmitted,
  })

  const mapEnrollmentItem = (row: (typeof rows)[0]): StudentEnrollmentItem => {
    const accessRow: EnrollmentAccessRow = {
      status: row.status,
      access_starts_at: row.access_starts_at,
      access_ends_at: row.access_ends_at,
    }
    const accessState = getEnrollmentAccessState(accessRow)
    return {
      id: row.id,
      courseId: row.course_id,
      courseTitle: normalizeJoinedCourse(row.course as JoinedCourse | JoinedCourse[] | null)?.title ?? 'Course',
      status: row.status,
      statusLabel: ENROLLMENT_STATUS_LABELS[row.status] ?? row.status,
      accessState,
      accessLabel: accessLabelFor(accessState, row.access_starts_at, row.access_ends_at),
      amountDue: Number(row.amount_due ?? 0),
      createdAt: row.created_at,
      accessStartsAt: row.access_starts_at ?? null,
      accessEndsAt: row.access_ends_at ?? null,
      rejectionReason: (row as { rejection_reason?: string | null }).rejection_reason ?? null,
    }
  }

  let phone: string | null = null
  let profilePhotoUrl: string | null = null
  const { data: userRow } = await supabaseAdmin
    .from('users')
    .select('phone, profile_photo_url')
    .eq('id', userId)
    .maybeSingle()
  phone = userRow?.phone ?? null
  profilePhotoUrl = userRow?.profile_photo_url ?? null

  const enrollmentRows = await withCurriculumCompletion(
    userId,
    rows.map((r) => ({
      id: r.id,
      course_id: r.course_id,
      status: String(r.status),
      access_starts_at: r.access_starts_at,
      access_ends_at: r.access_ends_at,
      program_type:
        normalizeJoinedCourse(r.course as JoinedCourse | JoinedCourse[] | null)?.program_type ?? null,
    }))
  )
  const enrollEligibility = getEnrollEligibility(enrollmentRows)
  const published = await getPublishedCourses(undefined, {
    programTypes: options?.catalogProgramType
      ? [options.catalogProgramType]
      : options?.catalogTrack
        ? STUDENT_TRACKS.find((t) => t.id === options.catalogTrack)?.types
        : undefined,
  })
  const packageRowsByCourse = new Map<string, CoursePricingPackageRow[]>()
  if (published.length > 0 && supabaseAdmin) {
    const { data: packageRows, error: packageError } = await supabaseAdmin
      .from('course_pricing_packages')
      .select(
        'id, course_id, name, description, benefits, currency, list_price, discount_amount, final_price, is_active, sort_order'
      )
      .in(
        'course_id',
        published.map((course) => course.id)
      )
      .eq('is_active', true)
    if (!packageError) {
      for (const row of (packageRows ?? []) as unknown as CoursePricingPackageRow[]) {
        const key = String(row.course_id)
        packageRowsByCourse.set(key, [...(packageRowsByCourse.get(key) ?? []), row])
      }
    }
  }

  const admittedCountByCourse = new Map<string, number>()
  if (published.length > 0 && supabaseAdmin) {
    const { data: admittedRows } = await supabaseAdmin
      .from('course_enrollments')
      .select('course_id')
      .eq('status', 'admitted')
      .in(
        'course_id',
        published.map((course) => course.id)
      )
    for (const row of admittedRows ?? []) {
      const courseId = String(row.course_id)
      admittedCountByCourse.set(courseId, (admittedCountByCourse.get(courseId) ?? 0) + 1)
    }
  }

  const { listPublishedAdmissionProfileCourseIds } = await import('@/lib/admissions/profiles')
  const admissionGatedCourseIds = await listPublishedAdmissionProfileCourseIds(
    published.map((course) => course.id)
  )

  const catalogCourses = published.map((c) =>
    buildCatalogCourse(
      c,
      enrollmentRows,
      enrollEligibility,
      listActivePackages(packageRowsByCourse.get(c.id) ?? []),
      admittedCountByCourse.get(c.id) ?? 0,
      admissionGatedCourseIds.has(c.id)
    )
  )

  return {
    success: true,
    data: {
      user: {
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone,
        profilePhotoUrl,
      },
      activeCourses,
      upcomingCourses,
      expiredCourses,
      pendingEnrollments: pendingRows.map(mapEnrollmentItem),
      rejectedEnrollments: rejectedRows.map(mapEnrollmentItem),
      catalogCourses,
      enrollEligibility,
      webinars,
      announcementFeed,
      announcements: announcementFeed.all.map((a) => ({
        id: a.id,
        title: a.title,
        message: a.message,
        created_at: a.created_at,
        creatorLabel: a.creatorLabel,
      })),
    },
  }
}

export async function getStudentCourse(courseId: string) {
  const portal = await getStudentPortalData()
  if (!portal.success) return portal
  const course = portal.data.activeCourses.find((c) => c.id === courseId)
  if (!course) {
    const upcoming = portal.data.upcomingCourses.find((c) => c.id === courseId)
    if (upcoming) {
      return {
        success: false as const,
        error: `This course opens on ${formatAccessDate(upcoming.accessStartsAt)}. Check back then.`,
      }
    }
    return { success: false as const, error: 'Course not available. Payment must be approved first.' }
  }
  return { success: true as const, data: course, user: portal.data.user }
}
