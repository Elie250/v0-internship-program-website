'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { CourseThumb } from '@/components/student/course-thumb'
import { useRouter, useSearchParams } from 'next/navigation'
import { getStudentPortalData, type StudentPortalData } from '@/app/actions/student-learning'
import { StudentPortalShell } from '@/components/student/student-portal-shell'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import {
  BookOpen,
  Calculator,
  Clock,
  ExternalLink,
  PlayCircle,
  Video,
} from 'lucide-react'
import { normalizeCourseCardDescription } from '@/lib/learning/course-card-text'
import { COMPANY } from '@/lib/company/constants'
import { formatPlatformDateTime } from '@/lib/platform/rwanda-datetime'
import { AccessCountdown } from '@/components/student/access-countdown'
import { StudentBrowseCourses } from '@/components/student/student-browse-courses'
import { StudentAnnouncementsPanel } from '@/components/student/student-announcements-panel'
import { StudentGradesPanel } from '@/components/student/student-grades-panel'
import { NotificationBadge } from '@/components/ui/notification-badge'
import type { StudentCourse } from '@/app/actions/student-learning'

function resumeLessonTitle(course: StudentCourse) {
  const resumeId = course.progress.resumeContentId
  return course.lessons.find((lesson) => lesson.id === resumeId)?.title ?? course.lessons[0]?.title ?? null
}

function remainingLessonCount(course: StudentCourse) {
  return Math.max(0, course.progress.totalLessons - course.progress.completedCount)
}

function continueCourseLabel(course: StudentCourse) {
  const nextTitle = resumeLessonTitle(course)
  if (!course.lessons.length) return 'View course'
  if (course.progress.percent >= 100) return 'Review course'
  if (course.progress.percent > 0 && nextTitle) return `Continue: ${nextTitle}`
  if (nextTitle) return `Start: ${nextTitle}`
  return 'Open course'
}

export default function StudentDashboardInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const tab = searchParams.get('tab') ?? 'courses'
  const [portal, setPortal] = useState<StudentPortalData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    const timeout = window.setTimeout(() => {
      if (cancelled) return
      setError('My learning is taking too long to load. Refresh the page and try again.')
      setLoading(false)
    }, 45000)

    getStudentPortalData()
      .then((result) => {
        if (cancelled) return
        if (!result.success) {
          if (result.error.includes('log in')) {
            router.push('/auth/login')
            return
          }
          setError(result.error)
        } else {
          setPortal(result.data)
        }
        setLoading(false)
      })
      .catch(() => {
        if (cancelled) return
        setError('My learning could not load. Refresh the page and try again.')
        setLoading(false)
      })
      .finally(() => {
        window.clearTimeout(timeout)
      })

    return () => {
      cancelled = true
      window.clearTimeout(timeout)
    }
  }, [router])

  if (loading) {
    return (
      <StudentPortalShell userName="Learner">
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-2">
          <p className="text-lg font-semibold text-slate-900">Opening My learning</p>
          <p className="text-sm text-slate-600">Loading your programmes and progress…</p>
        </div>
      </StudentPortalShell>
    )
  }

  if (error || !portal) {
    return (
      <StudentPortalShell userName="Learner">
        <div className="max-w-lg mx-auto rounded-xl border border-slate-200 bg-white p-6 text-center space-y-3">
          <h1 className="text-xl font-bold text-slate-900">My learning could not load</h1>
          <p className="text-sm text-slate-600">{error || 'Sign in again, then reopen My learning.'}</p>
          <Link href="/auth/login"><Button className="bg-[var(--brand-navy)] text-white">Log in</Button></Link>
        </div>
      </StudentPortalShell>
    )
  }

  const userName = [portal.user.firstName, portal.user.lastName].filter(Boolean).join(' ') || portal.user.email
  const totalLessons = portal.activeCourses.reduce((n, c) => n + c.lessons.length, 0)
  const completedLessons = portal.activeCourses.reduce((n, c) => n + c.progress.completedCount, 0)

  const notificationItems = [
    ...portal.pendingEnrollments.map((p) => ({
      id: `pending-${p.id}`,
      title: p.courseTitle,
      detail: `${p.statusLabel} — unlocks after MoMo verification`,
      href: '/payment-instructions',
      count: 1,
    })),
    ...portal.rejectedEnrollments.map((p) => ({
      id: `rejected-${p.id}`,
      title: p.courseTitle,
      detail: p.rejectionReason ? `Not verified — ${p.rejectionReason}` : 'Payment not verified — resubmit',
      href: `/student/courses/${p.courseId}/enroll`,
      count: 1,
    })),
    ...portal.upcomingCourses.map((c) => ({
      id: `upcoming-${c.enrollmentId}`,
      title: c.title,
      detail: c.programmeReportHref
        ? c.accessStartsAt
          ? `Programme report · access opens ${new Date(c.accessStartsAt).toLocaleString()}`
          : 'Programme report · access starts soon'
        : c.accessStartsAt
          ? `Access opens ${new Date(c.accessStartsAt).toLocaleString()}`
          : 'Access starts soon',
      href: c.programmeReportHref,
      count: 0,
      countdown: c.accessStartsAt,
    })),
  ]
  const actionCount = portal.pendingEnrollments.length + portal.rejectedEnrollments.length

  return (
    <StudentPortalShell userName={userName}>
      {notificationItems.length > 0 ? (
        <Card className="mb-6 border-slate-200 bg-white shadow-sm overflow-hidden">
          <CardContent className="p-0">
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-100">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                Programme status
              </p>
              {actionCount > 0 ? <NotificationBadge count={actionCount} size="sm" /> : null}
            </div>
            <div className="divide-y divide-slate-100">
              {notificationItems.map((item) => {
                const body = (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-950 truncate">{item.title}</p>
                      <p className="text-xs text-slate-600 mt-0.5 flex flex-wrap items-center gap-2">
                        <span>{item.detail}</span>
                        {'countdown' in item && item.countdown ? (
                          <>
                            <Clock className="h-3 w-3" />
                            <AccessCountdown targetIso={item.countdown as string} />
                          </>
                        ) : null}
                      </p>
                    </div>
                    {item.count > 0 ? <NotificationBadge count={item.count} size="sm" /> : null}
                  </>
                )
                const rowClass = 'flex items-center justify-between gap-3 px-4 py-3'
                return item.href ? (
                  <Link key={item.id} href={item.href} className={`${rowClass} hover:bg-slate-50 no-underline`}>
                    {body}
                  </Link>
                ) : (
                  <div key={item.id} className={rowClass}>
                    {body}
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {tab === 'browse' ? (
        <StudentBrowseCourses
          courses={portal.catalogCourses}
          enrollEligibility={portal.enrollEligibility}
        />
      ) : tab === 'webinars' ? (
        <WebinarsTab webinars={portal.webinars} locked={portal.activeCourses.length === 0} />
      ) : tab === 'announcements' ? (
        <StudentAnnouncementsPanel feed={portal.announcementFeed} />
      ) : tab === 'grades' ? (
        <StudentGradesPanel />
      ) : (
        <CoursesTab
          courses={portal.activeCourses}
          upcoming={portal.upcomingCourses}
          expired={portal.expiredCourses}
          totalLessons={totalLessons}
          completedLessons={completedLessons}
        />
      )}
    </StudentPortalShell>
  )
}

function CoursesTab({
  courses,
  upcoming,
  expired,
  totalLessons,
  completedLessons,
}: {
  courses: StudentPortalData['activeCourses']
  upcoming: StudentPortalData['upcomingCourses']
  expired: StudentPortalData['expiredCourses']
  totalLessons: number
  completedLessons: number
}) {
  if (courses.length === 0 && upcoming.length === 0) {
    return (
      <div className="max-w-2xl mx-auto text-center space-y-4 py-12">
        <BookOpen className="h-12 w-12 mx-auto text-slate-400" />
        <h1 className="text-2xl font-bold text-[var(--brand-navy)]">Your learning library</h1>
        <p className="text-slate-600">
          Browse programmes, enroll with your account, pay via MTN MoMo, and upload your receipt. Once{' '}
          {COMPANY.brandName} approves payment, your courses appear here.
        </p>
        <Link href="/student/courses?track=training">
          <Button className="bg-[var(--brand-navy)] text-white hover:bg-[var(--brand-navy)]/90">
            Browse programmes & enroll
          </Button>
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-slate-900">My courses</h2>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-slate-200">
          <CardContent className="pt-4">
            <p className="text-sm text-slate-600">Active courses</p>
            <p className="text-3xl font-bold text-[var(--brand-navy)]">{courses.length}</p>
          </CardContent>
        </Card>
        <Card className="border-slate-200">
          <CardContent className="pt-4">
            <p className="text-sm text-slate-600">Lessons completed</p>
            <p className="text-3xl font-bold text-[var(--brand-navy)]">
              {completedLessons}
              <span className="text-lg text-slate-500 font-normal"> / {totalLessons}</span>
            </p>
          </CardContent>
        </Card>
        <Card className="border-slate-200">
          <CardContent className="pt-4">
            <p className="text-sm text-slate-600">Webinars</p>
            <p className="text-3xl font-bold text-[var(--brand-navy)]">
              {courses.length ? 'Unlocked' : 'Locked'}
            </p>
          </CardContent>
        </Card>
        <Link href="/student/tools" className="no-underline hover:no-underline">
          <Card className="border-slate-200 h-full hover:border-[var(--brand-navy)]/40 hover:shadow-sm transition-shadow">
            <CardContent className="pt-4">
              <p className="text-sm text-slate-600 flex items-center gap-1.5">
                <Calculator className="h-4 w-4" />
                Engineering tools
              </p>
              <p className="text-sm font-semibold text-[var(--brand-navy)] mt-2">
                Calculators &amp; helpers →
              </p>
            </CardContent>
          </Card>
        </Link>
      </div>

      <h3 className="text-lg font-semibold text-slate-900">Continue learning</h3>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
        {courses.map((course) => (
          <Card key={course.id} className="overflow-hidden hover:shadow-md transition-shadow">
            <CourseThumb src={course.thumbnail} title={course.title} className="h-36" />
            <CardHeader className="pb-2">
              <Badge className="w-fit mb-2 border-transparent bg-[var(--brand-teal)]/15 text-[var(--brand-teal)]">
                Active
              </Badge>
              <CardTitle className="text-lg leading-snug text-slate-900">{course.title}</CardTitle>
              <p className="text-xs text-slate-600">{course.accessLabel}</p>
              {course.difficulty ? (
                <p className="text-xs text-slate-500">{course.difficulty}</p>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="course-card-description text-sm text-slate-600 line-clamp-2">
                {normalizeCourseCardDescription(course.description)}
              </p>
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>
                    {course.progress.completedCount}/{course.progress.totalLessons} lessons
                  </span>
                  {course.duration ? (
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {course.duration}
                    </span>
                  ) : null}
                </div>
                <Progress value={course.progress.percent} className="h-1.5" />
                {resumeLessonTitle(course) ? (
                  <p className="text-xs text-slate-700">
                    Next: {resumeLessonTitle(course)}
                    {remainingLessonCount(course) > 0
                      ? ` · ${remainingLessonCount(course)} left`
                      : ''}
                  </p>
                ) : null}
              </div>
              <Link href={`/student/courses/${course.id}`}>
                <Button className="w-full bg-[var(--brand-navy)] text-white hover:bg-[var(--brand-navy)]/90">
                  <PlayCircle className="h-4 w-4 mr-2" />
                  {continueCourseLabel(course)}
                </Button>
              </Link>
              {course.programmeReportHref ? (
                <Link href={course.programmeReportHref} className="block text-center text-sm font-medium text-[var(--brand-navy)]">
                  Programme report
                </Link>
              ) : null}
            </CardContent>
          </Card>
        ))}
      </div>

      {expired.length > 0 ? (
        <div className="mt-10 space-y-3">
          <h2 className="text-lg font-bold text-slate-700">Past courses</h2>
          <div className="grid md:grid-cols-2 gap-4">
            {expired.map((course) => (
              <Card key={course.enrollmentId} className="opacity-75">
                <CardHeader className="pb-2">
                  <Badge variant="outline" className="w-fit mb-2">Expired</Badge>
                  <CardTitle className="text-base">{course.title}</CardTitle>
                  <p className="text-xs text-slate-600">{course.accessLabel}</p>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                  {course.programmeReportHref ? (
                    <Link href={course.programmeReportHref}>
                      <Button size="sm" variant="outline">Programme report</Button>
                    </Link>
                  ) : null}
                  <Link href="/contact">
                    <Button size="sm" variant="outline">Contact us to renew</Button>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function WebinarsTab({
  webinars,
  locked,
}: {
  webinars: StudentPortalData['webinars']
  locked: boolean
}) {
  if (locked) {
    return (
      <Card className="max-w-xl mx-auto mt-8">
        <CardContent className="pt-8 text-center space-y-3">
          <Video className="h-10 w-10 mx-auto text-slate-500" />
          <p className="font-medium text-slate-900">Webinars locked</p>
          <p className="text-sm text-slate-600">
            Webinars and live sessions unlock after your course payment is approved.
          </p>
          <Link href="/student/courses?track=training"><Button variant="outline">Browse programmes</Button></Link>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-slate-900">Webinars & live sessions</h2>
      {webinars.length === 0 ? (
        <Card><CardContent className="py-8 text-center text-slate-600">No webinars scheduled yet.</CardContent></Card>
      ) : (
        webinars.map((w) => (
          <Card key={w.id} className="overflow-hidden">
            {w.thumbnail_url ? (
              <div className="relative h-40 w-full">
                <Image src={w.thumbnail_url} alt="" fill className="object-cover" unoptimized />
              </div>
            ) : null}
            <CardHeader>
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-xs font-semibold px-2 py-0.5 rounded ${w.is_paid ? 'bg-blue-100 text-blue-800' : 'bg-green-100 text-green-800'}`}>
                  {w.is_paid ? `Paid · ${Number(w.price ?? 0).toLocaleString()} RWF` : 'Free'}
                </span>
                {w.host_name ? (
                  <span className="text-xs text-slate-600">Host: {w.host_name}</span>
                ) : null}
              </div>
              <CardTitle className="text-lg">{w.title}</CardTitle>
              {w.scheduled_at ? (
                <p className="text-sm text-slate-600">
                  {formatPlatformDateTime(w.scheduled_at)}
                </p>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-slate-600">{w.description}</p>
              <div className="flex flex-wrap gap-2">
                {w.meeting_link ? (
                  <Button asChild size="sm" className="bg-[var(--brand-navy)] text-white">
                    <a href={w.meeting_link} target="_blank" rel="noopener noreferrer">
                      Join live <ExternalLink className="h-3 w-3 ml-1" />
                    </a>
                  </Button>
                ) : null}
                {w.recording_url ? (
                  <Button asChild size="sm" variant="outline">
                    <a href={w.recording_url} target="_blank" rel="noopener noreferrer">
                      Watch recording
                    </a>
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  )
}
