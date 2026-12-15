import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()

test('migration 108 creates versioned admission profile tables with deny-all RLS', () => {
  const sql = readFileSync(join(root, 'scripts/108-course-admission-profiles.sql'), 'utf8')
  assert.match(sql, /CREATE TABLE IF NOT EXISTS course_admission_profiles/)
  assert.match(sql, /course_admission_competencies/)
  assert.match(sql, /course_admission_evidence_requirements/)
  assert.match(sql, /course_admission_outcome_guidance/)
  assert.match(sql, /status IN \('draft', 'published', 'archived'\)/)
  assert.match(sql, /course_admission_profiles_one_draft_idx/)
  assert.match(sql, /course_admission_profiles_one_published_idx/)
  assert.match(sql, /essential_safety_or_foundation/)
  assert.match(sql, /diagnostic_assessment_mode/)
  assert.match(sql, /USING \(false\)/)
  assert.match(sql, /WITH CHECK \(false\)/)
  assert.match(sql, /Published and archived admission profiles cannot be modified/)
  assert.doesNotMatch(sql, /DROP TABLE/i)
  assert.doesNotMatch(sql, /ALTER TABLE course_enrollments/i)
  assert.doesNotMatch(sql, /UPDATE course_enrollments/i)
  assert.doesNotMatch(sql, /UPDATE course_content/i)
  assert.doesNotMatch(sql, /INSERT INTO course_admission_profiles[\s\S]*'published'/i)
})

test('migration 109 seeds PLC draft only and never publishes', () => {
  const sql = readFileSync(join(root, 'scripts/109-plc-admission-profile-draft-seed.sql'), 'utf8')
  assert.match(sql, /009a706d-79ab-4f91-b9c2-a8a924d2bf3c/)
  assert.match(sql, /'draft'/)
  assert.match(sql, /elec_principles_safety/)
  assert.match(sql, /elec_components/)
  assert.match(sql, /elec_control_circuits/)
  assert.match(sql, /elec_diagrams/)
  assert.match(sql, /computer_literacy/)
  assert.match(sql, /status <> 'draft'/)
  assert.match(sql, /programme learning outcomes/i)
  assert.match(sql, /VALUES \(\s*v_course_id,\s*1,\s*'draft'/)
  assert.doesNotMatch(sql, /status\s*=\s*'published'/)
  assert.doesNotMatch(sql, /published_at\s*=/)
  assert.doesNotMatch(sql, /,\s*'published'\s*,/)
})

test('migration 110 adds transactional publish RPC', () => {
  const sql = readFileSync(join(root, 'scripts/110-course-admission-profile-publish.sql'), 'utf8')
  assert.match(sql, /publish_course_admission_profile/)
  assert.match(sql, /SECURITY DEFINER/)
  assert.match(sql, /app\.admission_profile_write/)
  assert.match(sql, /status = 'archived'/)
  assert.match(sql, /status = 'published'/)
  assert.doesNotMatch(sql, /009a706d/)
})

test('constants keep PLC publish gate closed and workflow inactive for drafts', async () => {
  const mod = await import('../lib/admissions/constants.ts')
  assert.equal(mod.PLC_PILOT_COURSE_ID, '009a706d-79ab-4f91-b9c2-a8a924d2bf3c')
  assert.equal(mod.PLC_PILOT_PUBLISH_ALLOWED, false)
  assert.equal(mod.profileActivatesAdmissionWorkflow('draft'), false)
  assert.equal(mod.profileActivatesAdmissionWorkflow('published'), true)
  assert.equal(mod.profileActivatesAdmissionWorkflow(null), false)
})

test('PLC pilot seed defines five entry competencies and excludes taught PLC skills as entry', () => {
  const src = readFileSync(join(root, 'lib/admissions/plc-pilot-profile.ts'), 'utf8')
  assert.match(src, /courseLevel: 'intermediate'/)
  assert.match(src, /diagnosticAssessmentMode: 'none'/)
  assert.match(src, /elec_principles_safety/)
  assert.match(src, /elec_components/)
  assert.match(src, /elec_control_circuits/)
  assert.match(src, /elec_diagrams/)
  assert.match(src, /computer_literacy/)
  assert.match(src, /programme learning outcomes/i)
  const seedStart = src.indexOf('export const PLC_PILOT_PROFILE_SEED')
  const competencyBlock = src.slice(
    src.indexOf('competencies:', seedStart),
    src.indexOf('evidenceRequirements:', seedStart)
  )
  assert.doesNotMatch(competencyBlock, /TIA Portal/)
  assert.doesNotMatch(competencyBlock, /Ladder Logic/)
  assert.doesNotMatch(competencyBlock, /HMI\/SCADA/)
  assert.equal((competencyBlock.match(/code: '/g) ?? []).length, 5)
})

test('profiles service blocks PLC publish and does not alter enrol/payment/curriculum paths', () => {
  const src = readFileSync(join(root, 'lib/admissions/profiles.ts'), 'utf8')
  assert.match(src, /PLC_PILOT_PUBLISH_ALLOWED/)
  assert.match(src, /must remain draft/)
  assert.match(src, /publish_course_admission_profile/)
  assert.match(src, /ensurePlcDraftAdmissionProfile/)
  assert.match(src, /status !== 'draft'/)
  assert.doesNotMatch(src, /from\('course_enrollments'\)/)
  assert.doesNotMatch(src, /from\('payments'\)/)
  assert.doesNotMatch(src, /from\('course_content'\)/)
  assert.doesNotMatch(src, /admitEnrollmentById/)
})

test('admin admission actions require learning:programs permission', () => {
  const src = readFileSync(join(root, 'app/actions/admin-admission-profiles.ts'), 'utf8')
  assert.match(src, /LEARNING_PROGRAMS/)
  assert.match(src, /requireAdminPermission/)
  assert.match(src, /ensurePlcDraftAdmissionProfileAction/)
  assert.match(src, /publishAdmissionProfileAction/)
})

test('admin UI and nav wire admission profiles without auto-publish', () => {
  const ui = readFileSync(join(root, 'components/admin/admission-profile-management.tsx'), 'utf8')
  const nav = readFileSync(join(root, 'lib/admin/nav.ts'), 'utf8')
  const section = readFileSync(join(root, 'app/admin/dashboard/[section]/page.tsx'), 'utf8')
  assert.match(ui, /Ensure PLC draft profile/)
  assert.match(ui, /PLC_PILOT_PUBLISH_ALLOWED/)
  assert.match(ui, /must remain draft/)
  assert.match(nav, /admission-profiles/)
  assert.match(nav, /LEARNING_PROGRAMS/)
  assert.match(section, /admission-profile-management/)
})

test('enrol route remains payment-first for legacy courses and gates published profiles', () => {
  const enroll = readFileSync(join(root, 'app/api/learning/enroll/route.ts'), 'utf8')
  assert.match(enroll, /hasPublishedAdmissionProfile/)
  assert.match(enroll, /ADMISSION_APPLICATION_REQUIRED/)
  assert.match(enroll, /payment_pending_review/)
})
