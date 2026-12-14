import { StaffLessonPreviewView } from '@/components/learning/staff-lesson-preview-view'
import { loadStaffLessonPreview } from '@/lib/learning/staff-lesson-preview'

export default async function AdminStaffLessonPreviewPage({
  params,
}: {
  params: Promise<{ courseId: string; lessonId: string }>
}) {
  const { courseId, lessonId } = await params
  const result = await loadStaffLessonPreview({
    courseId,
    lessonId,
    mode: 'admin',
  })

  if (!result.ok) {
    return (
      <main className="max-w-lg space-y-3">
        <h1 className="text-xl font-semibold text-slate-900">Staff lesson preview</h1>
        <p className="text-sm text-slate-600">{result.error}</p>
      </main>
    )
  }

  return <StaffLessonPreviewView preview={result.preview} />
}
