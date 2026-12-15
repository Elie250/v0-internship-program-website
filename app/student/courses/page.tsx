'use client'

import { useEffect, useState, useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { getStudentPortalData, type StudentPortalData } from '@/app/actions/student-learning'
import { StudentPortalShell } from '@/components/student/student-portal-shell'
import { StudentBrowseCourses } from '@/components/student/student-browse-courses'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  CAREER_PROGRAM_TYPES,
  PROGRAM_TYPE_LABELS,
  STUDENT_TRACKS,
  type ProgramType,
  type StudentTrackId,
} from '@/lib/enrollment/program-types'

function parseTrack(value: string | null): StudentTrackId {
  if (value === 'internship' || value === 'career') return value
  return 'training'
}

export default function StudentCoursesPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const track = parseTrack(searchParams.get('track'))
  const programType = (searchParams.get('type') as ProgramType | null) ?? null
  const [portal, setPortal] = useState<StudentPortalData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const catalogOptions = useMemo(() => {
    if (programType && CAREER_PROGRAM_TYPES.includes(programType)) {
      return { catalogProgramType: programType }
    }
    return { catalogTrack: track }
  }, [track, programType])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    const timeout = window.setTimeout(() => {
      if (cancelled) return
      setError('Programmes are taking too long to load. Refresh the page and try again.')
      setLoading(false)
    }, 45000)

    getStudentPortalData(catalogOptions)
      .then((result) => {
        if (cancelled) return
        if (!result.success) {
          if (result.error.includes('log in')) {
            router.push(`/auth/login?redirect=/student/courses?track=${track}`)
            return
          }
          setError(result.error)
        } else {
          setPortal(result.data)
        }
        setLoading(false)
      })
      .catch(() => {
        if (cancelled) return
        setError('Programmes could not load. Refresh the page and try again.')
        setLoading(false)
      })
      .finally(() => {
        window.clearTimeout(timeout)
      })

    return () => {
      cancelled = true
      window.clearTimeout(timeout)
    }
  }, [router, track, programType, catalogOptions])

  if (loading) {
    return (
      <StudentPortalShell userName="Learner">
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-2">
          <p className="text-lg font-semibold text-slate-900">Loading programmes</p>
          <p className="text-sm text-slate-600">Checking published courses and enrollment options…</p>
        </div>
      </StudentPortalShell>
    )
  }

  if (error || !portal) {
    return (
      <StudentPortalShell userName="Learner">
        <div className="max-w-lg mx-auto rounded-xl border border-slate-200 bg-white p-6 text-center space-y-3">
          <h1 className="text-xl font-bold text-slate-900">Programmes could not load</h1>
          <p className="text-sm text-slate-600">{error || 'Sign in again, then reopen Programs.'}</p>
          <Link href="/auth/login"><Button className="bg-[var(--brand-navy)] text-white">Log in</Button></Link>
        </div>
      </StudentPortalShell>
    )
  }

  const userName =
    [portal.user.firstName, portal.user.lastName].filter(Boolean).join(' ') || portal.user.email

  const trackMeta = STUDENT_TRACKS.find((t) => t.id === track) ?? STUDENT_TRACKS[0]

  return (
    <StudentPortalShell userName={userName}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Choose a programme</h1>
          <p className="text-slate-600 mt-1 text-sm">
            Pick training, internship, or career programmes. Paid programmes require MoMo verification;
            free programmes unlock instantly.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {STUDENT_TRACKS.map((item) => (
            <Link
              key={item.id}
              href={`/student/courses?track=${item.id}`}
              className={cn(
                'rounded-lg border px-4 py-2 text-sm font-medium no-underline hover:no-underline transition',
                track === item.id && !programType
                  ? 'bg-[var(--brand-navy)] text-white border-[var(--brand-navy)]'
                  : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300'
              )}
            >
              {item.label}
            </Link>
          ))}
        </div>

        {track === 'career' ? (
          <div className="flex flex-wrap gap-2">
            <Link
              href="/student/courses?track=career"
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium no-underline hover:no-underline',
                !programType
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200'
              )}
            >
              All career
            </Link>
            {CAREER_PROGRAM_TYPES.map((type) => (
              <Link
                key={type}
                href={`/student/courses?track=career&type=${type}`}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium no-underline hover:no-underline',
                  programType === type
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200'
                )}
              >
                {PROGRAM_TYPE_LABELS[type]}
              </Link>
            ))}
          </div>
        ) : null}

        <StudentBrowseCourses
          courses={portal.catalogCourses}
          enrollEligibility={portal.enrollEligibility}
          heading={programType ? PROGRAM_TYPE_LABELS[programType] : trackMeta.label}
        />
      </div>
    </StudentPortalShell>
  )
}
