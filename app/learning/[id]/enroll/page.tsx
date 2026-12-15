import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/app/actions/auth-service'
import { hasPublishedAdmissionProfile } from '@/lib/admissions/profiles'

export default async function PublicEnrollRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const user = await getCurrentUser()
  const requiresApplication = await hasPublishedAdmissionProfile(id)
  const target = requiresApplication
    ? `/student/courses/${id}/apply`
    : `/student/courses/${id}/enroll`

  if (user?.role === 'student' || user?.role === 'registered') {
    redirect(target)
  }

  redirect(`/auth/login?redirect=${encodeURIComponent(target)}`)
}
