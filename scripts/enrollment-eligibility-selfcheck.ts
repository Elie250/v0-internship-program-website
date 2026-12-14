import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getEnrollEligibility,
  isBlockingEnrollment,
  type EnrollmentRow,
} from '../lib/enrollment/eligibility.ts'

function row(partial: Partial<EnrollmentRow> & Pick<EnrollmentRow, 'id' | 'course_id' | 'status'>): EnrollmentRow {
  return {
    program_type: 'training',
    access_starts_at: '2026-01-01T00:00:00.000Z',
    access_ends_at: '2099-01-01T00:00:00.000Z',
    ...partial,
  }
}

test('admitted training with open access blocks another training', () => {
  const current = row({ id: '1', course_id: 'course-a', status: 'admitted' })
  assert.equal(isBlockingEnrollment(current), true)
  const result = getEnrollEligibility([current], 'course-b', 'training')
  assert.equal(result.canEnroll, false)
  assert.equal(result.blockingCourseId, 'course-a')
  assert.match(String(result.reason), /Complete your current training/i)
})

test('curriculum-complete admitted training does not block another training', () => {
  const finished = row({
    id: '1',
    course_id: 'course-a',
    status: 'admitted',
    curriculumComplete: true,
  })
  assert.equal(isBlockingEnrollment(finished), false)
  const result = getEnrollEligibility([finished], 'course-b', 'training')
  assert.equal(result.canEnroll, true)
  assert.equal(result.blockingCourseId, null)
})

test('expired access admitted training does not block another training', () => {
  const expired = row({
    id: '1',
    course_id: 'course-a',
    status: 'admitted',
    access_starts_at: '2020-01-01T00:00:00.000Z',
    access_ends_at: '2020-06-01T00:00:00.000Z',
  })
  assert.equal(isBlockingEnrollment(expired), false)
  const result = getEnrollEligibility([expired], 'course-b', 'training')
  assert.equal(result.canEnroll, true)
})

test('pending payment still blocks another training', () => {
  const pending = row({
    id: '1',
    course_id: 'course-a',
    status: 'payment_pending_review',
    curriculumComplete: true,
  })
  assert.equal(isBlockingEnrollment(pending), true)
  const result = getEnrollEligibility([pending], 'course-b', 'training')
  assert.equal(result.canEnroll, false)
})

test('career programmes remain unrestricted beside an active training', () => {
  const current = row({ id: '1', course_id: 'course-a', status: 'admitted' })
  const result = getEnrollEligibility([current], 'workshop-1', 'workshop')
  assert.equal(result.canEnroll, true)
})

test('enroll route uses curriculum completion helper', async () => {
  const { readFileSync } = await import('node:fs')
  const { join } = await import('node:path')
  const enroll = readFileSync(join(process.cwd(), 'app/api/learning/enroll/route.ts'), 'utf8')
  const learning = readFileSync(join(process.cwd(), 'app/actions/student-learning.ts'), 'utf8')
  assert.match(enroll, /withCurriculumCompletion/)
  assert.match(learning, /withCurriculumCompletion/)
  assert.match(learning, /curriculumComplete: r\.curriculumComplete/)
})
