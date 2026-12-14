import { StaffLessonPreviewView } from '@/components/learning/staff-lesson-preview-view'
import { loadStaffLessonPreview } from '@/lib/learning/staff-lesson-preview'

export default async function LecturerStaffLessonPreviewPage({
  params,
}: {
  params: Promise<{ id: string; lessonId: string }>
}) {
  const { id: courseId, lessonId } = await params
  const result = await loadStaffLessonPreview({
    courseId,
    lessonId,
    mode: 'lecturer',
  })

  if (!result.ok) {
    return (
      <main className="max-w-lg space-y-3 p-6">
        <h1 className="text-xl font-semibold text-slate-900">Staff lesson preview</h1>
        <p className="text-sm text-slate-600">{result.error}</p>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-7xl p-4 sm:p-6">
      <StaffLessonPreviewView preview={result.preview} />
    </main>
  )
}
