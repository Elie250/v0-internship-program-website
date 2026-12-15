'use client'

import { useEffect, useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import {
  getAdmissionApplicationAction,
  getAdmissionEvidenceDownloadUrlAction,
  listAdmissionApplicationsAction,
} from '@/app/actions/admin-admission-applications'
import type { ApplicationListItem, CourseApplication } from '@/lib/admissions/applications'
import {
  COURSE_APPLICATION_STATUSES,
  COURSE_APPLICATION_STATUS_LABELS,
  type CourseApplicationStatus,
} from '@/lib/admissions/constants'

export default function AdmissionApplicationsReview() {
  const [pending, startTransition] = useTransition()
  const [items, setItems] = useState<ApplicationListItem[]>([])
  const [warning, setWarning] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<CourseApplicationStatus | ''>('')
  const [selected, setSelected] = useState<CourseApplication | null>(null)

  function loadList() {
    setError(null)
    startTransition(async () => {
      const result = await listAdmissionApplicationsAction({
        status: statusFilter || undefined,
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setItems(result.applications)
      setWarning(result.warning ?? null)
    })
  }

  useEffect(() => {
    loadList()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter])

  function openApplication(id: string) {
    setError(null)
    startTransition(async () => {
      const result = await getAdmissionApplicationAction(id)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setSelected(result.application)
    })
  }

  async function downloadEvidence(evidenceId: string) {
    const result = await getAdmissionEvidenceDownloadUrlAction(evidenceId)
    if (!result.ok) {
      setError(result.error)
      return
    }
    window.open(result.url, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Admission applications</h1>
        <p className="text-sm text-slate-600 mt-1">
          Read-only review of learner applications against published admission profiles. Academic
          decisions ship in a later phase.
        </p>
      </div>

      {warning ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {warning}
        </div>
      ) : null}
      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          {error}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm text-slate-700">
          Status
          <select
            className="ml-2 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as CourseApplicationStatus | '')}
          >
            <option value="">All</option>
            {COURSE_APPLICATION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {COURSE_APPLICATION_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </label>
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={loadList}>
          Refresh
        </Button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-3 py-2 font-medium">Applicant</th>
              <th className="px-3 py-2 font-medium">Course</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Submitted</th>
              <th className="px-3 py-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-slate-500">
                  No applications yet.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="border-t border-slate-100">
                  <td className="px-3 py-2">
                    <div className="font-medium text-slate-900">
                      {item.applicantName || 'Unnamed'}
                    </div>
                    <div className="text-xs text-slate-500">{item.applicantEmail}</div>
                  </td>
                  <td className="px-3 py-2 text-slate-700">
                    {item.courseTitle || item.courseId}
                    <div className="text-xs text-slate-500">Profile v{item.profileVersion}</div>
                  </td>
                  <td className="px-3 py-2 text-slate-700">{item.statusLabel}</td>
                  <td className="px-3 py-2 text-slate-600">
                    {item.submittedAt ? new Date(item.submittedAt).toLocaleString() : '—'}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={pending}
                      onClick={() => openApplication(item.id)}
                    >
                      View
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selected ? (
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                {selected.applicantName || 'Applicant'}
              </h2>
              <p className="text-sm text-slate-600">
                {selected.applicantEmail} · {selected.applicantPhone || 'no phone'} ·{' '}
                {selected.statusLabel}
              </p>
              {selected.profile ? (
                <p className="text-sm text-slate-600 mt-1">
                  Frozen profile: {selected.profile.title} (v{selected.profileVersion})
                </p>
              ) : null}
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => setSelected(null)}>
              Close
            </Button>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900">Responses</h3>
            <ul className="mt-2 space-y-3">
              {selected.responses.map((response) => (
                <li key={response.id} className="rounded-lg border border-slate-100 px-3 py-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    {response.fieldKey}
                  </p>
                  <p className="text-sm text-slate-800 mt-1">
                    {response.answerKind === 'none' || response.answerKind === 'not_applicable'
                      ? `Marked as ${response.answerKind.replace('_', ' ')}`
                      : response.answerChoice || response.answerText || '—'}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900">Evidence</h3>
            {selected.evidence.length === 0 ? (
              <p className="text-sm text-slate-600 mt-1">No files uploaded.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {selected.evidence.map((file) => (
                  <li key={file.id} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-slate-800">{file.originalFilename}</span>
                    <span className="text-xs text-slate-500">{file.documentType}</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => downloadEvidence(file.id)}
                    >
                      Signed download
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}
