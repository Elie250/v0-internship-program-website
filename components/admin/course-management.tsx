'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { normalizeCourseCardDescription } from '@/lib/learning/course-card-text'
import {
  CourseForm,
  courseFormToPayload,
  courseStatusBadgeClass,
  courseStatusLabel,
  emptyCourseForm,
  type AssigneeOption,
  type CourseAdminRecord,
  type CourseFormState,
} from '@/components/admin/course-form'
import { PROGRAM_TYPE_LABELS, isMentorManagedProgramType } from '@/lib/enrollment/program-types'
import { Edit2, Plus, Trash2 } from 'lucide-react'
import { AdminNotificationBadge } from '@/components/admin/admin-notification-badge'
import { courseNotificationLabel } from '@/lib/admin/course-notifications'

export default function CourseManagementTab() {
  const [courses, setCourses] = useState<CourseAdminRecord[]>([])
  const [lecturers, setLecturers] = useState<AssigneeOption[]>([])
  const [mentors, setMentors] = useState<AssigneeOption[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [form, setForm] = useState<CourseFormState>(emptyCourseForm)
  const [error, setError] = useState('')
  const [createError, setCreateError] = useState('')
  const [success, setSuccess] = useState('')
  const [saving, setSaving] = useState(false)

  const loadLecturers = async () => {
    try {
      const res = await fetch('/api/admin/lecturers?assignable=1', { credentials: 'same-origin' })
      const data = await res.json()
      if (!res.ok) {
        console.error('Failed to load lecturers:', data.error)
        setLecturers([])
        return
      }
      setLecturers(Array.isArray(data) ? data : [])
    } catch {
      setLecturers([])
    }
  }

  const loadMentors = async () => {
    try {
      const res = await fetch('/api/admin/mentors?assignable=1', { credentials: 'same-origin' })
      const data = await res.json()
      if (!res.ok) {
        console.error('Failed to load mentors:', data.error)
        setMentors([])
        return
      }
      setMentors(Array.isArray(data) ? data : [])
    } catch {
      setMentors([])
    }
  }

  const load = async () => {
    try {
      const res = await fetch('/api/admin/courses')
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Failed to load courses')
        setCourses([])
        return
      }
      setCourses(Array.isArray(data) ? data : [])
      setError('')
    } catch (err) {
      console.error('Failed to fetch courses:', err)
      setError('Failed to load courses. Try refreshing the page.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    load()
    loadLecturers()
    loadMentors()
  }, [])

  const handleCreate = async () => {
    if (!form.title.trim()) {
      setCreateError('Course title is required')
      return
    }
    setSaving(true)
    setCreateError('')
    setSuccess('')
    try {
      const res = await fetch('/api/admin/courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(courseFormToPayload(form)),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Create failed')

      setForm(emptyCourseForm)
      setIsCreateOpen(false)
      setSuccess(
        form.status === 'published'
          ? `Program "${data.title}" created and visible to students`
          : `Program "${data.title}" saved as draft`
      )
      await load()
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Create failed')
    } finally {
      setSaving(false)
    }
  }

  const seedDefaults = async () => {
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/admin/courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seedDefaults: true }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Seed failed')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Seed failed')
    } finally {
      setSaving(false)
    }
  }

  const togglePublish = async (course: CourseAdminRecord) => {
    const nextStatus =
      course.status === 'published'
        ? 'draft'
        : course.status === 'pending_review'
          ? 'published'
          : 'published'
    const res = await fetch(`/api/admin/courses/${course.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    })
    const data = await res.json()
    if (res.ok) {
      setSuccess(
        nextStatus === 'published'
          ? `"${course.title}" is now live on /learning`
          : `"${course.title}" unpublished`
      )
      load()
    } else {
      setError(data.error || 'Publish failed')
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this course?')) return
    await fetch(`/api/admin/courses/${id}`, { method: 'DELETE' })
    load()
  }

  const publishedCount = courses.filter((c) => c.status === 'published').length
  const totalNotifications = courses.reduce((sum, c) => sum + (c.notification_count ?? 0), 0)

  if (isLoading) {
    return <p className="text-slate-700 font-medium">Loading courses...</p>
  }

  return (
    <div className="space-y-6 admin-courses-page">
      <div className="flex flex-wrap justify-between items-start gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-950">Programs</h1>
            {totalNotifications > 0 ? <AdminNotificationBadge count={totalNotifications} /> : null}
          </div>
          <p className="course-page-subtitle text-slate-700 mt-1 max-w-2xl">
            {publishedCount} published · {courses.length} total
            {totalNotifications > 0 ? ` · ${courseNotificationLabel(totalNotifications)}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {courses.length === 0 ? (
            <Button variant="outline" onClick={seedDefaults} disabled={saving}>
              Seed 3 default programmes
            </Button>
          ) : null}
          <Button onClick={() => setIsCreateOpen(true)} className="bg-[var(--brand-navy)] text-white">
            <Plus className="w-4 h-4 mr-2" />
            Create program
          </Button>
        </div>
      </div>

      {error ? <p className="text-sm text-red-800 bg-red-50 border border-red-300 rounded-md p-2 font-medium">{error}</p> : null}
      {success ? <p className="text-sm text-green-800 font-medium">{success}</p> : null}

      <Dialog
        open={isCreateOpen}
        onOpenChange={(open) => {
          setIsCreateOpen(open)
          if (!open) setCreateError('')
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="border-b border-slate-300 pb-4">
            <DialogTitle className="text-xl">Create program</DialogTitle>
          </DialogHeader>
          <CourseForm form={form} setForm={setForm} lecturers={lecturers} mentors={mentors} />
          {createError ? <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md p-2">{createError}</p> : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreateOpen(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={saving} className="bg-[var(--brand-navy)] text-white">Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {courses.length === 0 ? (
        <Card className="border-slate-400 bg-white shadow-sm">
          <CardContent className="pt-6 text-center space-y-3">
            <p className="text-slate-800 font-medium">No courses created yet.</p>
            <Button variant="outline" onClick={seedDefaults} disabled={saving}>
              Add Embedded Systems, Industrial Control & Advanced Electrical
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">
          {courses.map((course) => (
            <Card key={course.id} className="overflow-hidden border-slate-400 bg-white shadow-md">
              <div className="relative">
                {course.thumbnail ? (
                  <div className="relative h-40">
                    <Image src={course.thumbnail} alt={course.title} fill className="object-cover" unoptimized />
                  </div>
                ) : (
                  <div className="h-40 bg-slate-200 flex items-center justify-center text-sm text-slate-800 font-semibold">
                    No thumbnail
                  </div>
                )}
                {(course.notification_count ?? 0) > 0 ? (
                  <div className="absolute top-3 right-3">
                    <AdminNotificationBadge count={course.notification_count ?? 0} />
                  </div>
                ) : null}
              </div>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-lg text-slate-950 font-bold">{course.title}</CardTitle>
                    <div className="flex flex-wrap gap-2 mt-2">
                      <Badge variant="outline" className="text-slate-700">
                        {PROGRAM_TYPE_LABELS[course.program_type ?? 'training']}
                      </Badge>
                      {Number(course.pricing ?? 0) <= 0 ? (
                        <Badge className="bg-green-100 text-green-800">Free</Badge>
                      ) : null}
                    </div>
                    {course.program ? (
                      <p className="text-sm text-slate-600 mt-1">{course.program}</p>
                    ) : null}
                  </div>
                  <Badge className={courseStatusBadgeClass(course.status)}>
                    {courseStatusLabel(course.status)}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="course-card-description text-sm text-slate-700 line-clamp-3">
                  {normalizeCourseCardDescription(course.description)}
                </p>
                {(course.notification_count ?? 0) > 0 ? (
                  <p className="text-xs font-medium text-red-700">
                    {courseNotificationLabel(course.notification_count ?? 0)}
                    {(course.pending_enrollments ?? 0) > 0
                      ? ` · ${course.pending_enrollments} enrollment${course.pending_enrollments === 1 ? '' : 's'}`
                      : ''}
                    {(course.pending_certificates ?? 0) > 0
                      ? ` · ${course.pending_certificates} certificate${course.pending_certificates === 1 ? '' : 's'}`
                      : ''}
                  </p>
                ) : null}
                {course.duration ? (
                  <p className="text-sm">
                    <span className="font-semibold text-slate-800">Duration:</span> {course.duration}
                  </p>
                ) : null}
                <p className="text-sm">
                  <span className="font-semibold text-slate-800">Classroom access:</span>{' '}
                  {course.default_access_days != null && Number(course.default_access_days) > 0
                    ? `${Number(course.default_access_days)} days`
                    : '90 days (system default)'}
                </p>
                <p className="text-sm">
                  <span className="font-semibold text-slate-800">Maximum seats:</span>{' '}
                  {course.max_seats != null && Number(course.max_seats) > 0
                    ? String(course.max_seats)
                    : 'No limit'}
                </p>
                {course.instructor_id ? (
                  <p className="text-xs text-slate-600">
                    {isMentorManagedProgramType(course.program_type) ? 'Mentor' : 'Lecturer'}:{' '}
                    {(
                      isMentorManagedProgramType(course.program_type) ? mentors : lecturers
                    ).find((person) => person.id === course.instructor_id)?.name ?? 'Assigned'}
                  </p>
                ) : (
                  <p className="text-xs text-amber-700">
                    No {isMentorManagedProgramType(course.program_type) ? 'mentor' : 'lecturer'} assigned
                  </p>
                )}
                <p className="text-sm font-medium text-[var(--brand-navy)]">
                  {Number(course.pricing ?? 0) > 0
                    ? `${Number(course.pricing).toLocaleString()} RWF`
                    : 'Free — instant access'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => togglePublish(course)}>
                    {course.status === 'published'
                      ? 'Unpublish'
                      : course.status === 'pending_review'
                        ? 'Approve & publish'
                        : 'Publish'}
                  </Button>
                  <Button size="sm" variant="ghost" asChild>
                    <Link href={`/admin/dashboard/courses/${course.id}`} aria-label={`Edit ${course.title}`}>
                      <Edit2 className="w-4 h-4" />
                    </Link>
                  </Button>
                  <Button size="sm" variant="ghost" className="text-red-600 hover:text-red-700 hover:bg-red-50" onClick={() => handleDelete(course.id)}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
