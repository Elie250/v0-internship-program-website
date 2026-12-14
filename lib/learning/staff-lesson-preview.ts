import { requireAdminPermission } from '@/app/actions/admin-context'
import type { StudentLesson } from '@/app/actions/student-learning'
import { PERMISSIONS } from '@/lib/admin/permissions'
import { requireLecturerCourseAccess } from '@/lib/lecturer/access'
import { listCourseLessons, type CourseLessonRow } from '@/lib/learning/course-content-mutations'
import {
  parseLessonBody,
  projectLessonBlocksForStudent,
  type CheckpointBlock,
} from '@/lib/learning/lesson-blocks'
import { normalizeLessonVisibility } from '@/lib/learning/lesson-visibility'
import {
  type StaffLessonPreview,
  type StaffPreviewCheckpointKey,
  type StaffPreviewMode,
  type StaffPreviewModule,
  type StaffPreviewNavLesson,
} from '@/lib/learning/staff-lesson-preview-shared'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

export type {
  StaffLessonPreview,
  StaffPreviewCheckpointKey,
  StaffPreviewMode,
  StaffPreviewModule,
  StaffPreviewNavLesson,
} from '@/lib/learning/staff-lesson-preview-shared'
export { staffLessonPreviewPath } from '@/lib/learning/staff-lesson-preview-shared'

function denied(error: unknown): { ok: false; error: string } {
  const message = error instanceof Error ? error.message : 'Forbidden'
  if (/unauthorized|forbidden|permission|not assigned|lecturer access/i.test(message)) {
    return { ok: false, error: 'You do not have access to preview this lesson.' }
  }
  return { ok: false, error: message }
}

function buildCheckpointKey(rawBody: unknown): StaffPreviewCheckpointKey {
  const key: StaffPreviewCheckpointKey = {}
  for (const block of parseLessonBody(rawBody)) {
    if (block.type !== 'checkpoint') continue
    const checkpoint = block as CheckpointBlock
    key[checkpoint.id] = {
      correctChoiceId: checkpoint.correct_choice_id,
      hint: checkpoint.hint,
    }
  }
  return key
}

function toStudentLesson(row: CourseLessonRow): StudentLesson {
  return {
    id: row.id,
    course_id: row.course_id,
    title: row.title,
    content_type: row.content_type,
    content_url: row.content_url,
    sort_order: row.sort_order,
    module_id: row.module_id ?? null,
    unlock_at: row.unlock_at ?? null,
    unlock_after_content_id: row.unlock_after_content_id ?? null,
    body: projectLessonBlocksForStudent(parseLessonBody(row.body)),
    completed: false,
    locked: false,
    unlockLabel: null,
  }
}

export async function loadStaffLessonPreview(input: {
  courseId: string
  lessonId: string
  mode: StaffPreviewMode
}): Promise<{ ok: true; preview: StaffLessonPreview } | { ok: false; error: string }> {
  try {
    if (input.mode === 'admin') {
      await requireAdminPermission(PERMISSIONS.LEARNING_PROGRAMS)
    } else {
      await requireLecturerCourseAccess(input.courseId)
    }

    if (!supabaseAdmin) return { ok: false, error: 'Database not configured' }

    const { data: course, error: courseError } = await supabaseAdmin
      .from('courses')
      .select('id, title')
      .eq('id', input.courseId)
      .maybeSingle()

    if (courseError) return { ok: false, error: courseError.message }
    if (!course) return { ok: false, error: 'Course not found.' }

    const listed = await listCourseLessons(input.courseId)
    if (listed.error) return { ok: false, error: listed.error }

    const active = listed.lessons.find((row) => row.id === input.lessonId)
    if (!active || active.course_id !== input.courseId) {
      return { ok: false, error: 'Lesson not found in this course.' }
    }

    const { data: moduleRows, error: moduleError } = await supabaseAdmin
      .from('course_modules')
      .select('id, title, sort_order')
      .eq('course_id', input.courseId)
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true })

    if (moduleError) return { ok: false, error: moduleError.message }

    const lessons: StaffPreviewNavLesson[] = listed.lessons.map((row) => ({
      id: row.id,
      title: row.title,
      content_type: row.content_type,
      sort_order: row.sort_order,
      module_id: row.module_id ?? null,
      visibility: normalizeLessonVisibility(row.visibility),
    }))

    const index = listed.lessons.findIndex((row) => row.id === input.lessonId)
    const prevLessonId = index > 0 ? listed.lessons[index - 1].id : null
    const nextLessonId =
      index >= 0 && index < listed.lessons.length - 1 ? listed.lessons[index + 1].id : null

    const backHref =
      input.mode === 'admin'
        ? `/admin/dashboard/courses/${input.courseId}`
        : `/lecturer/courses/${input.courseId}`

    return {
      ok: true,
      preview: {
        mode: input.mode,
        courseId: input.courseId,
        courseTitle: String(course.title ?? 'Course'),
        lesson: toStudentLesson(active),
        visibility: normalizeLessonVisibility(active.visibility),
        lessons,
        modules: (moduleRows ?? []).map((row) => ({
          id: String(row.id),
          title: String(row.title ?? 'Module'),
          sortOrder: Number(row.sort_order ?? 0),
        })),
        checkpointKey: buildCheckpointKey(active.body),
        prevLessonId,
        nextLessonId,
        backHref,
      },
    }
  } catch (error) {
    return denied(error)
  }
}
