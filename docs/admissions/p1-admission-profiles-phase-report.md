# P1 — Admission Profiles Phase Report

**Phase:** P1 complete — stop for management review before P2  
**Date:** 2026-11-18  
**Baseline:** `docs/admissions/p0-design-freeze-implementation-plan.md`

## Confirmation: PLC profile remains unpublished

- `PLC_PILOT_PUBLISH_ALLOWED = false` in `lib/admissions/constants.ts`.
- `publishAdmissionProfile()` rejects PLC course `009a706d-79ab-4f91-b9c2-a8a924d2bf3c` while the gate is closed.
- Seed SQL inserts `status = 'draft'` only and aborts if the row is not draft.
- `profileActivatesAdmissionWorkflow('draft') === false` — legacy enrol path remains active.
- No enrol/payment/curriculum code was wired to admission profiles.

## Files changed / added

| Path | Role |
|---|---|
| `scripts/108-course-admission-profiles.sql` | Additive schema, immutability triggers, deny-all RLS |
| `scripts/109-plc-admission-profile-draft-seed.sql` | Draft PLC profile seed (unpublished) |
| `scripts/110-course-admission-profile-publish.sql` | `publish_course_admission_profile` RPC |
| `scripts/admission-profiles-selfcheck.ts` | Automated selfchecks |
| `lib/admissions/constants.ts` | Status/level/outcome enums + PLC publish gate |
| `lib/admissions/plc-pilot-profile.ts` | Canonical PLC draft content (five entry competencies) |
| `lib/admissions/profiles.ts` | List/get/create/update draft, ensure PLC draft, gated publish |
| `app/actions/admin-admission-profiles.ts` | Server actions gated by `learning:programs` |
| `components/admin/admission-profile-management.tsx` | Admin CRUD UI |
| `lib/admin/nav.ts` | Nav item “Admission profiles” |
| `app/admin/dashboard/[section]/page.tsx` | Section route |
| `package.json` | `test:admission-profiles` script |
| `docs/admissions/p1-admission-profiles-phase-report.md` | This report |

## Migrations (development only — not applied to production)

1. **108** — Tables: `course_admission_profiles`, `course_admission_competencies`, `course_admission_evidence_requirements`, `course_admission_outcome_guidance`. Unique one-draft / one-published indexes. Immutability triggers for published/archived. RLS enabled with deny-all policies (service role / `supabaseAdmin` bypasses).
2. **109** — Seeds draft PLC profile for course `009a706d-…` if none exists; five competencies; optional evidence; outcome guidance. Never publishes.
3. **110** — SECURITY DEFINER publish function (archives prior published version). Application layer still blocks PLC publish.

**Not applied to production in this phase.** Validate in a development database when ready:

```text
scripts/108-course-admission-profiles.sql
scripts/109-plc-admission-profile-draft-seed.sql
scripts/110-course-admission-profile-publish.sql
```

## Security / RLS / authorization

| Control | Detail |
|---|---|
| RLS | Deny-all on all four new tables (same pattern as learning-plan / course_modules) |
| Admin API | `requireAdminPermission(PERMISSIONS.LEARNING_PROGRAMS)` |
| Publish | Implemented for non-pilot courses; PLC hard-blocked |
| Audit | `logAdminAction` on draft create/update and publish |
| Historical data | No changes to students, enrolments, payments, lessons, or course title/status |
| Enrol path | Unchanged — still payment-first for legacy courses |

## Tests

```text
pnpm test:admission-profiles
→ 9 passed, 0 failed
```

Coverage includes: migration shape/RLS, draft-only PLC seed, publish RPC presence, publish gate closed, five entry competencies (taught PLC skills excluded from entry list), no enrol/payment/curriculum mutation in profiles service, admin permission + UI wiring, legacy enrol unchanged.

## Remaining issues / next gates

- Development DB: migrations not run here (no production apply).
- PLC profile publish still requires separate management authorization.
- P2 (applications + evidence) not started.
- Bank transfer, payment gate split, access-window API hardening remain P4/P7.

## Ready for management review?

**Yes — P1 ready for review. Do not start P2 until authorised.**

**Ask of management:**

1. Accept P1 schema/UI as the draft admission-profile foundation.  
2. Authorise running 108–110 on a **development** database (not production) if not already done.  
3. When ready: separate approval to publish the PLC profile (activates new workflow for new applicants only).  
4. Authorise P2 only when ready for applications and secure evidence uploads.
