'use client'

import { useState, type MouseEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CourseContentPanel } from '@/components/admin/course-content-panel'
import { AdminCourseIntegrityPanel } from '@/components/admin/admin-course-integrity-panel'
import { CoursePackagesPanel } from '@/components/admin/course-packages-panel'
import { CourseLearningPlanPanel } from '@/components/admin/course-learning-plan-panel'
import { CourseModulesPanel } from '@/components/learning/course-modules-panel'
import { CourseOutcomesPanel } from '@/components/learning/course-outcomes-panel'
import {
  LessonEditorGuardProvider,
  useLessonEditorGuard,
} from '@/components/learning/lesson-editor-guard'
import {
  CourseForm,
  courseFormToPayload,
  courseStatusBadgeClass,
  courseStatusLabel,
  courseToForm,
  emptyCourseForm,
  type AssigneeOption,
  type CourseAdminRecord,
  type CourseFormState,
} from '@/components/admin/course-form'

const PROGRAMS_HREF = '/admin/dashboard/courses'

export function CourseEditWorkspace({
  courseId,
  initialCourse,
  initialError = '',
  lecturers,
  mentors,
}: {
  courseId: string
  initialCourse: CourseAdminRecord | null
  initialError?: string
  lecturers: AssigneeOption[]
  mentors: AssigneeOption[]
}) {
  return (
    <LessonEditorGuardProvider>
      <CourseEditWorkspaceView
        courseId={courseId}
        initialCourse={initialCourse}
        initialError={initialError}
        lecturers={lecturers}
        mentors={mentors}
      />
    </LessonEditorGuardProvider>
  )
}

function CourseEditWorkspaceView({
  courseId,
  initialCourse,
  initialError,
  lecturers,
  mentors,
}: {
  courseId: string
  initialCourse: CourseAdminRecord | null
  initialError: string
  lecturers: AssigneeOption[]
  mentors: AssigneeOption[]
}) {
  const router = useRouter()
  const { requestLeave } = useLessonEditorGuard()
  const [course, setCourse] = useState<CourseAdminRecord | null>(initialCourse)
  const [form, setForm] = useState<CourseFormState>(
    initialCourse ? courseToForm(initialCourse) : emptyCourseForm
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(initialError)
  const [success, setSuccess] = useState('')

  const goBack = async (event?: MouseEvent<HTMLAnchorElement>) => {
    event?.preventDefault()
    if (!(await requestLeave())) return
    router.push(PROGRAMS_HREF)
  }

  const handleSave = async () => {
    if (!form.title.trim()) {
      setError('Course title is required')
      setSuccess('')
      return
    }
    if (!(await requestLeave())) return
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const res = await fetch(`/api/admin/courses/${courseId}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(courseFormToPayload(form)),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Update failed')
      const nextCourse = data as CourseAdminRecord
      setCourse(nextCourse)
      setForm(courseToForm(nextCourse))
      setSuccess(
        `"${form.title.trim()}" saved${form.instructor_id !== 'none' ? ' — lecturer assigned' : ''}`
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed')
    } finally {
      setSaving(false)
    }
  }

  if (!course) {
    return (
      <div className="space-y-4 admin-courses-page">
        <p className="text-sm text-red-800 bg-red-50 border border-red-300 rounded-md p-2 font-medium">
          {error || 'Programme not found'}
        </p>
        <Button variant="outline" asChild>
          <Link href={PROGRAMS_HREF}>Back to programs</Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="admin-courses-page admin-course-edit-page space-y-6">
      <div className="sticky top-14 z-20 -mx-4 border-b border-slate-300 bg-slate-100/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <Link
              href={PROGRAMS_HREF}
              onClick={(event) => void goBack(event)}
              className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand-navy)] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to programs
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-slate-950">Edit program</h1>
              <Badge className={courseStatusBadgeClass(course.status)}>
                {courseStatusLabel(course.status)}
              </Badge>
            </div>
            <p className="course-page-subtitle text-sm text-slate-700 truncate">{course.title}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void goBack()} disabled={saving}>
              Cancel
            </Button>
            <Button
              onClick={() => void handleSave()}
              disabled={saving}
              className="bg-[var(--brand-navy)] text-white"
            >
              {saving ? 'Saving...' : 'Save changes'}
            </Button>
          </div>
        </div>
      </div>

      {error ? (
        <p className="text-sm text-red-800 bg-red-50 border border-red-300 rounded-md p-2 font-medium">
          {error}
        </p>
      ) : null}
      {success ? <p className="text-sm text-green-800 font-medium">{success}</p> : null}

      <Card className="border-slate-400 bg-white shadow-sm">
        <CardHeader className="border-b border-slate-200 pb-4">
          <CardTitle className="text-lg text-slate-950">Programme details</CardTitle>
        </CardHeader>
        <CardContent className="pt-6">
          <CourseForm form={form} setForm={setForm} lecturers={lecturers} mentors={mentors} />
        </CardContent>
      </Card>

      <Card className="border-slate-400 bg-white shadow-sm">
        <CardContent className="pt-6 space-y-6">
          <CourseContentPanel courseId={course.id} />
          <CourseModulesPanel courseId={course.id} mode="admin" />
          <CourseOutcomesPanel courseId={course.id} mode="admin" />
          <CoursePackagesPanel courseId={course.id} courseTitle={course.title} />
          <CourseLearningPlanPanel courseId={course.id} courseTitle={course.title} />
          <AdminCourseIntegrityPanel courseId={course.id} />
        </CardContent>
      </Card>
    </div>
  )
}
