import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getCourseById } from '@/lib/platform/queries'
import { getCurrentUser } from '@/app/actions/auth-service'
import { getMyCourseApplicationAction } from '@/app/actions/student-admission-applications'
import { StudentPortalShell } from '@/components/student/student-portal-shell'
import { AdmissionRequirementsSummary } from '@/components/admissions/admission-requirements-summary'
import { StudentCourseApplicationForm } from '@/components/admissions/student-course-application-form'
import { Button } from '@/components/ui/button'

export default async function StudentCourseApplyPage({
  params,
}: {
  params: Promise<{ courseId: string }>
}) {
  const { courseId } = await params
  const course = await getCourseById(courseId)
  if (!course || course.status !== 'published') {
    redirect('/student/courses')
  }

  const user = await getCurrentUser()
  if (!user?.id) {
    redirect(`/auth/login?redirect=${encodeURIComponent(`/student/courses/${courseId}/apply`)}`)
  }
  if (user.role !== 'student' && user.role !== 'registered') {
    redirect('/student/dashboard')
  }

  const result = await getMyCourseApplicationAction(courseId)
  if (!result.ok || !('requirements' in result) || !result.requirements.requiresApplication) {
    redirect(`/student/courses/${courseId}/enroll`)
  }

  const profile = result.requirements.profile!
  const userName = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email

  return (
    <StudentPortalShell userName={userName}>
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="rounded-xl text-on-dark bg-[var(--brand-navy)] px-6 py-8">
          <p className="text-white/80 text-sm mb-1">Admission application</p>
          <h1 className="text-2xl font-bold text-white">{course.title}</h1>
          <p className="text-white/90 mt-2 text-sm">
            Answer the learning-journey questions before enrolment. Reviewers assess readiness — you
            cannot self-approve access.
          </p>
        </div>

        <Link href="/student/courses">
          <Button variant="ghost" size="sm" className="text-slate-800 hover:text-slate-950">
            ← Back to programmes
          </Button>
        </Link>

        <AdmissionRequirementsSummary
          title={profile.title}
          courseLevelLabel={profile.courseLevelLabel}
          targetLearners={profile.targetLearners}
          entryPrerequisites={profile.entryPrerequisites}
          acceptableAlternatives={profile.acceptableAlternatives}
          competencies={profile.competencies}
          evidenceRequirements={profile.evidenceRequirements}
          compact
        />

        <StudentCourseApplicationForm
          courseId={courseId}
          courseTitle={course.title}
          requirements={profile}
          initialApplication={result.application}
          user={{
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
          }}
        />
      </div>
    </StudentPortalShell>
  )
}
