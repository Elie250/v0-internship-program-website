'use client'

import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { AdminSectionHeader } from '@/components/admin/admin-section-header'
import {
  createDraftAdmissionProfileAction,
  ensurePlcDraftAdmissionProfileAction,
  getAdmissionProfileAction,
  listAdmissionProfilesAction,
  listCoursesForAdmissionProfilesAction,
  publishAdmissionProfileAction,
  updateDraftAdmissionProfileAction,
} from '@/app/actions/admin-admission-profiles'
import {
  ADMISSION_COURSE_LEVEL_LABELS,
  ADMISSION_COURSE_LEVELS,
  ADMISSION_PROFILE_STATUS_LABELS,
  DIAGNOSTIC_ASSESSMENT_MODES,
  PLC_PILOT_COURSE_ID,
  PLC_PILOT_PUBLISH_ALLOWED,
  type AdmissionCourseLevel,
  type DiagnosticAssessmentMode,
} from '@/lib/admissions/constants'
import type { AdmissionProfile, AdmissionProfileListItem } from '@/lib/admissions/profiles'
import { PLC_PILOT_PROFILE_SEED } from '@/lib/admissions/plc-pilot-profile'

type CourseOption = { id: string; title: string; status: string }

type DraftForm = {
  courseId: string
  title: string
  courseLevel: AdmissionCourseLevel
  targetLearners: string
  entryPrerequisites: string
  acceptableAlternatives: string
  reviewerGuidance: string
  diagnosticAssessmentMode: DiagnosticAssessmentMode
  notes: string
  competenciesText: string
}

function competenciesToText(profile: AdmissionProfile): string {
  return profile.competencies
    .map((item) => {
      const flags = [
        item.isRequired ? 'required' : 'optional',
        item.essentialSafetyOrFoundation ? 'essential' : null,
      ]
        .filter(Boolean)
        .join(',')
      return `${item.code} | ${item.label} | ${item.description ?? ''} | ${flags}`
    })
    .join('\n')
}

function parseCompetenciesText(text: string) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const [code, label, description, flagsRaw] = line.split('|').map((part) => part.trim())
      const flags = (flagsRaw ?? '').toLowerCase()
      return {
        code: code || `competency_${index + 1}`,
        label: label || code || `Competency ${index + 1}`,
        description: description || null,
        sortOrder: index + 1,
        isRequired: !flags.includes('optional'),
        essentialSafetyOrFoundation: flags.includes('essential'),
      }
    })
}

function emptyForm(courseId = ''): DraftForm {
  return {
    courseId,
    title: '',
    courseLevel: 'intermediate',
    targetLearners: '',
    entryPrerequisites: '',
    acceptableAlternatives: '',
    reviewerGuidance: '',
    diagnosticAssessmentMode: 'none',
    notes: '',
    competenciesText: '',
  }
}

function formFromProfile(profile: AdmissionProfile): DraftForm {
  return {
    courseId: profile.courseId,
    title: profile.title,
    courseLevel: profile.courseLevel,
    targetLearners: profile.targetLearners ?? '',
    entryPrerequisites: profile.entryPrerequisites ?? '',
    acceptableAlternatives: profile.acceptableAlternatives ?? '',
    reviewerGuidance: profile.reviewerGuidance ?? '',
    diagnosticAssessmentMode: profile.diagnosticAssessmentMode,
    notes: profile.notes ?? '',
    competenciesText: competenciesToText(profile),
  }
}

function statusBadge(status: AdmissionProfileListItem['status']) {
  if (status === 'published') return 'default'
  if (status === 'archived') return 'secondary'
  return 'outline'
}

export default function AdmissionProfileManagement() {
  const [profiles, setProfiles] = useState<AdmissionProfileListItem[]>([])
  const [courses, setCourses] = useState<CourseOption[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [profile, setProfile] = useState<AdmissionProfile | null>(null)
  const [form, setForm] = useState<DraftForm>(emptyForm())
  const [warning, setWarning] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [creating, setCreating] = useState(false)

  const selectedIsDraft = profile?.status === 'draft'
  const selectedIsPlc = profile?.courseId === PLC_PILOT_COURSE_ID
  const publishBlockedForPlc = selectedIsPlc && !PLC_PILOT_PUBLISH_ALLOWED

  const courseOptions = useMemo(() => courses, [courses])

  async function refreshList(keepId?: string | null) {
    const [listResult, coursesResult] = await Promise.all([
      listAdmissionProfilesAction(),
      listCoursesForAdmissionProfilesAction(),
    ])
    if (!listResult.ok) {
      setError(listResult.error)
      setLoading(false)
      return
    }
    if (coursesResult.ok) setCourses(coursesResult.courses)
    setProfiles(listResult.profiles)
    setWarning(listResult.warning ?? null)
    setLoading(false)
    const nextId =
      keepId && listResult.profiles.some((item) => item.id === keepId)
        ? keepId
        : listResult.profiles[0]?.id ?? null
    setSelectedId(nextId)
  }

  async function loadProfile(id: string) {
    const result = await getAdmissionProfileAction(id)
    if (!result.ok) {
      setError(result.error)
      setProfile(null)
      return
    }
    setProfile(result.profile)
    setForm(formFromProfile(result.profile))
  }

  useEffect(() => {
    void refreshList()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!selectedId) {
      setProfile(null)
      return
    }
    void loadProfile(selectedId)
  }, [selectedId])

  async function handleEnsurePlcDraft() {
    setSaving(true)
    setError('')
    setSuccess('')
    const result = await ensurePlcDraftAdmissionProfileAction()
    setSaving(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    if (result.profile.status !== 'draft') {
      setError('PLC profile is not draft after ensure — stopping.')
      return
    }
    setSuccess(result.created ? 'Created PLC draft admission profile (unpublished).' : 'Loaded existing PLC draft profile.')
    await refreshList(result.profile.id)
  }

  async function handleSaveDraft() {
    setSaving(true)
    setError('')
    setSuccess('')
    const competencies = parseCompetenciesText(form.competenciesText)
    if (!competencies.length) {
      setSaving(false)
      setError('Add at least one competency line: code | label | description | required,essential')
      return
    }

    if (profile && selectedIsDraft) {
      const result = await updateDraftAdmissionProfileAction(profile.id, {
        title: form.title,
        courseLevel: form.courseLevel,
        targetLearners: form.targetLearners,
        entryPrerequisites: form.entryPrerequisites,
        acceptableAlternatives: form.acceptableAlternatives,
        reviewerGuidance: form.reviewerGuidance,
        diagnosticAssessmentMode: form.diagnosticAssessmentMode,
        notes: form.notes,
        competencies,
        evidenceRequirements: profile.evidenceRequirements.map((item) => ({
          documentType: item.documentType,
          label: item.label,
          guidance: item.guidance,
          isRequired: item.isRequired,
          sortOrder: item.sortOrder,
        })),
        outcomeGuidance: profile.outcomeGuidance.map((item) => ({
          outcome: item.outcome,
          guidance: item.guidance,
          sortOrder: item.sortOrder,
        })),
      })
      setSaving(false)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setSuccess('Draft admission profile saved.')
      setProfile(result.profile)
      await refreshList(result.profile.id)
      return
    }

    const result = await createDraftAdmissionProfileAction({
      courseId: form.courseId,
      title: form.title,
      courseLevel: form.courseLevel,
      targetLearners: form.targetLearners,
      entryPrerequisites: form.entryPrerequisites,
      acceptableAlternatives: form.acceptableAlternatives,
      reviewerGuidance: form.reviewerGuidance,
      diagnosticAssessmentMode: form.diagnosticAssessmentMode,
      notes: form.notes,
      competencies,
      evidenceRequirements: PLC_PILOT_PROFILE_SEED.evidenceRequirements.map((item) => ({
        documentType: item.documentType,
        label: item.label,
        guidance: item.guidance,
        isRequired: item.isRequired,
        sortOrder: item.sortOrder,
      })),
      outcomeGuidance: PLC_PILOT_PROFILE_SEED.outcomeGuidance.map((item) => ({
        outcome: item.outcome,
        guidance: item.guidance,
        sortOrder: item.sortOrder,
      })),
    })
    setSaving(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setSuccess('Draft admission profile created.')
    setCreating(false)
    await refreshList(result.profile.id)
  }

  async function handlePublish() {
    if (!profile) return
    if (publishBlockedForPlc) {
      setError('PLC admission profile publish requires separate management authorization.')
      return
    }
    if (
      !window.confirm(
        'Publishing activates the new admission workflow for new applicants on this course. Continue?'
      )
    ) {
      return
    }
    setSaving(true)
    setError('')
    setSuccess('')
    const result = await publishAdmissionProfileAction(profile.id)
    setSaving(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setSuccess('Admission profile published.')
    setProfile(result.profile)
    await refreshList(result.profile.id)
  }

  return (
    <div className="space-y-6">
      <AdminSectionHeader
        title="Admission profiles"
        description="Course-specific entry requirements. Only a published profile activates the new applicant workflow. The PLC pilot profile must remain draft until management authorises publication."
      />

      {warning ? (
        <Card>
          <CardContent className="pt-6 text-sm text-amber-900">{warning}</CardContent>
        </Card>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {success ? <p className="text-sm text-emerald-700">{success}</p> : null}

      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => void handleEnsurePlcDraft()} disabled={saving || loading}>
          Ensure PLC draft profile
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setCreating(true)
            setSelectedId(null)
            setProfile(null)
            setForm(emptyForm(PLC_PILOT_COURSE_ID))
          }}
        >
          New draft
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Profiles</CardTitle>
            <CardDescription>Draft, published, and archived versions</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {loading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
            {!loading && profiles.length === 0 ? (
              <p className="text-sm text-muted-foreground">No admission profiles yet.</p>
            ) : null}
            {profiles.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`w-full rounded-md border px-3 py-2 text-left text-sm transition ${
                  selectedId === item.id ? 'border-primary bg-primary/5' : 'hover:bg-muted/40'
                }`}
                onClick={() => {
                  setCreating(false)
                  setSelectedId(item.id)
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium line-clamp-1">{item.courseTitle ?? item.title}</span>
                  <Badge variant={statusBadge(item.status)}>
                    {ADMISSION_PROFILE_STATUS_LABELS[item.status]}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  v{item.version} · {item.competencyCount} competencies
                </p>
              </button>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {creating ? 'New draft profile' : profile ? profile.title : 'Select a profile'}
            </CardTitle>
            <CardDescription>
              {profile
                ? `Status: ${ADMISSION_PROFILE_STATUS_LABELS[profile.status]} · version ${profile.version}`
                : 'Create or select a draft to edit entry requirements.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {(creating || selectedIsDraft) && (
              <>
                {creating ? (
                  <div className="space-y-2">
                    <Label htmlFor="courseId">Course</Label>
                    <select
                      id="courseId"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                      value={form.courseId}
                      onChange={(event) => setForm((prev) => ({ ...prev, courseId: event.target.value }))}
                    >
                      <option value="">Select course</option>
                      {courseOptions.map((course) => (
                        <option key={course.id} value={course.id}>
                          {course.title} ({course.status})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                <div className="space-y-2">
                  <Label htmlFor="title">Profile title</Label>
                  <Input
                    id="title"
                    value={form.title}
                    onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
                  />
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="courseLevel">Course level</Label>
                    <select
                      id="courseLevel"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                      value={form.courseLevel}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          courseLevel: event.target.value as AdmissionCourseLevel,
                        }))
                      }
                    >
                      {ADMISSION_COURSE_LEVELS.map((level) => (
                        <option key={level} value={level}>
                          {ADMISSION_COURSE_LEVEL_LABELS[level]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="diagnostic">Diagnostic assessment</Label>
                    <select
                      id="diagnostic"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                      value={form.diagnosticAssessmentMode}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          diagnosticAssessmentMode: event.target.value as DiagnosticAssessmentMode,
                        }))
                      }
                    >
                      {DIAGNOSTIC_ASSESSMENT_MODES.map((mode) => (
                        <option key={mode} value={mode}>
                          {mode}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {(
                  [
                    ['targetLearners', 'Target learners'],
                    ['entryPrerequisites', 'Entry prerequisites'],
                    ['acceptableAlternatives', 'Acceptable alternatives'],
                    ['reviewerGuidance', 'Reviewer guidance'],
                    ['notes', 'Notes'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className="space-y-2">
                    <Label htmlFor={key}>{label}</Label>
                    <Textarea
                      id={key}
                      rows={3}
                      value={form[key]}
                      onChange={(event) => setForm((prev) => ({ ...prev, [key]: event.target.value }))}
                    />
                  </div>
                ))}

                <div className="space-y-2">
                  <Label htmlFor="competencies">Entry competencies</Label>
                  <p className="text-xs text-muted-foreground">
                    One per line: <code>code | label | description | required,essential</code>
                  </p>
                  <Textarea
                    id="competencies"
                    rows={8}
                    value={form.competenciesText}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, competenciesText: event.target.value }))
                    }
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button type="button" onClick={() => void handleSaveDraft()} disabled={saving}>
                    {profile ? 'Save draft' : 'Create draft'}
                  </Button>
                  {profile && selectedIsDraft ? (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void handlePublish()}
                      disabled={saving || publishBlockedForPlc}
                      title={
                        publishBlockedForPlc
                          ? 'PLC publish blocked until management authorises it'
                          : 'Publish profile'
                      }
                    >
                      Publish
                    </Button>
                  ) : null}
                </div>
                {publishBlockedForPlc ? (
                  <p className="text-sm text-amber-800">
                    PLC pilot publish is blocked in application code (`PLC_PILOT_PUBLISH_ALLOWED =
                    false`). The profile remains draft and does not activate the new admission
                    workflow.
                  </p>
                ) : null}
              </>
            )}

            {profile && !selectedIsDraft ? (
              <div className="space-y-3 text-sm">
                <p>
                  This version is <strong>{ADMISSION_PROFILE_STATUS_LABELS[profile.status]}</strong> and
                  cannot be edited in place.
                </p>
                <p className="text-muted-foreground">{profile.reviewerGuidance}</p>
                <ul className="list-disc space-y-1 pl-5">
                  {profile.competencies.map((item) => (
                    <li key={item.id}>
                      {item.label}
                      {item.essentialSafetyOrFoundation ? ' (essential)' : ''}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
