'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import {
  deleteMyApplicationEvidenceAction,
  getMyApplicationEvidenceDownloadUrlAction,
  reloadApplicationAction,
  saveMyApplicationResponsesAction,
  startCourseApplicationAction,
  submitMyApplicationAction,
  withdrawMyApplicationAction,
} from '@/app/actions/student-admission-applications'
import type { ApplicationFieldDefinition, ResponseInput } from '@/lib/admissions/application-fields'
import type { CourseApplication } from '@/lib/admissions/applications'
import { isApplicationEditable } from '@/lib/admissions/constants'

type RequirementsProfile = {
  id: string
  title: string
  version: number
  courseLevelLabel: string
  targetLearners: string | null
  entryPrerequisites: string | null
  acceptableAlternatives: string | null
  competencies: Array<{
    id: string
    code: string
    label: string
    description: string | null
    isRequired: boolean
    essentialSafetyOrFoundation: boolean
  }>
  evidenceRequirements: Array<{
    id: string
    documentType: string
    label: string
    guidance: string | null
    isRequired: boolean
  }>
  fields: ApplicationFieldDefinition[]
}

type FieldState = {
  answerKind: ResponseInput['answerKind']
  answerText: string
  answerChoice: string
}

function initialFieldState(
  field: ApplicationFieldDefinition,
  application: CourseApplication | null
): FieldState {
  const existing = application?.responses.find((r) => r.fieldKey === field.key)
  if (existing) {
    return {
      answerKind: existing.answerKind as ResponseInput['answerKind'],
      answerText: existing.answerText ?? '',
      answerChoice: existing.answerChoice ?? '',
    }
  }
  if (field.input === 'yes_no') {
    return { answerKind: 'yes_no', answerText: '', answerChoice: '' }
  }
  if (field.input === 'select') {
    return { answerKind: 'choice', answerText: '', answerChoice: '' }
  }
  return { answerKind: 'text', answerText: '', answerChoice: '' }
}

export function StudentCourseApplicationForm({
  courseId,
  courseTitle,
  requirements,
  initialApplication,
  user,
}: {
  courseId: string
  courseTitle: string
  requirements: RequirementsProfile
  initialApplication: CourseApplication | null
  user: { firstName?: string; lastName?: string; email: string }
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [application, setApplication] = useState(initialApplication)
  const [phone, setPhone] = useState(initialApplication?.applicantPhone ?? '')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [uploadingRequirementId, setUploadingRequirementId] = useState<string | null>(null)

  const fields = requirements.fields
  const [fieldState, setFieldState] = useState<Record<string, FieldState>>(() => {
    const next: Record<string, FieldState> = {}
    for (const field of fields) {
      next[field.key] = initialFieldState(field, initialApplication)
    }
    return next
  })

  const editable = !application || isApplicationEditable(application.status)
  const applicantName = useMemo(
    () =>
      application?.applicantName ||
      [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
      '',
    [application?.applicantName, user.firstName, user.lastName]
  )

  function updateField(key: string, patch: Partial<FieldState>) {
    setFieldState((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }))
  }

  function buildResponses(): ResponseInput[] {
    return fields.map((field) => {
      const state = fieldState[field.key]
      return {
        fieldKey: field.key,
        answerKind: state.answerKind,
        answerText: state.answerText,
        answerChoice: state.answerChoice,
      }
    })
  }

  function ensureApplication(): Promise<CourseApplication> {
    if (application) return Promise.resolve(application)
    return startCourseApplicationAction({ courseId, applicantPhone: phone }).then((result) => {
      if (!result.ok) throw new Error(result.error)
      setApplication(result.application)
      return result.application
    })
  }

  function handleSave() {
    setError(null)
    setMessage(null)
    startTransition(async () => {
      try {
        const app = await ensureApplication()
        const result = await saveMyApplicationResponsesAction({
          applicationId: app.id,
          responses: buildResponses(),
          contact: {
            applicantName,
            applicantEmail: user.email,
            applicantPhone: phone,
          },
        })
        if (!result.ok) {
          setError(result.error)
          return
        }
        setApplication(result.application)
        setMessage('Draft saved.')
        router.refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not save draft')
      }
    })
  }

  function handleSubmit() {
    setError(null)
    setMessage(null)
    startTransition(async () => {
      try {
        const app = await ensureApplication()
        const saved = await saveMyApplicationResponsesAction({
          applicationId: app.id,
          responses: buildResponses(),
          contact: {
            applicantName,
            applicantEmail: user.email,
            applicantPhone: phone,
          },
        })
        if (!saved.ok) {
          setError(saved.error)
          return
        }
        const submitted = await submitMyApplicationAction({
          applicationId: saved.application.id,
          contact: {
            applicantName,
            applicantEmail: user.email,
            applicantPhone: phone,
          },
        })
        if (!submitted.ok) {
          setError(submitted.error)
          return
        }
        setApplication(submitted.application)
        setMessage('Application submitted for academic review.')
        router.refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not submit application')
      }
    })
  }

  function handleWithdraw() {
    if (!application) return
    setError(null)
    startTransition(async () => {
      const result = await withdrawMyApplicationAction(application.id)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setApplication(result.application)
      setMessage('Application withdrawn.')
      router.refresh()
    })
  }

  async function handleUpload(requirementId: string, documentType: string, file: File | null) {
    if (!file) return
    setError(null)
    setUploadingRequirementId(requirementId)
    try {
      const app = await ensureApplication()
      const form = new FormData()
      form.set('applicationId', app.id)
      form.set('documentType', documentType)
      form.set('evidenceRequirementId', requirementId)
      form.set('file', file)
      const res = await fetch('/api/admissions/evidence/upload', { method: 'POST', body: form })
      const json = await res.json()
      if (!res.ok || !json.ok) {
        setError(json.error || 'Upload failed')
        return
      }
      const refreshed = await reloadApplicationAction(app.id)
      if (refreshed.ok) setApplication(refreshed.application)
      setMessage('Evidence uploaded.')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploadingRequirementId(null)
    }
  }

  async function handleDeleteEvidence(evidenceId: string) {
    if (!application) return
    setError(null)
    startTransition(async () => {
      const result = await deleteMyApplicationEvidenceAction({
        applicationId: application.id,
        evidenceId,
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setApplication({
        ...application,
        evidence: application.evidence.filter((e) => e.id !== evidenceId),
      })
      setMessage('Evidence removed.')
    })
  }

  async function handleDownload(evidenceId: string) {
    const result = await getMyApplicationEvidenceDownloadUrlAction(evidenceId)
    if (!result.ok) {
      setError(result.error)
      return
    }
    window.open(result.url, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
        <p className="font-medium text-slate-900">{courseTitle}</p>
        <p className="mt-1">
          Profile: {requirements.title} (v{requirements.version}). Payment and classroom access happen
          only after academic review — not from this form.
        </p>
        {application ? (
          <p className="mt-2">
            Status: <span className="font-semibold">{application.statusLabel}</span>
            {application.submittedAt
              ? ` · submitted ${new Date(application.submittedAt).toLocaleString()}`
              : null}
          </p>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          {error}
        </div>
      ) : null}
      {message ? (
        <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-900">
          {message}
        </div>
      ) : null}

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white px-4 py-4">
        <h2 className="text-base font-semibold text-slate-900">Contact</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-slate-700">
            Full name
            <input
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              value={applicantName}
              disabled
              readOnly
            />
          </label>
          <label className="text-sm text-slate-700">
            Email
            <input
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              value={user.email}
              disabled
              readOnly
            />
          </label>
          <label className="text-sm text-slate-700 sm:col-span-2">
            Phone
            <input
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={!editable || pending}
              placeholder="Include country code if possible"
            />
          </label>
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white px-4 py-4">
        <h2 className="text-base font-semibold text-slate-900">Learning journey</h2>
        {fields.map((field) => {
          const state = fieldState[field.key]
          return (
            <div key={field.key} className="space-y-2 border-t border-slate-100 pt-4 first:border-0 first:pt-0">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{field.label}</h3>
                <p className="text-xs text-slate-600 mt-0.5">{field.description}</p>
              </div>

              {field.allowNone ? (
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={state.answerKind === 'none'}
                    disabled={!editable || pending}
                    onChange={(e) =>
                      updateField(field.key, {
                        answerKind: e.target.checked ? 'none' : field.input === 'select' ? 'choice' : 'text',
                        answerText: e.target.checked ? '' : state.answerText,
                      })
                    }
                  />
                  None / no experience / no formal qualification
                </label>
              ) : null}

              {state.answerKind === 'none' || state.answerKind === 'not_applicable' ? null : field.input ===
                'yes_no' ? (
                <div className="flex gap-4 text-sm">
                  {(['yes', 'no'] as const).map((value) => (
                    <label key={value} className="flex items-center gap-2 text-slate-700">
                      <input
                        type="radio"
                        name={field.key}
                        checked={state.answerChoice === value}
                        disabled={!editable || pending}
                        onChange={() =>
                          updateField(field.key, { answerKind: 'yes_no', answerChoice: value })
                        }
                      />
                      {value === 'yes' ? 'Yes' : 'No'}
                    </label>
                  ))}
                </div>
              ) : field.input === 'select' ? (
                <select
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  value={state.answerChoice}
                  disabled={!editable || pending}
                  onChange={(e) =>
                    updateField(field.key, { answerKind: 'choice', answerChoice: e.target.value })
                  }
                >
                  <option value="">Select…</option>
                  {(field.choices ?? []).map((choice) => (
                    <option key={choice.value} value={choice.value}>
                      {choice.label}
                    </option>
                  ))}
                </select>
              ) : (
                <textarea
                  className="min-h-[96px] w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  value={state.answerText}
                  disabled={!editable || pending}
                  onChange={(e) =>
                    updateField(field.key, { answerKind: 'text', answerText: e.target.value })
                  }
                  placeholder="Write your answer…"
                />
              )}
            </div>
          )
        })}
      </section>

      {requirements.evidenceRequirements.length > 0 ? (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white px-4 py-4">
          <h2 className="text-base font-semibold text-slate-900">Supporting evidence</h2>
          <p className="text-sm text-slate-600">
            Upload only what the profile asks for. Files are stored privately and shared with reviewers via
            signed links.
          </p>
          {requirements.evidenceRequirements.map((req) => {
            const files =
              application?.evidence.filter((e) => e.evidenceRequirementId === req.id) ?? []
            return (
              <div key={req.id} className="rounded-lg border border-slate-100 px-3 py-3 space-y-2">
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    {req.label}
                    {req.isRequired ? '' : ' (optional)'}
                  </p>
                  {req.guidance ? <p className="text-xs text-slate-600 mt-0.5">{req.guidance}</p> : null}
                </div>
                {files.map((file) => (
                  <div
                    key={file.id}
                    className="flex flex-wrap items-center gap-2 text-sm text-slate-700"
                  >
                    <span>{file.originalFilename}</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleDownload(file.id)}
                    >
                      Download
                    </Button>
                    {editable ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={pending}
                        onClick={() => handleDeleteEvidence(file.id)}
                      >
                        Remove
                      </Button>
                    ) : null}
                  </div>
                ))}
                {editable ? (
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,application/pdf,image/*"
                    disabled={pending || uploadingRequirementId === req.id}
                    onChange={(e) =>
                      handleUpload(req.id, req.documentType, e.target.files?.[0] ?? null)
                    }
                  />
                ) : null}
              </div>
            )
          })}
        </section>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {editable ? (
          <>
            <Button type="button" variant="outline" disabled={pending} onClick={handleSave}>
              Save draft
            </Button>
            <Button
              type="button"
              className="bg-[var(--brand-navy)] text-white hover:bg-[var(--brand-navy)]/90"
              disabled={pending}
              onClick={handleSubmit}
            >
              Submit application
            </Button>
          </>
        ) : null}
        {application &&
        !['withdrawn', 'direct_admission', 'conditional_admission', 'foundation_route', 'not_suitable'].includes(
          application.status
        ) ? (
          <Button type="button" variant="ghost" disabled={pending} onClick={handleWithdraw}>
            Withdraw
          </Button>
        ) : null}
      </div>
    </div>
  )
}
