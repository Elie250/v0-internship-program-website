import type { StudentLesson } from '@/app/actions/student-learning'
import type { LessonVisibility } from '@/lib/learning/lesson-visibility'

export type StaffPreviewMode = 'admin' | 'lecturer'

export type StaffPreviewNavLesson = {
  id: string
  title: string
  content_type: string
  sort_order: number
  module_id: string | null
  visibility: LessonVisibility
}

export type StaffPreviewModule = {
  id: string
  title: string
  sortOrder: number
}

export type StaffPreviewCheckpointKey = Record<
  string,
  { correctChoiceId: string; hint: string }
>

export type StaffLessonPreview = {
  mode: StaffPreviewMode
  courseId: string
  courseTitle: string
  lesson: StudentLesson
  visibility: LessonVisibility
  lessons: StaffPreviewNavLesson[]
  modules: StaffPreviewModule[]
  /** Staff-only local grading map — never exposed on student routes. */
  checkpointKey: StaffPreviewCheckpointKey
  prevLessonId: string | null
  nextLessonId: string | null
  backHref: string
}

export function staffLessonPreviewPath(
  mode: StaffPreviewMode,
  courseId: string,
  lessonId: string
): string {
  if (mode === 'admin') {
    return `/admin/dashboard/courses/${courseId}/lessons/${lessonId}/preview`
  }
  return `/lecturer/courses/${courseId}/lessons/${lessonId}/preview`
}
