'use server'

import { requireAdminPermission, getAdminSession } from '@/app/actions/admin-context'
import { PERMISSIONS } from '@/lib/admin/permissions'
import {
  createDraftAdmissionProfile,
  ensurePlcDraftAdmissionProfile,
  getAdmissionProfile,
  listAdmissionProfiles,
  publishAdmissionProfile,
  updateDraftAdmissionProfile,
  type AdmissionProfileDraftInput,
} from '@/lib/admissions/profiles'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

async function actorFromSession() {
  const session = await getAdminSession()
  return {
    id: session?.user.id ?? null,
    email: session?.user.email ?? null,
    role: session?.user.role ?? null,
  }
}

export async function listAdmissionProfilesAction() {
  await requireAdminPermission(PERMISSIONS.LEARNING_PROGRAMS)
  return listAdmissionProfiles()
}

export async function listCoursesForAdmissionProfilesAction() {
  await requireAdminPermission(PERMISSIONS.LEARNING_PROGRAMS)
  if (!supabaseAdmin) return { ok: false as const, error: 'Database not configured' }
  const { data, error } = await supabaseAdmin
    .from('courses')
    .select('id, title, status')
    .order('title', { ascending: true })
  if (error) return { ok: false as const, error: error.message }
  return {
    ok: true as const,
    courses: (data ?? []).map((row) => ({
      id: String(row.id),
      title: String(row.title),
      status: String(row.status ?? 'draft'),
    })),
  }
}

export async function getAdmissionProfileAction(profileId: string) {
  await requireAdminPermission(PERMISSIONS.LEARNING_PROGRAMS)
  return getAdmissionProfile(profileId)
}

export async function createDraftAdmissionProfileAction(input: AdmissionProfileDraftInput) {
  await requireAdminPermission(PERMISSIONS.LEARNING_PROGRAMS)
  const actor = await actorFromSession()
  return createDraftAdmissionProfile(input, actor)
}

export async function updateDraftAdmissionProfileAction(
  profileId: string,
  input: Omit<AdmissionProfileDraftInput, 'courseId'>
) {
  await requireAdminPermission(PERMISSIONS.LEARNING_PROGRAMS)
  const actor = await actorFromSession()
  return updateDraftAdmissionProfile(profileId, input, actor)
}

export async function publishAdmissionProfileAction(profileId: string) {
  await requireAdminPermission(PERMISSIONS.LEARNING_PROGRAMS)
  const actor = await actorFromSession()
  return publishAdmissionProfile(profileId, actor)
}

export async function ensurePlcDraftAdmissionProfileAction() {
  await requireAdminPermission(PERMISSIONS.LEARNING_PROGRAMS)
  const actor = await actorFromSession()
  return ensurePlcDraftAdmissionProfile(actor)
}
