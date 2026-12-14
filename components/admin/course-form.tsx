'use client'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ImageUploadField } from '@/components/admin/image-upload-field'
import { TRAINING_PROGRAMS } from '@/lib/company/constants'
import {
  PROGRAM_TYPE_LABELS,
  PROGRAM_TYPES,
  isMentorManagedProgramType,
  programTypeNeedsLocation,
  programTypeNeedsMeetingLink,
  programTypeNeedsSchedule,
  type ProgramType,
} from '@/lib/enrollment/program-types'

export type CourseAdminRecord = {
  id: string
  title: string
  description: string | null
  program?: string
  program_type?: ProgramType
  instructor_id?: string | null
  duration: string | null
  default_access_days?: number | null
  max_seats?: number | null
  thumbnail: string | null
  pricing: number | null
  status: string
  scheduled_at?: string | null
  location?: string | null
  meeting_link?: string | null
  program_end_date?: string | null
  created_at: string
  notification_count?: number
  pending_enrollments?: number
  pending_certificates?: number
}

export type CourseFormState = {
  title: string
  description: string
  program: string
  program_type: ProgramType
  duration: string
  default_access_days: string
  max_seats: string
  thumbnail: string
  pricing: string
  status: string
  scheduled_at: string
  location: string
  meeting_link: string
  program_end_date: string
  instructor_id: string
}

export type AssigneeOption = { id: string; name: string; email: string }

export const emptyCourseForm: CourseFormState = {
  title: '',
  description: '',
  program: '',
  program_type: 'training',
  duration: '',
  default_access_days: '',
  max_seats: '',
  thumbnail: '',
  pricing: '0',
  status: 'published',
  scheduled_at: '',
  location: '',
  meeting_link: '',
  program_end_date: '',
  instructor_id: 'none',
}

export function courseStatusLabel(status: string) {
  if (status === 'published') return 'Published'
  if (status === 'pending_review') return 'Pending review'
  if (status === 'archived') return 'Archived'
  return 'Draft'
}

export function courseStatusBadgeClass(status: string) {
  if (status === 'published') return 'bg-green-100 text-green-800'
  if (status === 'pending_review') return 'bg-blue-100 text-blue-900'
  return 'bg-amber-100 text-amber-900'
}

export function courseToForm(course: CourseAdminRecord): CourseFormState {
  return {
    title: course.title,
    description: course.description || '',
    program: course.program || '',
    program_type: course.program_type || 'training',
    duration: course.duration || '',
    default_access_days:
      course.default_access_days != null && Number(course.default_access_days) > 0
        ? String(course.default_access_days)
        : '',
    max_seats:
      course.max_seats != null && Number(course.max_seats) > 0 ? String(course.max_seats) : '',
    thumbnail: course.thumbnail || '',
    pricing: String(course.pricing ?? 0),
    status: course.status || 'draft',
    scheduled_at: course.scheduled_at ? course.scheduled_at.slice(0, 16) : '',
    location: course.location || '',
    meeting_link: course.meeting_link || '',
    program_end_date: course.program_end_date ? course.program_end_date.slice(0, 16) : '',
    instructor_id: course.instructor_id || 'none',
  }
}

export function courseFormToPayload(form: CourseFormState) {
  return {
    title: form.title.trim(),
    description: form.description,
    program: form.program,
    program_type: form.program_type,
    duration: form.duration,
    default_access_days: form.default_access_days.trim(),
    max_seats: form.max_seats.trim(),
    pricing: Number(form.pricing),
    status: form.status,
    thumbnail: form.thumbnail || null,
    scheduled_at: form.scheduled_at || null,
    location: form.location || null,
    meeting_link: form.meeting_link || null,
    program_end_date: form.program_end_date || null,
    instructor_id: form.instructor_id === 'none' ? null : form.instructor_id,
  }
}

export function CourseForm({
  form,
  setForm,
  lecturers,
  mentors,
}: {
  form: CourseFormState
  setForm: (value: CourseFormState) => void
  lecturers: AssigneeOption[]
  mentors: AssigneeOption[]
}) {
  const programType = form.program_type
  const mentorProgram = isMentorManagedProgramType(programType)
  const assignees = mentorProgram ? mentors : lecturers
  const showSchedule = programTypeNeedsSchedule(programType)
  const showLocation = programTypeNeedsLocation(programType)
  const showMeeting = programTypeNeedsMeetingLink(programType)

  const handleProgramTypeChange = (nextType: ProgramType) => {
    const switchingAssignmentPool =
      isMentorManagedProgramType(nextType) !== isMentorManagedProgramType(programType)
    setForm({
      ...form,
      program_type: nextType,
      instructor_id:
        switchingAssignmentPool && form.instructor_id !== 'none' ? 'none' : form.instructor_id,
    })
  }

  return (
    <div className="space-y-4 course-form-high-contrast">
      <div>
        <Label className="text-slate-950">Program type</Label>
        <Select
          value={programType}
          onValueChange={(v) => handleProgramTypeChange(v as ProgramType)}
        >
          <SelectTrigger className="mt-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PROGRAM_TYPES.map((type) => (
              <SelectItem key={type} value={type}>
                {PROGRAM_TYPE_LABELS[type]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label>Title</Label>
        <Input
          className="mt-1"
          placeholder="Program title"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />
      </div>
      <div>
        <Label>Description</Label>
        <Textarea
          className="mt-1"
          placeholder="Course overview and objectives"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          rows={6}
        />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <Label>Program track</Label>
          <Select
            value={form.program || 'custom'}
            onValueChange={(v) => setForm({ ...form, program: v === 'custom' ? '' : v })}
          >
            <SelectTrigger className="mt-1">
              <SelectValue placeholder="Select programme" />
            </SelectTrigger>
            <SelectContent>
              {TRAINING_PROGRAMS.map((p) => (
                <SelectItem key={p.id} value={p.title}>
                  {p.title}
                </SelectItem>
              ))}
              <SelectItem value="custom">Other / custom</SelectItem>
            </SelectContent>
          </Select>
          {!TRAINING_PROGRAMS.some((p) => p.title === form.program) && form.program ? (
            <Input
              className="mt-2"
              placeholder="Custom programme name"
              value={form.program}
              onChange={(e) => setForm({ ...form, program: e.target.value })}
            />
          ) : null}
        </div>
        <div>
          <Label>Duration</Label>
          <Input
            className="mt-1"
            placeholder="e.g., 6 weeks"
            value={form.duration}
            onChange={(e) => setForm({ ...form, duration: e.target.value })}
          />
          <p className="text-xs text-slate-700 font-semibold mt-1">
            Advertised programme length label only. It does not control classroom access dates.
          </p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <Label>Classroom access duration (days)</Label>
          <Input
            className="mt-1"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            placeholder="Leave blank for 90-day default"
            value={form.default_access_days}
            onChange={(e) => setForm({ ...form, default_access_days: e.target.value })}
          />
          <p className="text-xs text-slate-700 font-semibold mt-1">
            How long students can use the classroom after admission. Leave blank to use the system
            default of 90 days. This is separate from the advertised programme duration above.
          </p>
        </div>
        <div>
          <Label>Maximum seats</Label>
          <Input
            className="mt-1"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            placeholder="Leave blank for no limit"
            value={form.max_seats}
            onChange={(e) => setForm({ ...form, max_seats: e.target.value })}
          />
          <p className="text-xs text-slate-700 font-semibold mt-1">
            Caps how many students can be admitted to this programme. Leave blank for no limit. A
            full cohort cannot submit a new paid enrollment until a seat is freed or the limit is
            raised.
          </p>
        </div>
      </div>
      <div>
        <Label>{mentorProgram ? 'Assigned mentor' : 'Assigned lecturer'}</Label>
        <Select
          value={
            assignees.some((person) => person.id === form.instructor_id) || form.instructor_id === 'none'
              ? form.instructor_id || 'none'
              : 'none'
          }
          onValueChange={(v) => setForm({ ...form, instructor_id: v })}
        >
          <SelectTrigger className="mt-1">
            <SelectValue placeholder={mentorProgram ? 'Select active mentor' : 'Select approved lecturer'} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">— Not assigned —</SelectItem>
            {assignees.map((person) => (
              <SelectItem key={person.id} value={person.id}>
                {person.name} ({person.email})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-slate-700 font-semibold mt-1">
          {mentorProgram
            ? 'Career guidance and mentorship programmes are delivered by mentor accounts created in User Management.'
            : 'Only admin-approved lecturer accounts appear here. Pending registrations must be approved under User Management first.'}
        </p>
        {assignees.length === 0 ? (
          <p className="text-xs text-amber-800 font-bold mt-1">
            {mentorProgram
              ? 'No active mentors yet — create mentor accounts in User Management.'
              : 'No active lecturers yet — approve lecturer registrations in User Management.'}
          </p>
        ) : null}
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <Label>Legacy / fallback price (used when no active packages exist)</Label>
          <Input
            className="mt-1"
            type="number"
            min={0}
            value={form.pricing}
            onChange={(e) => setForm({ ...form, pricing: e.target.value })}
          />
          <p className="text-xs text-slate-700 font-semibold mt-1">
            RWF. 0 = free only when this course has no active pricing packages.
          </p>
        </div>
        <div>
          <Label>Status</Label>
          <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
            <SelectTrigger className="mt-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="published">Published</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="pending_review">Pending review</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      {showSchedule ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <Label>Start date & time</Label>
            <Input
              type="datetime-local"
              className="mt-1"
              value={form.scheduled_at}
              onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })}
            />
          </div>
          {programType === 'event' ? (
            <div>
              <Label>End date & time</Label>
              <Input
                type="datetime-local"
                className="mt-1"
                value={form.program_end_date}
                onChange={(e) => setForm({ ...form, program_end_date: e.target.value })}
              />
            </div>
          ) : null}
        </div>
      ) : null}
      {showLocation ? (
        <div>
          <Label>Location</Label>
          <Input
            className="mt-1"
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
          />
        </div>
      ) : null}
      {showMeeting ? (
        <div>
          <Label>Meeting / join link</Label>
          <Input
            className="mt-1"
            value={form.meeting_link}
            onChange={(e) => setForm({ ...form, meeting_link: e.target.value })}
          />
        </div>
      ) : null}
      <ImageUploadField
        label="Thumbnail"
        folder="courses"
        value={form.thumbnail}
        onChange={(url) => setForm({ ...form, thumbnail: url })}
      />
    </div>
  )
}
