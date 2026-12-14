'use client'

import Link from 'next/link'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Link2,
  PlayCircle,
  Radio,
} from 'lucide-react'
import {
  staffLessonPreviewPath,
  type StaffLessonPreview,
} from '@/lib/learning/staff-lesson-preview-shared'
import { groupLessonsByModule } from '@/lib/learning/course-modules'
import { LessonViewer } from '@/components/student/lesson-viewer'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

function lessonIcon(type: string) {
  if (type === 'video') return PlayCircle
  if (type === 'webinar') return Radio
  if (type === 'pdf' || type === 'interactive') return FileText
  if (type === 'download') return Download
  return Link2
}

export function StaffLessonPreviewView({ preview }: { preview: StaffLessonPreview }) {
  const hrefFor = (lessonId: string) =>
    staffLessonPreviewPath(preview.mode, preview.courseId, lessonId)

  const lessonGroups = groupLessonsByModule(
    preview.modules.map((m) => ({
      id: m.id,
      title: m.title,
      sortOrder: m.sortOrder,
    })),
    preview.lessons.map((lesson) => ({
      id: lesson.id,
      module_id: lesson.module_id,
      sort_order: lesson.sort_order,
      title: lesson.title,
      content_type: lesson.content_type,
      visibility: lesson.visibility,
    }))
  )

  const isDraft = preview.visibility === 'draft'
  const blockCount = preview.lesson.body?.length ?? 0

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={preview.backHref}>
          <Button variant="ghost" size="sm" className="-ml-2 text-slate-800 hover:text-slate-950">
            <ChevronLeft className="h-4 w-4 mr-1" />
            Back to course editor
          </Button>
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="bg-amber-500 text-white hover:bg-amber-500">STAFF PREVIEW</Badge>
          <Badge
            variant="outline"
            className={
              isDraft
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : 'border-emerald-300 bg-emerald-50 text-emerald-900'
            }
          >
            {isDraft ? 'DRAFT' : 'PUBLISHED'}
          </Badge>
        </div>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        Full-page staff preview of the learner lesson experience. Progress, heartbeats, and
        assessment attempts are not recorded. Draft lessons stay hidden from ordinary students.
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand-navy)]">
              Course
            </p>
            <h1 className="font-bold text-slate-900 text-xl">{preview.courseTitle}</h1>
            <p className="text-sm text-slate-600 mt-1">
              {preview.lesson.title}
              {preview.lesson.content_type === 'interactive' ? (
                <span className="text-slate-500"> · {blockCount} blocks</span>
              ) : null}
            </p>
          </div>
          <Button asChild variant="outline" size="sm" className="text-slate-900 border-slate-300">
            <a href={hrefFor(preview.lesson.id)} target="_blank" rel="noopener noreferrer">
              Open in new tab
              <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
            </a>
          </Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-[280px_1fr] gap-6">
        <aside className="bg-white rounded-xl border border-slate-200 overflow-hidden h-fit lg:sticky lg:top-4 shadow-sm">
          <div className="text-on-dark p-4 border-b bg-[var(--brand-navy)]">
            <p className="font-semibold leading-snug text-white">Course content</p>
            <p className="text-xs text-white/90 mt-1">{preview.lessons.length} lessons</p>
          </div>
          <ul className="divide-y divide-slate-100 max-h-[60vh] overflow-y-auto">
            {lessonGroups.map((group) => (
              <li key={group.moduleId ?? 'ungrouped'} className="list-none">
                <div className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 bg-slate-50">
                  {group.title}
                </div>
                <ul className="divide-y divide-slate-100">
                  {group.lessons.map((lesson) => {
                    const flatIndex = preview.lessons.findIndex((row) => row.id === lesson.id)
                    const Icon = lessonIcon(lesson.content_type)
                    const active = lesson.id === preview.lesson.id
                    return (
                      <li key={lesson.id}>
                        <Link
                          href={hrefFor(lesson.id)}
                          className={cn(
                            'w-full text-left px-4 py-3 flex items-start gap-3 text-sm transition hover:bg-slate-50',
                            active && 'bg-slate-100 border-l-2 border-l-[var(--brand-navy)]'
                          )}
                        >
                          <span className="text-slate-500 text-xs mt-0.5 w-4">
                            {flatIndex >= 0 ? flatIndex + 1 : '·'}
                          </span>
                          <Icon className="h-4 w-4 shrink-0 mt-0.5 text-[var(--brand-navy)]" />
                          <span className="min-w-0">
                            <span className="text-slate-900 font-medium block">{lesson.title}</span>
                            <span className="text-[10px] text-slate-500 block mt-0.5">
                              {lesson.visibility === 'draft' ? 'Draft' : 'Published'} ·{' '}
                              {lesson.content_type}
                            </span>
                          </span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </aside>

        <div className="space-y-4 min-w-0 max-w-4xl">
          <LessonViewer
            lesson={preview.lesson}
            courseId={preview.courseId}
            enrollmentId="staff-preview"
            previewMode
            previewCheckpointKey={preview.checkpointKey}
          />
          <div className="flex justify-between gap-2">
            {preview.prevLessonId ? (
              <Button asChild variant="outline" className="text-slate-900 border-slate-300">
                <Link href={hrefFor(preview.prevLessonId)}>
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  Previous
                </Link>
              </Button>
            ) : (
              <span />
            )}
            {preview.nextLessonId ? (
              <Button
                asChild
                className="bg-[var(--brand-navy)] text-white hover:bg-[var(--brand-navy)]/90"
              >
                <Link href={hrefFor(preview.nextLessonId)}>
                  Next lesson
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
