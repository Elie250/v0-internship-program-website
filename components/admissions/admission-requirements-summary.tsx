import Link from 'next/link'
import { Button } from '@/components/ui/button'

export type AdmissionRequirementsSummaryProps = {
  title: string
  courseLevelLabel: string
  targetLearners: string | null
  entryPrerequisites: string | null
  acceptableAlternatives: string | null
  competencies: Array<{
    label: string
    description: string | null
    isRequired: boolean
    essentialSafetyOrFoundation: boolean
  }>
  evidenceRequirements: Array<{
    label: string
    guidance: string | null
    isRequired: boolean
  }>
  applyHref?: string | null
  compact?: boolean
}

export function AdmissionRequirementsSummary({
  title,
  courseLevelLabel,
  targetLearners,
  entryPrerequisites,
  acceptableAlternatives,
  competencies,
  evidenceRequirements,
  applyHref,
  compact = false,
}: AdmissionRequirementsSummaryProps) {
  return (
    <section
      className={`rounded-xl border border-slate-200 bg-white ${compact ? 'px-4 py-4' : 'px-5 py-5'} space-y-4`}
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Entry requirements · {courseLevelLabel}
        </p>
        <h2 className={`font-semibold text-slate-900 ${compact ? 'text-base mt-1' : 'text-lg mt-1'}`}>
          {title}
        </h2>
        <p className="text-sm text-slate-600 mt-2">
          Complete the learning-journey application before payment or enrolment. Formal certificates are
          not universally mandatory — you may report no experience where allowed.
        </p>
      </div>

      {targetLearners ? (
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Who this programme is for</h3>
          <p className="text-sm text-slate-700 mt-1 whitespace-pre-wrap">{targetLearners}</p>
        </div>
      ) : null}

      {entryPrerequisites ? (
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Entry prerequisites</h3>
          <p className="text-sm text-slate-700 mt-1 whitespace-pre-wrap">{entryPrerequisites}</p>
        </div>
      ) : null}

      {acceptableAlternatives ? (
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Acceptable alternatives</h3>
          <p className="text-sm text-slate-700 mt-1 whitespace-pre-wrap">{acceptableAlternatives}</p>
        </div>
      ) : null}

      {competencies.length > 0 ? (
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Entry competencies assessed</h3>
          <ul className="mt-2 space-y-2">
            {competencies.map((c) => (
              <li key={c.label} className="text-sm text-slate-700">
                <span className="font-medium text-slate-900">{c.label}</span>
                {c.essentialSafetyOrFoundation ? (
                  <span className="ml-2 text-xs text-amber-800">Essential</span>
                ) : null}
                {c.description ? (
                  <span className="block text-slate-600 mt-0.5">{c.description}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {evidenceRequirements.length > 0 ? (
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Supporting evidence</h3>
          <ul className="mt-2 space-y-2">
            {evidenceRequirements.map((e) => (
              <li key={e.label} className="text-sm text-slate-700">
                <span className="font-medium text-slate-900">
                  {e.label}
                  {e.isRequired ? '' : ' (optional)'}
                </span>
                {e.guidance ? (
                  <span className="block text-slate-600 mt-0.5">{e.guidance}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {applyHref ? (
        <Link href={applyHref}>
          <Button className="bg-[var(--brand-navy)] text-white hover:bg-[var(--brand-navy)]/90">
            Start application
          </Button>
        </Link>
      ) : null}
    </section>
  )
}
