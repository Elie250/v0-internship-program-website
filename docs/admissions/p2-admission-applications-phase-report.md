# P2 — Admission Applications Phase Report

**Phase:** P2 complete — stop for management review before P3  
**Date:** 2026-12-15  
**Baseline:** `docs/admissions/p0-design-freeze-implementation-plan.md`

## Confirmation: PLC profile remains unpublished

- `PLC_PILOT_PUBLISH_ALLOWED = false` unchanged.
- Workflow activates only when a profile is `published`; draft PLC does not gate enrol.
- Legacy enrol/payment path remains for courses without a published profile.
- No production SQL apply and no PLC publish in this phase.

## Deliverables

| Item | Status |
|---|---|
| `course_applications` + responses + evidence schema | Done (`111`) |
| D-ADM-01 field schema with explicit “none” | Done |
| Private evidence upload + signed GET | Done |
| Student apply UI + requirements summary | Done |
| Enrol gate when published profile exists | Done |
| Staff read-only application view | Done |
| Academic decisions / conditions / foundation | Deferred to P3 |
| Payment after academic decision | Deferred to P4 |

## Files changed / added

| Path | Role |
|---|---|
| `scripts/111-course-admission-applications.sql` | Applications, responses, evidence, nullable enrolment FK, deny-all RLS |
| `scripts/admission-applications-selfcheck.ts` | Automated selfchecks |
| `lib/admissions/constants.ts` | Application statuses + editable helper |
| `lib/admissions/application-fields.ts` | D-ADM-01 core fields + competency field builder |
| `lib/admissions/applications.ts` | Draft / save / submit / withdraw / staff list |
| `lib/admissions/evidence.ts` | Authenticated upload + signed download |
| `lib/admissions/storage-paths.ts` | Private `admissions/applications/...` keys |
| `lib/admissions/profiles.ts` | `getPublishedAdmissionProfileForCourse`, batch course-id helper |
| `app/actions/student-admission-applications.ts` | Student server actions |
| `app/actions/admin-admission-applications.ts` | Staff read-only actions |
| `app/api/admissions/evidence/upload/route.ts` | Multipart evidence upload |
| `app/api/learning/enroll/route.ts` | Gate: `ADMISSION_APPLICATION_REQUIRED` |
| `app/student/courses/[courseId]/apply/page.tsx` | Applicant UI |
| `app/student/courses/[courseId]/enroll/page.tsx` | Redirect to apply when profile published |
| `app/learning/[id]/enroll/page.tsx` | Public redirect respects gate |
| `app/actions/student-learning.ts` | Catalogue `apply` action |
| `components/admissions/*` | Requirements summary + apply form |
| `components/admin/admission-applications-review.tsx` | Staff read-only UI |
| `lib/admin/nav.ts` + section page | “Course applications” nav |
| `package.json` | `test:admission-applications` |
| `docs/admissions/p2-admission-applications-phase-report.md` | This report |

## Migrations (applied to linked Supabase)

1. **108–110** — Applied on the Vercel-linked Supabase project (profiles, PLC draft seed, publish RPC).
2. **111** — Tables: `course_applications`, `course_application_responses`, `course_application_evidence`. One-draft unique index. Response/evidence edit lock while not draft/info-required. Nullable `course_enrollments.course_application_id`. Deny-all RLS.

**Verified after apply:** PLC profile remains `draft` (v1, five competencies). `publish_course_admission_profile` RPC present. Enrolment FK column ready. Applications tables empty and ready.

## Security / RLS / authorization

| Control | Detail |
|---|---|
| RLS | Deny-all on applications / responses / evidence |
| Student APIs | Session + own-row checks in domain lib |
| Evidence | Private object keys; short-lived signed GET; no public URL helper |
| Staff view | `applications:view` **or** `learning:students` / `applications:approve` |
| Enrol gate | Published profile → HTTP 409 + apply redirect; legacy courses unchanged |
| Historical data | No lesson/content mutation; PLC title/status untouched |

## Tests

```text
pnpm test:admission-applications
pnpm test:admission-profiles
```

Coverage includes: migration shape/RLS, “none” field validation, private storage keys, enrol gate, apply UI wiring, staff permission + read-only UI, PLC publish gate still closed.

## Remaining issues / next gates

- Development DB: run 111 when authorised (after 108–110).
- PLC profile publish still requires separate management authorization (activates apply gate for that course).
- P3: competency reviews, four academic outcomes, conditions, foundation plans, append-only decisions.
- P4: academic → payment handoff; wire `course_application_id` on enrolments.
- Timetable product editor remains out of admissions P2 scope.

## Ready for management review?

**Yes — P2 ready for review. Do not start P3 until authorised.**

**Ask of management:**

1. Accept P2 applicant + evidence foundation (still inactive for PLC until publish).  
2. Authorise running **111** on a **development** database (not production) if not already done.  
3. When ready: separate approval to **publish** the PLC profile (activates apply-before-enrol for new applicants only).  
4. Authorise P3 only when ready for staff academic decisions.
