'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { getStudentCourse, type StudentCourse, type StudentLesson } from '@/app/actions/student-learning'
import { groupLessonsByModule } from '@/lib/learning/course-modules'
import { StudentPortalShell } from '@/components/student/student-portal-shell'
import { CourseClassroomFeed } from '@/components/student/course-classroom-feed'
import { CourseQuizPanel } from '@/components/student/course-quiz-panel'
import { CoursePracticalPanel } from '@/components/student/course-practical-panel'
import { CourseLabPanel } from '@/components/student/course-lab-panel'
import { CourseQAPanel } from '@/components/student/course-qa-panel'
import { CertificateStatusBanner } from '@/components/student/certificate-status-banner'
import { LessonViewer } from '@/components/student/lesson-viewer'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Link2,
  Lock,
  PlayCircle,
  Radio,
  Download,
} from 'lucide-react'

async function saveLessonProgress(input: {
  courseId: string
  contentId: string
  enrollmentId: string
  completed?: boolean
  heartbeat?: boolean
  watchPercent?: number
  elapsedSeconds?: number
}) {
  const res = await fetch('/api/student/lesson-progress', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(input),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Failed to save progress')
}

function classroomBlockedCopy(error: string) {
  if (error.includes('Payment must be approved')) {
    return {
      title: 'This classroom is not open yet',
      detail:
        'If you already paid, wait for payment approval. You can check the latest status on My learning.',
    }
  }
  if (error.includes('opens on')) {
    return {
      title: 'This classroom opens later',
      detail: error,
    }
  }
  return {
    title: 'This classroom is not available',
    detail: error || 'Return to My learning and open the course from there.',
  }
}

function ClassroomLessonList({
  course,
  activeLessonId,
  onSelect,
}: {
  course: StudentCourse
  activeLessonId: string | null
  onSelect: (lessonId: string) => void
}) {
  const lessonGroups = groupLessonsByModule(
    (course.modules ?? []).map((m) => ({
      id: m.id,
      title: m.title,
      sortOrder: m.sortOrder,
    })),
    course.lessons
  )

  const lessonIcon = (type: string, done: boolean) => {
    if (done) return CheckCircle2
    if (type === 'video') return PlayCircle
    if (type === 'webinar') return Radio
    if (type === 'pdf' || type === 'interactive') return FileText
    if (type === 'download') return Download
    return Link2
  }

  return (
    <aside className="bg-white rounded-xl border border-slate-200 overflow-hidden h-fit lg:sticky lg:top-4 shadow-sm">
      <div className="text-on-dark p-4 border-b bg-[var(--brand-navy)]">
        <p className="font-semibold leading-snug text-white">Course content</p>
        <p className="text-xs text-white/90 mt-1">{course.lessons.length} lessons</p>
      </div>
      <ul className="divide-y divide-slate-100 max-h-[60vh] overflow-y-auto">
        {course.lessons.length === 0 ? (
          <li className="p-4 text-sm text-slate-600">
            No lessons uploaded yet. Your instructor is preparing materials.
          </li>
        ) : (
          lessonGroups.map((group) => (
            <li key={group.moduleId ?? 'ungrouped'} className="list-none">
              <div className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 bg-slate-50">
                {group.title}
              </div>
              <ul className="divide-y divide-slate-100">
                {group.lessons.map((lesson) => {
                  const flatIndex = course.lessons.findIndex((row) => row.id === lesson.id)
                  const Icon = lesson.locked
                    ? Lock
                    : lessonIcon(lesson.content_type, Boolean(lesson.completed))
                  return (
                    <li key={lesson.id}>
                      <button
                        type="button"
                        disabled={lesson.locked}
                        onClick={() => !lesson.locked && onSelect(lesson.id)}
                        className={cn(
                          'w-full text-left px-4 py-3 flex items-start gap-3 text-sm transition',
                          lesson.locked && 'opacity-60 cursor-not-allowed',
                          !lesson.locked && 'hover:bg-slate-50',
                          activeLessonId === lesson.id &&
                            !lesson.locked &&
                            'bg-slate-100 border-l-2 border-l-[var(--brand-navy)]',
                          lesson.completed && !lesson.locked && 'bg-green-50/50'
                        )}
                      >
                        <span className="text-slate-500 text-xs mt-0.5 w-4">
                          {flatIndex >= 0 ? flatIndex + 1 : '·'}
                        </span>
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0 mt-0.5',
                            lesson.locked
                              ? 'text-slate-400'
                              : lesson.completed
                                ? 'text-green-700'
                                : 'text-[var(--brand-navy)]'
                          )}
                        />
                        <span className="min-w-0">
                          <span className="text-slate-900 font-medium block">{lesson.title}</span>
                          {lesson.locked && lesson.unlockLabel ? (
                            <span className="text-[10px] text-amber-800 block mt-0.5">
                              {lesson.unlockLabel}
                            </span>
                          ) : null}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </li>
          ))
        )}
      </ul>
    </aside>
  )
}

export default function StudentCoursePage() {
  const params = useParams()
  const router = useRouter()
  const courseId = String(params.courseId)
  const [course, setCourse] = useState<StudentCourse | null>(null)
  const [userName, setUserName] = useState('')
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [progressSaving, setProgressSaving] = useState(false)
  const [progressError, setProgressError] = useState('')

  const loadCourse = useCallback(async () => {
    try {
      const result = await getStudentCourse(courseId)
      if (!result.success) {
        if (result.error.includes('log in')) {
          router.push('/auth/login')
          return
        }
        setError(result.error)
        setCourse(null)
      } else {
        setError('')
        setCourse(result.data)
        setUserName(
          [result.user.firstName, result.user.lastName].filter(Boolean).join(' ') ||
            result.user.email
        )
        setActiveLessonId((current) => {
          const unlocked = result.data.lessons.filter((l) => !l.locked)
          if (current && unlocked.some((l) => l.id === current)) return current
          return (
            result.data.progress.resumeContentId &&
            unlocked.some((l) => l.id === result.data.progress.resumeContentId)
              ? result.data.progress.resumeContentId
              : unlocked[0]?.id ?? null
          )
        })
      }
    } catch {
      setError('This classroom could not load. Refresh the page or return to My learning.')
      setCourse(null)
    } finally {
      setLoading(false)
    }
  }, [courseId, router])

  useEffect(() => {
    let cancelled = false
    const timeout = window.setTimeout(() => {
      if (cancelled) return
      setError('This classroom is taking too long to load. Refresh the page or return to My learning.')
      setLoading(false)
    }, 45000)

    void (async () => {
      await loadCourse()
      if (!cancelled) window.clearTimeout(timeout)
    })()

    return () => {
      cancelled = true
      window.clearTimeout(timeout)
    }
  }, [loadCourse])

  const recordLessonOpen = useCallback(
    async (lessonId: string) => {
      if (!course) return
      try {
        await saveLessonProgress({
          courseId: course.id,
          contentId: lessonId,
          enrollmentId: course.enrollmentId,
        })
      } catch {
        /* progress table may not exist yet */
      }
    },
    [course]
  )

  useEffect(() => {
    if (activeLessonId && course) {
      void recordLessonOpen(activeLessonId)
    }
  }, [activeLessonId, course, recordLessonOpen])

  const handleLessonHeartbeat = useCallback(
    async (lessonId: string, meta: { watchPercent: number; elapsedSeconds: number }) => {
      if (!course) return
      try {
        await saveLessonProgress({
          courseId: course.id,
          contentId: lessonId,
          enrollmentId: course.enrollmentId,
          heartbeat: true,
          watchPercent: meta.watchPercent,
          elapsedSeconds: meta.elapsedSeconds,
        })
      } catch {
        /* optional table */
      }
    },
    [course]
  )

  const handleMarkComplete = async (
    lessonId: string,
    completed: boolean,
    meta?: { watchPercent: number; timeSpentSeconds: number }
  ) => {
    if (!course) return
    setProgressSaving(true)
    setProgressError('')
    try {
      await saveLessonProgress({
        courseId: course.id,
        contentId: lessonId,
        enrollmentId: course.enrollmentId,
        completed,
        watchPercent: meta?.watchPercent,
        elapsedSeconds: meta?.timeSpentSeconds,
      })
      setCourse((prev) => {
        if (!prev) return prev
        const lessons = prev.lessons.map((l) =>
          l.id === lessonId ? { ...l, completed } : l
        )
        const completedCount = lessons.filter((l) => l.completed).length
        const total = lessons.length
        return {
          ...prev,
          lessons,
          progress: {
            ...prev.progress,
            completedCount,
            totalLessons: total,
            percent: total ? Math.round((completedCount / total) * 100) : 0,
            completedContentIds: lessons.filter((l) => l.completed).map((l) => l.id),
          },
        }
      })
    } catch (err) {
      setProgressError(err instanceof Error ? err.message : 'Could not save progress')
    } finally {
      setProgressSaving(false)
    }
  }

  if (loading) {
    return (
      <StudentPortalShell userName={userName || 'Learner'}>
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-2">
          <p className="text-lg font-semibold text-slate-900">Opening your classroom</p>
          <p className="text-sm text-slate-600">Loading the current lesson and course progress…</p>
        </div>
      </StudentPortalShell>
    )
  }

  if (error || !course) {
    const copy = classroomBlockedCopy(error)
    return (
      <StudentPortalShell userName={userName || 'Learner'}>
        <div className="max-w-lg mx-auto rounded-xl border border-slate-200 bg-white p-6 text-center space-y-3">
          <h1 className="text-xl font-bold text-slate-900">{copy.title}</h1>
          <p className="text-sm text-slate-600">{copy.detail}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/student/dashboard">
              <Button className="bg-[var(--brand-navy)] text-white">Back to My learning</Button>
            </Link>
            <Link href="/student/courses?track=training">
              <Button variant="outline" className="text-slate-900 border-slate-300">
                Browse programmes
              </Button>
            </Link>
          </div>
        </div>
      </StudentPortalShell>
    )
  }

  const unlockedLessons = course.lessons.filter((l) => !l.locked)
  const activeIndex = unlockedLessons.findIndex((l) => l.id === activeLessonId)
  const activeLesson = unlockedLessons[activeIndex] ?? unlockedLessons[0]
  const prevLesson = activeIndex > 0 ? unlockedLessons[activeIndex - 1] : null
  const nextLesson =
    activeIndex >= 0 && activeIndex < unlockedLessons.length - 1
      ? unlockedLessons[activeIndex + 1]
      : null

  const selectLesson = (lessonId: string) => {
    setActiveLessonId(lessonId)
  }

  return (
    <StudentPortalShell userName={userName}>
      <Link href="/student/dashboard">
        <Button variant="ghost" size="sm" className="mb-4 -ml-2 text-slate-800 hover:text-slate-950">
          <ChevronLeft className="h-4 w-4 mr-1" />
          My learning
        </Button>
      </Link>

      <CertificateStatusBanner courseId={course.id} />

      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h1 className="font-bold text-slate-900">{course.title}</h1>
          <div className="flex items-center gap-3">
            <Link href={`/student/courses/${course.id}/report`} className="text-sm font-medium text-[var(--brand-navy)]">
              Programme report
            </Link>
            <span className="text-sm font-semibold text-[var(--brand-navy)]">
              {course.progress.percent}% complete
            </span>
          </div>
        </div>
        <Progress value={course.progress.percent} className="h-2" />
        <p className="text-xs text-slate-600 mt-2">
          {course.progress.completedCount} of {course.progress.totalLessons} lessons completed
          {activeLesson ? ` · Now studying: ${activeLesson.title}` : ''}
        </p>
        {course.outcomes?.length ? (
          <details className="mt-3 border-t border-slate-100 pt-3">
            <summary className="cursor-pointer text-xs font-semibold text-slate-800">
              Learning outcomes
            </summary>
            <div className="mt-2 space-y-1">
              {course.outcomes.map((outcome) => (
                <p key={outcome.id} className="text-xs text-slate-600">
                  {outcome.code ? <span className="font-semibold">{outcome.code}: </span> : null}
                  {outcome.statement}
                </p>
              ))}
            </div>
          </details>
        ) : null}
      </div>

      {progressError ? (
        <p className="mb-4 text-sm text-red-800 bg-red-50 border border-red-200 rounded-md p-2">
          {progressError}
        </p>
      ) : null}

      <div className="grid lg:grid-cols-[280px_1fr] gap-6">
        <div className="order-2 lg:order-1">
          <ClassroomLessonList
            course={course}
            activeLessonId={activeLessonId}
            onSelect={selectLesson}
          />
        </div>

        <div className="order-1 lg:order-2 space-y-4">
          {activeLesson ? (
            <>
              <LessonViewer
                lesson={activeLesson as StudentLesson}
                courseId={course.id}
                enrollmentId={course.enrollmentId}
                completed={Boolean(activeLesson.completed)}
                progressSaving={progressSaving}
                onHeartbeat={(meta) => void handleLessonHeartbeat(activeLesson.id, meta)}
                onProgress={(completed, meta) =>
                  void handleMarkComplete(activeLesson.id, completed, meta)
                }
              />
              <div className="flex justify-between gap-2">
                {prevLesson ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="text-slate-900 border-slate-300"
                    onClick={() => setActiveLessonId(prevLesson.id)}
                  >
                    <ChevronLeft className="h-4 w-4 mr-1" />
                    Previous
                  </Button>
                ) : (
                  <span />
                )}
                {nextLesson ? (
                  <div className="flex flex-col items-end gap-1">
                    <Button
                      type="button"
                      className="bg-[var(--brand-navy)] text-white hover:bg-[var(--brand-navy)]/90"
                      disabled={!activeLesson.completed}
                      onClick={() => {
                        if (!activeLesson.completed) return
                        setActiveLessonId(nextLesson.id)
                      }}
                    >
                      Next lesson
                      <ChevronRight className="h-4 w-4 ml-1" />
                    </Button>
                    {!activeLesson.completed ? (
                      <p className="text-xs text-amber-900 text-right max-w-xs">
                        Complete this lesson and its checkpoint questions before the next session.
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-600">
              <p>{course.description || 'Course overview'}</p>
            </div>
          )}

          {course.accessState === 'active' ? (
            <Tabs defaultValue="class" className="gap-3">
              <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 bg-slate-100 p-1">
                <TabsTrigger value="class">Class</TabsTrigger>
                <TabsTrigger value="labs">Labs</TabsTrigger>
                <TabsTrigger value="questions">Questions</TabsTrigger>
                <TabsTrigger value="quizzes">Quizzes</TabsTrigger>
                <TabsTrigger value="practicals">Practicals</TabsTrigger>
              </TabsList>
              <TabsContent value="class">
                <CourseClassroomFeed courseId={course.id} />
              </TabsContent>
              <TabsContent value="labs">
                <CourseLabPanel courseId={course.id} />
              </TabsContent>
              <TabsContent value="questions">
                <CourseQAPanel courseId={course.id} />
              </TabsContent>
              <TabsContent value="quizzes">
                <CourseQuizPanel courseId={course.id} />
              </TabsContent>
              <TabsContent value="practicals">
                <CoursePracticalPanel courseId={course.id} />
              </TabsContent>
            </Tabs>
          ) : null}
        </div>
      </div>
    </StudentPortalShell>
  )
}
