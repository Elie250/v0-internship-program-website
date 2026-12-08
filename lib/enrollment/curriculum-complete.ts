import { queryCourseProgressForStudents } from '@/lib/learning/lesson-progress'
import type { EnrollmentRow } from '@/lib/enrollment/eligibility'

/**
 * Mark admitted enrollments as curriculum-complete when the learner has finished
 * 100% of published lessons (and the course has at least one published lesson).
 * Does not mutate enrollment status or access dates.
 */
export async function withCurriculumCompletion(
  userId: string,
  rows: EnrollmentRow[]
): Promise<EnrollmentRow[]> {
  const admitted = rows.filter((row) => String(row.status) === 'admitted' && row.course_id)
  if (!userId || admitted.length === 0) return rows

  const courseIds = [...new Set(admitted.map((row) => row.course_id))]
  const completeByCourse = new Map<string, boolean>()

  await Promise.all(
    courseIds.map(async (courseId) => {
      try {
        const progressMap = await queryCourseProgressForStudents(courseId, [userId])
        const progress = progressMap.get(userId)
        completeByCourse.set(
          courseId,
          Boolean(progress && progress.total > 0 && progress.percent >= 100)
        )
      } catch {
        completeByCourse.set(courseId, false)
      }
    })
  )

  return rows.map((row) => {
    if (String(row.status) !== 'admitted') return row
    return {
      ...row,
      curriculumComplete: completeByCourse.get(row.course_id) ?? false,
    }
  })
}
