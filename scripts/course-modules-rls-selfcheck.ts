import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Mirrors lib/learning/course-modules.isCoursePublishedForStudentModules (no @/ imports). */
function isCoursePublishedForStudentModules(status: unknown): boolean {
  return String(status ?? '').trim().toLowerCase() === 'published'
}

test('migration 107 enables RLS and deny-direct policy on course_modules', () => {
  const sql = readFileSync(join(process.cwd(), 'scripts/107-course-modules-rls.sql'), 'utf8')
  assert.match(sql, /ALTER TABLE course_modules ENABLE ROW LEVEL SECURITY/)
  assert.match(sql, /course_modules_no_direct_access/)
  assert.match(sql, /FOR ALL/)
  assert.match(sql, /USING \(false\)/)
  assert.match(sql, /WITH CHECK \(false\)/)
  assert.match(sql, /NOTIFY pgrst, 'reload schema'/)
  assert.doesNotMatch(sql, /INSERT INTO course_modules/)
  assert.doesNotMatch(sql, /Industrial PLC/i)
})

test('migration 107 mirrors outcomes deny-direct pattern from 103', () => {
  const outcomes = readFileSync(
    join(process.cwd(), 'scripts/103-curriculum-outcomes-and-module-authoring.sql'),
    'utf8'
  )
  const modules = readFileSync(join(process.cwd(), 'scripts/107-course-modules-rls.sql'), 'utf8')
  assert.match(outcomes, /curriculum_learning_outcomes_no_direct_access/)
  assert.match(outcomes, /USING \(false\)/)
  assert.match(modules, /course_modules_no_direct_access/)
  assert.match(modules, /USING \(false\)/)
})

test('student module gate: only published courses expose modules', () => {
  assert.equal(isCoursePublishedForStudentModules('published'), true)
  assert.equal(isCoursePublishedForStudentModules('Published'), true)
  assert.equal(isCoursePublishedForStudentModules(' draft '), false)
  assert.equal(isCoursePublishedForStudentModules('pending_review'), false)
  assert.equal(isCoursePublishedForStudentModules('archived'), false)
  assert.equal(isCoursePublishedForStudentModules(null), false)
  assert.equal(isCoursePublishedForStudentModules(undefined), false)
  assert.equal(isCoursePublishedForStudentModules(''), false)
})

test('listCourseModulesForStudent source checks courses.status before listing', () => {
  const src = readFileSync(join(process.cwd(), 'lib/learning/course-modules.ts'), 'utf8')
  assert.match(src, /export function isCoursePublishedForStudentModules/)
  assert.match(src, /function listCourseModulesForStudent/)
  assert.match(src, /\.from\('courses'\)/)
  assert.match(src, /isCoursePublishedForStudentModules\(course\.status\)/)
  assert.match(src, /select\('status'\)/)
  // Staff list path must not gain a published-only gate.
  const staffStart = src.indexOf('export async function listCourseModules(')
  const studentStart = src.indexOf('export async function listCourseModulesForStudent')
  assert.ok(staffStart >= 0 && studentStart > staffStart)
  const staffBody = src.slice(staffStart, studentStart)
  assert.doesNotMatch(staffBody, /isCoursePublishedForStudentModules/)
})
