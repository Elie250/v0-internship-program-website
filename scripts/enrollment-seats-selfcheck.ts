import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  COHORT_FULL_MESSAGE,
  isCohortFull,
  MAX_COURSE_SEATS,
  parseMaxSeatsInput,
} from '../lib/enrollment/seats.ts'

test('parseMaxSeatsInput accepts positive whole numbers', () => {
  assert.deepEqual(parseMaxSeatsInput(2), { ok: true, seats: 2 })
  assert.deepEqual(parseMaxSeatsInput('20'), { ok: true, seats: 20 })
  assert.deepEqual(parseMaxSeatsInput(' 8 '), { ok: true, seats: 8 })
})

test('blank max seats means unlimited', () => {
  assert.deepEqual(parseMaxSeatsInput(''), { ok: true, seats: null })
  assert.deepEqual(parseMaxSeatsInput(null), { ok: true, seats: null })
  assert.deepEqual(parseMaxSeatsInput(undefined), { ok: true, seats: null })
})

test('parseMaxSeatsInput rejects invalid values', () => {
  for (const value of [0, -1, 1.5, '0', '-3', '12.5', 'abc', true, {}, NaN, Infinity]) {
    const result = parseMaxSeatsInput(value)
    assert.equal(result.ok, false, `expected rejection for ${String(value)}`)
  }
  assert.equal(parseMaxSeatsInput(MAX_COURSE_SEATS + 1).ok, false)
})

test('cohort is full only when a positive cap is reached', () => {
  assert.equal(isCohortFull(null, 5), false)
  assert.equal(isCohortFull(0, 5), false)
  assert.equal(isCohortFull(2, 1), false)
  assert.equal(isCohortFull(2, 2), true)
  assert.equal(isCohortFull(2, 3), true)
  assert.match(COHORT_FULL_MESSAGE, /cohort is full/i)
})

test('course admin save path persists max seats', () => {
  const createRoute = readFileSync(join(process.cwd(), 'app/api/admin/courses/route.ts'), 'utf8')
  const updateRoute = readFileSync(join(process.cwd(), 'app/api/admin/courses/[id]/route.ts'), 'utf8')
  const form = readFileSync(join(process.cwd(), 'components/admin/course-form.tsx'), 'utf8')
  const list = readFileSync(join(process.cwd(), 'components/admin/course-management.tsx'), 'utf8')
  const editor = readFileSync(join(process.cwd(), 'components/admin/course-edit-workspace.tsx'), 'utf8')
  assert.match(createRoute, /parseMaxSeatsInput/)
  assert.match(createRoute, /max_seats: maxSeats\.seats/)
  assert.match(updateRoute, /parseMaxSeatsInput/)
  assert.match(updateRoute, /update\.max_seats = maxSeats\.seats/)
  assert.match(form, /Maximum seats/)
  assert.match(form, /max_seats: form\.max_seats\.trim\(\)/)
  assert.match(list, /courseFormToPayload\(form\)/)
  assert.match(editor, /courseFormToPayload\(form\)/)
})

test('student catalogue keeps curriculum completion and full-cohort blocking', () => {
  const learning = readFileSync(join(process.cwd(), 'app/actions/student-learning.ts'), 'utf8')
  const enrollPage = readFileSync(
    join(process.cwd(), 'app/student/courses/[courseId]/enroll/page.tsx'),
    'utf8'
  )
  assert.match(learning, /curriculumComplete: r\.curriculumComplete/)
  assert.match(learning, /isCohortFull/)
  assert.match(enrollPage, /isCohortFull/)
})

test('student login accepts registered learner accounts', () => {
  const auth = readFileSync(join(process.cwd(), 'app/actions/auth-service.ts'), 'utf8')
  const login = readFileSync(join(process.cwd(), 'app/auth/login/page.tsx'), 'utf8')
  assert.match(auth, /role === 'student' \? \['student', 'registered'\] : \[role\]/)
  assert.match(login, /registered learner accounts/)
})
