import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()

test('migration 111 creates applications, responses, evidence with deny-all RLS', () => {
  const sql = readFileSync(join(root, 'scripts/111-course-admission-applications.sql'), 'utf8')
  assert.match(sql, /CREATE TABLE IF NOT EXISTS course_applications/)
  assert.match(sql, /course_application_responses/)
  assert.match(sql, /course_application_evidence/)
  assert.match(sql, /course_applications_one_draft_idx/)
  assert.match(sql, /answer_kind IN \('none', 'not_applicable', 'text', 'choice', 'yes_no'\)/)
  assert.match(sql, /storage_key TEXT NOT NULL/)
  assert.match(sql, /ADD COLUMN IF NOT EXISTS course_application_id/)
  assert.match(sql, /USING \(false\)/)
  assert.match(sql, /WITH CHECK \(false\)/)
  assert.doesNotMatch(sql, /DROP TABLE/i)
  assert.doesNotMatch(sql, /status\s*=\s*'published'/i)
  assert.doesNotMatch(sql, /UPDATE course_content/i)
})

test('PLC publish gate remains closed', async () => {
  const mod = await import('../lib/admissions/constants.ts')
  assert.equal(mod.PLC_PILOT_PUBLISH_ALLOWED, false)
  assert.equal(mod.profileActivatesAdmissionWorkflow('draft'), false)
  assert.equal(mod.profileActivatesAdmissionWorkflow('published'), true)
  assert.equal(mod.isApplicationEditable('draft'), true)
  assert.equal(mod.isApplicationEditable('under_review'), false)
  assert.equal(mod.isApplicationEditable('additional_information_required'), true)
})

test('D-ADM-01 field schema allows none and builds competency fields', async () => {
  const fields = await import('../lib/admissions/application-fields.ts')
  assert.ok(fields.CORE_APPLICATION_FIELDS.some((f) => f.key === 'education' && f.allowNone))
  assert.ok(fields.CORE_APPLICATION_FIELDS.some((f) => f.key === 'experience' && f.allowNone))
  assert.ok(fields.CORE_APPLICATION_FIELDS.some((f) => f.key === 'motivation' && !f.allowNone))

  const noneOk = fields.validateResponseInput(fields.CORE_APPLICATION_FIELDS[0], {
    answerKind: 'none',
  })
  assert.equal(noneOk.ok, true)

  const motivNone = fields.validateResponseInput(
    fields.CORE_APPLICATION_FIELDS.find((f) => f.key === 'motivation')!,
    { answerKind: 'none' }
  )
  assert.equal(motivNone.ok, false)

  const competency = fields.buildCompetencyFieldDefinition({
    code: 'elec_principles_safety',
    label: 'Basic electrical principles and safety',
  })
  assert.equal(competency.key, 'competency:elec_principles_safety')
  assert.equal(competency.allowNone, true)
})

test('evidence storage paths stay under private admissions namespace', async () => {
  const paths = await import('../lib/admissions/storage-paths.ts')
  const key = paths.admissionEvidenceObjectKey('app-1', 'Certificate (copy).pdf')
  assert.match(key, /^admissions\/applications\/app-1\/evidence\//)
  assert.ok(paths.isAdmissionEvidenceStorageKey(key, 'app-1'))
  assert.equal(paths.isAdmissionEvidenceStorageKey(key, 'other'), false)
  assert.equal(paths.isAdmissionEvidenceStorageKey('../etc/passwd', 'app-1'), false)
})

test('applications service submits to under_review and does not admit enrolments', () => {
  const src = readFileSync(join(root, 'lib/admissions/applications.ts'), 'utf8')
  assert.match(src, /status: 'under_review'/)
  assert.match(src, /ensureDraftApplication/)
  assert.match(src, /submitApplication/)
  assert.doesNotMatch(src, /admitEnrollmentById/)
  assert.doesNotMatch(src, /from\('payments'\)/)
  assert.doesNotMatch(src, /from\('course_content'\)/)
})

test('evidence upload validates private storage and authenticated path', () => {
  const src = readFileSync(join(root, 'lib/admissions/evidence.ts'), 'utf8')
  assert.match(src, /createSignedGetUrl/)
  assert.match(src, /admissionEvidenceObjectKey/)
  assert.match(src, /isAdmissionEvidenceStorageKey/)
  assert.doesNotMatch(src, /getPublicUrl/)
})

test('enrol API blocks published-profile courses', () => {
  const enroll = readFileSync(join(root, 'app/api/learning/enroll/route.ts'), 'utf8')
  assert.match(enroll, /hasPublishedAdmissionProfile/)
  assert.match(enroll, /ADMISSION_APPLICATION_REQUIRED/)
  assert.match(enroll, /applyHref/)
})

test('student apply UI and catalogue wire apply action', () => {
  const form = readFileSync(
    join(root, 'components/admissions/student-course-application-form.tsx'),
    'utf8'
  )
  const page = readFileSync(join(root, 'app/student/courses/[courseId]/apply/page.tsx'), 'utf8')
  const enrollPage = readFileSync(
    join(root, 'app/student/courses/[courseId]/enroll/page.tsx'),
    'utf8'
  )
  const portal = readFileSync(join(root, 'app/actions/student-learning.ts'), 'utf8')
  assert.match(form, /None \/ no experience/)
  assert.match(form, /Submit application/)
  assert.match(page, /AdmissionRequirementsSummary/)
  assert.match(enrollPage, /getPublishedAdmissionProfileForCourse/)
  assert.match(enrollPage, /\/apply/)
  assert.match(portal, /action: 'apply'/)
  assert.match(portal, /listPublishedAdmissionProfileCourseIds/)
})

test('staff read-only applications UI is permission gated', () => {
  const actions = readFileSync(join(root, 'app/actions/admin-admission-applications.ts'), 'utf8')
  const ui = readFileSync(join(root, 'components/admin/admission-applications-review.tsx'), 'utf8')
  const nav = readFileSync(join(root, 'lib/admin/nav.ts'), 'utf8')
  const section = readFileSync(join(root, 'app/admin/dashboard/[section]/page.tsx'), 'utf8')
  assert.match(actions, /APPLICATIONS_VIEW/)
  assert.match(actions, /LEARNING_STUDENTS/)
  assert.match(ui, /Read-only review/)
  assert.match(nav, /admission-applications/)
  assert.match(section, /admission-applications-review/)
})

test('evidence upload API requires authenticated student', () => {
  const route = readFileSync(join(root, 'app/api/admissions/evidence/upload/route.ts'), 'utf8')
  assert.match(route, /getCurrentUser/)
  assert.match(route, /uploadApplicationEvidence/)
  assert.match(route, /formData/)
})
