# P0 — Design Freeze and Confirmed Implementation Plan

**Phase:** P0 (complete — awaiting management review before P1)  
**Date:** 2026-11-18  
**Baseline:** `docs/admissions/admission-system-architecture-assessment.md`  
**Authorization:** Management-approved implementation brief (course-specific admission, PLC pilot, bank transfer, existing staff permissions)

**Status of this phase:** Verified against current code. **No schema or application code changes made.** Ready for management review before P1.

---

## 1. Reinspection summary

The architecture assessment remains the correct technical baseline. Current code still matches the audit on every critical path inspected for P0.

| Finding | Current code (reverified) | Implication for build |
|---|---|---|
| Paid enrol creates payment then admin admits | `app/api/learning/enroll/route.ts` → `reviewPaymentCore` → `admitEnrollmentById` | Profile-gated courses must **not** use this path until academic decision exists |
| Free/complimentary packages admit immediately | Same enrol route | Pilot PLC is paid; leave free-path behaviour for legacy courses |
| Enrolment status is free `TEXT` | `scripts/11-course-enrollments.sql`; labels in `lib/enrollment/constants.ts` include unused `pending_payment` | Prefer existing `pending_payment` label for academically approved, unpaid enrolments |
| Classroom UI gates on access window | `isContentUnlocked` in `app/actions/student-learning.ts` | Keep |
| Student APIs often check only `admitted` | e.g. `app/api/student/classroom/route.ts`; `verifyEnrollmentLessonAccess` in `lib/learning/lesson-integrity.ts` selects `id, status` only | P4/P7 must enforce window server-side |
| Payment methods today | MoMo-centric (`PAYMENT` in `lib/company/constants.ts`; `site_settings` keys `payment_momo_code`, `payment_account_name`, …). No bank account fields | Add configurable bank settings; do **not** invent numbers |
| Refund policy | MoMo-oriented text in `lib/legal/content.ts`; no bank account numbers | Do not insert bank details into refund policy |
| Permissions | `payments:approve`, `applications:approve`, `learning:students` overlap for course payments (`canReviewPayment`) | **D-ADM-09 resolved:** keep existing accounts; separate **records/transitions**, not separate people |
| Audit | `admin_audit_logs` + `logAdminAction` exist; unused by payment/enrol admit | Extend call sites in P3–P7 |
| RLS | `applications`/`payments` RLS on, no policies; `course_enrollments` no RLS | Additive policies in P7 |
| Latest migration number | `scripts/107-course-modules-rls.sql` | New scripts start at **108+** |
| No admission tables yet | Grep: no `course_admission_*` | Pure additive build |

**Pilot course (verified in consolidation docs / live UUID):**

- Title: **PLC Programming Fundamentals**
- ID: `009a706d-79ab-4f91-b9c2-a8a924d2bf3c`
- Do **not** rename, alter curriculum/lessons, or change publication status as part of this work.

---

## 2. Confirmed design decisions (frozen for implementation)

### 2.1 Activation model

| Rule | Confirmed approach |
|---|---|
| Opt-in | A course enters the new workflow only when it has a **published** admission profile |
| Legacy | Courses without a published profile keep enrol → (pay) → payment verify → admit |
| Pilot | Draft PLC profile in P1; **do not publish** until separate management approval |
| Existing learners | No conversion of existing enrolments, payments, applications, or registrations |
| New applicants only | Profile-gated apply path for new submissions after publish |

### 2.2 Entity strategy (additive)

Keep assessment §4 entities:

- `course_admission_profiles` (+ competencies, evidence requirements, outcome guidance) — versioned `draft` / `published` / `archived`
- `course_applications` (+ responses, evidence, competency reviews)
- `course_application_decisions` — **append-only**
- `course_application_conditions` — measurable; no waive of essential safety/foundation
- `course_foundation_plans` (+ items, verification, readiness decision ≠ auto intermediate admit)
- Diagnostic: profile flag `none` \| `optional` \| `required` only (no invented triggers/scoring)
- Additive FK: `course_enrollments.course_application_id` (nullable)
- Reuse `payments` and `course_enrollments`; do not duplicate

Applications freeze `admission_profile_id` + version at submit so later profile edits do not rewrite history.

### 2.3 Academic outcomes (D-ADM-05)

1. `direct_admission`  
2. `conditional_admission`  
3. `foundation_route`  
4. `not_suitable`  

Plus operational states: `draft`, `submitted`, `under_review`, `additional_information_required`, `withdrawn`.

### 2.4 Payment and access (D-ADM-08 + access rules)

Derived classroom access for profile-gated applicants requires **all** of:

1. Qualifying academic decision (`direct_admission` or `conditional_admission` with **mandatory pre-access conditions satisfied**).
2. Verified payment (approved payment record).
3. Enrolment `status = admitted` with valid access window (`isContentUnlocked`).
4. Profile-mandated conditions marked verified where they gate access.

**State handoff (confirmed):**

| Academic outcome | Enrolment | Payment UI | Classroom |
|---|---|---|---|
| Direct admission | Create/update to `pending_payment` (not `admitted`) | MoMo and/or bank transfer | After payment approved → `admitEnrollmentById` |
| Conditional admission | `pending_payment` (or hold payment until conditions policy says otherwise — default: allow payment; **block access** until required conditions verified) | Same | Payment verified **and** required conditions verified, then admit or unlock |
| Foundation route | No intermediate enrolment access | No intermediate fee invented | After foundation readiness decision + new intermediate academic decision |
| Not suitable | No enrolment / no payment | — | — |

**Code changes required (P4):**

- `reviewPaymentCore`: admit only if legacy course **or** linked application has qualifying academic decision (+ conditions).
- Enrolment PATCH `admitted`: same gate; do not treat as academic decision.
- `repair-approved-payments.ts`: same gate.
- Academic approval alone never sets `admitted` or unlocks lessons.

### 2.5 Staff authority (D-ADM-09 resolved)

| Decision | Implementation |
|---|---|
| No accountant / finance role | Do not add roles or force new accounts |
| Academic decisions | Require existing `applications:approve` **or** `learning:students` (admin already has both; support_staff has both) — **record** as academic, not payment |
| Payment verification | Require existing `payments:approve` (keep current `canReviewPayment` compatibility for course payments so existing admins continue to work) |
| Same person may do both | Allowed when their account already has both capabilities |
| Do not silently expand permissions | Do not add `payments:approve` to roles that lack it (e.g. engineer keeps view-only payments) |
| Profile publish | `learning:programs` (admin); publish of PLC pilot still needs **explicit management approval** |

Separate **permissions checks** and **audit entries** even when the actor is the same user.

### 2.6 Payment methods

| Method | Approach |
|---|---|
| Mobile Money | Keep current Pay Code / receipt flow; `payment_method` values remain backward compatible (`MTN MoMo`, etc.) |
| Bank transfer | New selectable method in **payment phase only**; store method + transaction/reference on `payments` |
| Bank display fields | Configurable site settings (new keys): bank name, account holder, account number, currency, instructions, reference requirements |
| Unconfigured bank | UI shows unavailable message; block bank-transfer submit |
| Do not invent | Seed settings empty / disabled until management supplies values |
| Visibility | Never show bank details on public course pages, admission letters, general dashboards, or refund policy |
| Evidence | Authenticated upload; reuse payment verification; screenshot ≠ verified |

Extend `lib/platform/site-settings-schema.ts` rather than hard-coding secrets in components.

### 2.7 PLC pilot profile content (D-ADM-04)

Published only after management sign-off. Draft content in P1:

- Level: intermediate  
- Five entry competencies (essential safety/foundation flags on electrical safety as appropriate)  
- Explicit non-prerequisites: PLC programming, Ladder Logic, TIA Portal, hardware config, HMI/SCADA, advanced automation  
- D-ADM-01 field schema with “none / no experience” options  
- Evidence requirements: profile-configurable; start minimal unless course owner specifies  
- Diagnostic mode: `none` or `optional` until D-ADM-07 finalized  

### 2.8 Security and storage

| Item | Approach |
|---|---|
| Admission evidence | Private object paths; short-lived signed GET; authenticated upload |
| Existing MoMo receipts | Leave historical public `receipt_url` behaviour intact for legacy records |
| New payment evidence (optional harden) | Prefer authenticated upload for post-academic payment phase; keep public receipt API for legacy enrol compatibility |
| RLS | P7: deny-all + service-role/server paths; applicant own-row rules if any client access |
| Access window | Shared helper used by student-learning UI, `verifyEnrollmentLessonAccess`, and all learning `app/api/student/**` routes that gate on enrolment |

### 2.9 Unresolved — structure only, no invented policy

| ID | Ship | Do not invent |
|---|---|---|
| D-ADM-07 | Profile diagnostic mode + workflow hook | Trigger, pass mark, question bank, auto-reject |
| D-ADM-10 | Append-only decisions with actor, time, from/to, rationale, references | Extra reporting fields beyond that until specified |
| D-ADM-11 | Optional nullable SLA display field later | Review deadline hours |
| D-ADM-12 | Nullable retention metadata / no auto-delete | Retention periods |

Foundation fees, duration, and access arrangements: configurable fields only; no invented values.

---

## 3. Conflicts and dependencies

| Conflict / dependency | Resolution in plan |
|---|---|
| Assessment suggested redesigning role packs | **Superseded:** keep existing roles; separate state machines + audit |
| Enrol API always expects receipt for paid courses | Profile-gated flow: apply first; payment UI only after academic approval |
| `learning:students` can admit + approve payment today | Keep capability for existing admins; add academic-decision prerequisite for profile-gated enrolments |
| `applications:approve` currently helps review course payments | Preserve for compatibility; academic UI uses it for **academic** decisions; payment UI continues to accept current matrix |
| Public `/payment-instructions` is MoMo-only | Leave public MoMo instructions; bank details **only** in authenticated post-admission payment step |
| PLC title rename previously discussed | **Out of scope** — keep “PLC Programming Fundamentals” |
| Orientation / lesson publish work | **Out of scope** for admission phases |
| Bank account values unknown | Feature ships disabled until configured |
| Publishing pilot profile | Separate management approval after P1 draft is ready |

---

## 4. Backward-compatibility strategy

1. Feature detection: `hasPublishedAdmissionProfile(courseId)`.
2. If false → existing `POST /api/learning/enroll` unchanged.
3. If true → redirect/apply via new application APIs; block direct paid enrol that skips academic review.
4. Existing `course_enrollments` / `payments` / progress rows untouched.
5. Additive migrations only (`108+`); nullable FKs only.
6. Rollback: unpublish/archive profile (or feature flag) restores legacy enrol for new applicants; data retained.

---

## 5. Phased build plan (post-P0)

| Phase | Deliverables | Stop / review gate |
|---|---|---|
| **P1** | Schema for profiles + competencies + evidence requirements; admin CRUD; **draft** PLC profile with five competencies; no publish | Management reviews draft profile before publish |
| **P2** | `course_applications`, responses, private evidence upload/signed GET; applicant UI for pilot course | — |
| **P3** | Competency reviews; four outcomes; conditions; foundation plan records; append-only decisions; `logAdminAction` | — |
| **P4** | Wire academic → `pending_payment` → MoMo + bank transfer payment UI; gate `reviewPaymentCore` / enrol admit; shared access-window helper on student APIs + lesson integrity | Bank settings must be configured before bank method enabled; do not invent numbers |
| **P5** | Foundation progress / gap-only items / readiness decision ≠ auto admit | Fees/duration remain empty until management sets them |
| **P6** | Diagnostic mode hook only | No question bank |
| **P7** | RLS, audit coverage, retention hooks (no periods), access-window test suite | Production deploy still separately authorised |

**Automated tests (from acceptance list):** admission transitions, payment transitions with academic gate, access-window denial on expired/upcoming, legacy enrol regression, permission matrix (admin can both; engineer cannot approve payment), bank unconfigured block.

---

## 6. File / migration touch map (planned — not created yet)

| Area | Planned locations |
|---|---|
| Migrations | `scripts/108-course-admission-profiles.sql` … through foundation / RLS scripts as needed |
| Domain lib | `lib/admissions/*` (profiles, applications, decisions, access-gate, evidence) |
| Enrol/payment hooks | `lib/admin/review-payment-core.ts`, `app/api/learning/enroll/route.ts`, `app/api/admin/enrollments/route.ts`, `lib/enrollment/repair-approved-payments.ts`, `lib/learning/lesson-integrity.ts`, shared helper used by `app/api/student/**` |
| Settings | `lib/platform/site-settings-schema.ts` (+ admin settings UI for bank fields) |
| UI | Admin profile editor; staff application review; student apply + post-decision payment step |
| Audit | Call `logAdminAction` from academic and payment transitions |
| Tests | New unit/integration tests under existing test conventions |

**Explicit non-touch:** PLC lesson bodies, course title, publish flags, refund policy bank insertion, curriculum scripts.

---

## 7. P0 verification checklist

| Check | Result |
|---|---|
| Assessment still accurate vs enrol/payment/access code | Pass |
| Pilot course UUID and title confirmed | Pass — `009a706d-…` / PLC Programming Fundamentals |
| Legacy path identifiable | Pass — no published admission profile |
| Bank details absent from settings (must not invent) | Pass — MoMo-only today |
| D-ADM-09 (no accountant; same admin OK) reflected in plan | Pass |
| Unresolved policies left extensible only | Pass |
| No schema/app changes in P0 | Pass |
| No deploy/commit/push | Pass |

---

## 8. Phase report (P0)

| Item | Detail |
|---|---|
| **Files changed** | Added `docs/admissions/p0-design-freeze-implementation-plan.md` only |
| **Migrations created** | None |
| **Database changes** | None |
| **Permissions / RLS changes** | None |
| **Tests performed** | Code reinspection (enrol, payment review, lesson integrity, classroom API, site settings, legal refund, audit log). No automated test run required for P0 |
| **Remaining issues** | Bank account values not supplied; pilot profile publish not authorised; D-ADM-07/10/11/12 still open |
| **Ready for management review?** | **Yes.** Request approval to start **P1** (draft admission profile schema + admin CRUD + draft PLC profile only; no publish, no production deploy, no commit/push unless separately authorised) |

---

## 9. Ask of management before P1

1. Confirm this P0 plan (especially payment gate, same-admin model, and bank-settings approach).  
2. Authorise start of **P1** only.  
3. When available: supply bank transfer display values (or confirm bank method stays disabled).  
4. After P1: separate approval to **publish** the PLC admission profile (activates new workflow for new applicants).  

**Stopped at P0 phase boundary.** No schema or application implementation until P1 is explicitly authorised.
