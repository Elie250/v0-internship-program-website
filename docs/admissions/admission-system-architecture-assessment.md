# Course-Specific Admission System — Architecture Assessment

**Status:** READ-ONLY assessment. No implementation authorised.  
**Date:** 2026-11-18  
**Scope:** Energy & Logics LMS — additive course-specific admission before payment and classroom access  
**Related:** `docs/plc-programme-delivery-admission-audit.md`, `docs/plc-programme-management-decision-brief.md`

**Legend**

| Label | Meaning |
|---|---|
| **Verified** | Confirmed in current source, SQL scripts, or admin workflows |
| **Approved policy** | Management decision already approved (D-ADM-01–06, D-ADM-08) |
| **Recommendation** | Proposed technical design. Not built |
| **Unresolved** | Pending management decision. Not treated as policy |

---

## 1. Audit of the existing admission-related implementation

### 1.1 Current learner path into a course (verified)

Paid programmes today follow:

1. Signed-in student or registered user opens enrol (`components/learning/course-enroll-form.tsx`, `app/student/courses/[courseId]/enroll/page.tsx`, `app/learning/[id]/enroll/page.tsx`).
2. `POST /api/learning/enroll` (`app/api/learning/enroll/route.ts`) requires login, student/registered role, published course, phone, and (for paid) a receipt URL.
3. Creates `course_enrollments` with `status = payment_pending_review` (or `admitted` immediately if free / complimentary pricing).
4. Creates `payments` with `receipt_url`, `status = pending_review`, linked by `course_enrollment_id`.
5. Admin verifies payment; approval **admits** the enrolment and opens the access window.

**Verified coupling (conflicts with approved D-ADM-08):**

- `lib/admin/review-payment-core.ts` → on payment approve → `admitEnrollmentById(...)`.
- `app/api/admin/enrollments/route.ts` PATCH `status: 'admitted'` → may auto-approve a pending payment, then admit.
- Free programmes skip payment and call `admitEnrollmentById` in the enrol route.

Academic readiness review is **not** a gate on this path.

### 1.2 Course and enrolment models (verified)

| Entity | Location | Role |
|---|---|---|
| `courses` | Learning catalogue; `status` / `is_published`; `pricing`; `program_type`; `max_seats`; `program_start_date`; `program_end_date`; `default_access_days` | Publication and access config (`scripts/11`, `scripts/13`, enrol route) |
| `course_enrollments` | `scripts/11-course-enrollments.sql`, `scripts/13-enrollment-access-and-user-link.sql`, `scripts/100-enrollment-package-snapshot.sql` | Access contract: applicant contact, motivation, amount, status, `user_id`, `admitted_at`, `access_starts_at`, `access_ends_at`, package snapshot |
| Enrolment statuses | `lib/enrollment/constants.ts` | `payment_pending_review`, labels also for `applied` / `pending_payment`, plus `admitted`, `payment_rejected`, `waitlisted`, `cancelled`, `refunded`, `expired` |
| Admit / reject | `lib/enrollment/admit.ts` | Sets `admitted` + access window, or `payment_rejected` |
| Access state | `lib/enrollment/access.ts` | `getEnrollmentAccessState`, `isContentUnlocked` (active only when admitted and inside window); fallback **90** days |
| Eligibility | `lib/enrollment/eligibility.ts` | Blocks duplicate pending/active enrolments; exclusive tracks for `training` / `internship` |
| Packages | `lib/enrollment/packages.ts`, `lib/admin/course-packages.ts` | Pricing packages and complimentary free path |

Classroom lesson lists are empty unless `isContentUnlocked` is true (`app/actions/student-learning.ts`).

### 1.3 Parallel “application” systems (verified — not course admission dossiers)

| Store | Source | What it is |
|---|---|---|
| `applications` | `scripts/02-create-academy-tables.sql`; insert via `app/apply/actions.ts` | Legacy academy/interest form (name, school, field, motivation, status `pending`, etc.). Not linked to `course_enrollments` in the enrol API |
| `registrations` | `scripts/01-create-registrations-table.sql`, `scripts/03-extend-registrations-table.sql` | Internship/training interest forms; public insert RLS |
| Admin unified list | `lib/admin/data/applications.ts`, `/admin/dashboard/applications` | Merges `applications` + `registrations` for ops |
| “Learning applications” UI data | `lib/admin/data/learning-applications.ts` | **Enrolments** filtered by `payment_pending_review` — payment queue, not academic review |
| `recruitment_applications` | `scripts/70-recruitment-candidate-platform.sql` | Jobs product. Separate domain |

Programme Report `entry_requirements` / `target_audience` (`scripts/97-course-report-profiles.sql`, `lib/admin/programme-reports.ts`) are **brochure text**, not enforceable admission profiles.

### 1.4 Payment submission and verification (verified)

| Step | Location |
|---|---|
| Receipt upload | `POST /api/public/upload-receipt` → R2 `receipts/...` via `lib/storage/object-storage.ts` (JPG/PNG/WebP/GIF/PDF, 5 MB). **No session check on the upload route** |
| Payment row | `payments.receipt_url`, payer fields, `reviewed_by`, `reviewed_at`, `admin_notes` (`scripts/07-manual-payment-verification.sql`) |
| Review UI | Payments hub / learning applications panel (`components/admin/payments-hub.tsx`, `components/admin/learning-applications-panel.tsx`); standalone `components/admin/payment-verification.tsx` exists; data via `lib/admin/data/payments.ts` |
| Review API | `app/api/admin/payments/review/route.ts` → `reviewPaymentCore` |
| Enrolment management | `components/admin/enrollment-management.tsx`, `app/api/admin/enrollments/route.ts` |
| Payment-only helper | `approveEnrollmentPaymentRecord` in `lib/payments/enrollment-payment.ts` (does **not** admit by itself; callers may still admit) |
| Repair path | `lib/enrollment/repair-approved-payments.ts` admits enrolments stuck at `payment_pending_review` when payment is already approved |

**Verified:** learner screenshot ≠ verified payment until admin approval. Receipt objects are public CDN-style URLs, not signed downloads.

### 1.5 Roles and permissions (verified)

Defined in `lib/admin/permissions.ts`, seeded in `scripts/06-rbac-permissions.sql`.

| Permission | Stated purpose | Default roles (role map) |
|---|---|---|
| `applications:view\|approve\|manage` | Legacy applications / registrations | admin; support_staff (all three); engineer (view/manage) |
| `payments:view\|approve` | Receipt review; description says “verify receipts and admit students” | admin; support_staff |
| `learning:students` | Enrolments and admission status | admin; support_staff |
| `learning:programs` | Courses, lessons, webinars | admin |

**Verified permission overlap for course payments:** `canReviewPayment` allows `payments:approve` **or** `applications:approve` **or** `learning:students` when a payment has `course_enrollment_id`. That means academic-application permission and enrolment management can also approve payments today.

Lecturer / instructor / mentor: no admin permissions; classroom via `lib/lecturer/access.ts` and `courses.instructor_id`.

Users table (`scripts/00-create-users-table.sql`): `first_name`, `last_name`, `email`, `role`, `status`, `permissions`; phone added in `scripts/13`; parent/guardian fields in `scripts/45-student-profile.sql`. No education, PLC experience, or competency fields on `users`.

### 1.6 Document upload / storage (verified)

- Object storage: Cloudflare R2 (`lib/storage/object-storage.ts`), including signed URL helpers.
- Course materials: `lib/storage/course-material-upload.ts`.
- Payment receipts: public upload API → public CDN-style URL stored on `payments.receipt_url`.
- Recruitment documents pattern (separate product): `recruitment_documents` with `document_type` (`scripts/70-recruitment-candidate-platform.sql`). Useful as a design reference only.

There is **no** LMS table for course-application evidence (certificates, portfolios, project photos) tied to a course admission file.

### 1.7 Publication and enrolment controls (verified)

- Enrol only if `courses.status = 'published'` (`app/api/learning/enroll/route.ts`).
- `max_seats` counts `admitted` enrolments; full cohort returns `COHORT_FULL`.
- Exclusive track rules for training/internship (`lib/enrollment/eligibility.ts`).
- Free / complimentary packages admit immediately.

### 1.8 Classroom access authorisation (verified)

| Gate | Implementation |
|---|---|
| Enrolment ownership | Student portal loads by `user_id` and unmatched email (`app/actions/student-learning.ts`) |
| Content unlock (UI / server actions) | `isContentUnlocked` → status `admitted` and within `access_starts_at` / `access_ends_at` |
| Lessons | Published lessons only (`lib/learning/published-lessons.ts`); drip via `lib/learning/drip-content.ts` |
| Programme report | Admitted students may read report before access starts (`lib/learning/course-report-access.ts`) |

Academic approval without payment **cannot** currently grant classroom lessons under this model unless status becomes `admitted` — and today `admitted` is reached via payment approve or free enrol.

**Verified access-window gap:** several student APIs under `app/api/student/**` (classroom, quizzes, labs, practicals, attendance, calendar, grades, and related) and `verifyEnrollmentLessonAccess` in `lib/learning/lesson-integrity.ts` check `status = 'admitted'` but **do not** re-check `isContentUnlocked` / the date window. The student lesson list UI gates on the window; direct API calls may still succeed for upcoming or expired admitted enrolments. Any future academic→payment→access design should close this gap in the same hardening pass.

### 1.9 Audit / history mechanisms (verified)

| Mechanism | What it stores | Gap |
|---|---|---|
| `payments.reviewed_by`, `reviewed_at`, `admin_notes` | Last payment review | Overwrites; not an append-only history |
| `course_enrollments.admin_notes`, `rejection_reason`, `admitted_at` | Sparse enrolment fields | No decision timeline; no DB CHECK on enrolment `status` (free `TEXT`) |
| Enrolment status column | Current status only | No `enrollment_status_history` table |
| `admin_audit_logs` | Generic admin actions (`scripts/57-admin-audit-log.sql`, `lib/admin/audit-log.ts`) | **Not** called from payment review or enrolment admit/reject (limited call sites such as 2FA, mentor-requests, energy-library) |
| `applications.decision_date`, `decision_made_by` | Legacy application columns (`scripts/02`) | Not a history table; unused by course enrol path |
| Recruitment status history / integrity reviews | `recruitment_application_status_history` (`scripts/71`); integrity outcomes (`scripts/79`) | Jobs product only — useful pattern reference, not LMS admissions |

**Verified absence:** no course-admission decision history table; no versioned admission requirements; no competency readiness scores for LMS courses; no payment/enrolment status-history tables.

### 1.10 RLS and server access pattern (verified)

- `users`: RLS enabled, deny-all public policies; app uses service role (`lib/supabaseAdmin.ts`) server-side (`scripts/00-create-users-table.sql`).
- `registrations`: public insert and select policies (`scripts/01`, `scripts/03`) — broad public read historically.
- `applications` and `payments`: RLS **enabled** in `scripts/02-create-academy-tables.sql`, but **no CREATE POLICY** found for those tables (anon effectively denied; all app access via service role).
- `course_enrollments`: **no** `ENABLE ROW LEVEL SECURITY` found in enrolment SQL scripts; exposure risk if ever queried with the anon key. Production paths inspected use `supabaseAdmin` and route/session checks instead.
- Receipt files: stored as **public** object URLs (`getPublicUrl`), not signed GET. Recruitment CVs and practical artifacts already use signed GET patterns and are a better model for sensitive admission evidence.
- Security for learning admissions therefore depends on **server-side authorisation**, with incomplete table-level RLS on the enrolment path.

### 1.11 Admin interfaces (verified)

| UI | Path / component | Permission (nav) |
|---|---|---|
| Applications (legacy) | `/admin/dashboard/applications` | `applications:view` |
| Enrolments | `/admin/dashboard/enrollments`, `components/admin/enrollment-management.tsx` | `learning:students` |
| E-learning payments | `/admin/dashboard/payments`, `components/admin/payment-verification.tsx` | `payments:view` |
| Students registry | `/admin/dashboard/students` | `learning:students` |
| Courses / Programme Reports | learning admin | `learning:programs` |

Nav group “Admissions & payments”: `lib/admin/nav.ts`.

---

## 2. Reusable components and database structures

Reuse these; do not rebuild:

| Asset | Reuse for |
|---|---|
| `users` + session cookie auth | Applicant identity after login |
| `courses` + `learning:programs` | Course ownership; attach admission profile per course |
| `course_enrollments` + `admitEnrollmentById` / access window | **Post-payment** classroom access contract only |
| `payments` + receipt review fields + `approveEnrollmentPaymentRecord` | Payment verification step after academic decision |
| `lib/enrollment/eligibility.ts` + `max_seats` | Capacity and duplicate controls once enrolment is created |
| R2 `uploadObject` / signed URLs | Supporting evidence and receipts (harden auth on upload) |
| Admin RBAC (`PERMISSIONS`, `requireAdminPermission`, role maps) | Split academic vs payment permissions |
| Enrolment management / payment verification UI patterns | Staff queues (extend, do not replace wholesale) |
| Programme Report target audience / entry text | Human-readable brochure mirroring profile (not the rule engine) |
| `curriculum_learning_outcomes` (optional) | Naming taught vs entry competencies; not the admission score store |
| Recruitment document / decision patterns | Conceptual reference only; keep LMS tables separate |

Do **not** overload:

- `course_enrollments.status` with Direct / Conditional / Foundation / Not suitable.
- `applications` / `registrations` as the PLC (or any course) admission dossier.
- `course_report_profiles.entry_requirements` as enforceable prerequisites.
- Payment approve as academic admit (must be split for D-ADM-08).

---

## 3. Gap analysis against approved policies

| Approved policy | Current support | Gap |
|---|---|---|
| **D-ADM-01** Application information (identity, education, experience, electrical knowledge, PLC experience, drawing, computer literacy, motivation, expected outcomes, study time, computer access; allow “none”) | Enrol collects name/email/phone + optional motivation. Apply form has school/field/motivation. Users lack competency fields | New structured application fields; allow explicit “no experience / no qualification” |
| **D-ADM-02** Course-specific admission profiles (target learners, level, prerequisites, competencies, alternatives, evidence, diagnostic flag, outcomes, guidance); no universal standard | Brochure text only | New versioned `course_admission_profiles` (or equivalent) owned per course |
| **D-ADM-03** Supporting documents when profile requires them | Receipt upload only | Application evidence store + profile-driven required types |
| **D-ADM-04** PLC five entry competencies; PLC/TIA/etc. are taught outcomes | Not modelled | Profile seed for intermediate PLC course; reviewer checklist; not auto-threshold (thresholds still open) |
| **D-ADM-05** Four academic outcomes; measurable conditions; no waiver of essential safety/foundation | Payment reject / admit / waitlist only | Academic decision entity + condition records |
| **D-ADM-06** Foundation pathway with objectives, gap list, materials, verification, re-decision; not automatic intermediate admit | Absent | Foundation plan entity linked to application; completion verification; second academic decision |
| **D-ADM-08** Application → academic review → academic decision → payment → payment verification → classroom access | Enrol → payment → payment verification **admits** | Split states; academic approval must not unlock lessons; payment must not override a missing/negative academic decision |

**Conflict to resolve in design (not policy invention):** staff with `learning:students` can admit and effectively approve payment today. Approved D-ADM-08 requires separation; exact role assignment remains **Unresolved D-ADM-09**.

---

## 4. Proposed additive database and application architecture

### 4.1 Design principles

1. **Additive.** New tables for admission profiles, applications, evidence, decisions, conditions, foundation plans.
2. **Enrolment remains the access contract.** Create or advance `course_enrollments` only after academic approval when the course uses the new admission mode; set `admitted` only after verified payment (except explicit free/complimentary courses under a separate rule).
3. **Course-specific.** Each course opts into an admission profile; courses without a published profile keep today’s enrol-and-pay behaviour (backward compatible).
4. **No curriculum mutation.** Do not change PLC lessons, titles, or published content for this feature.
5. **Configurable later.** Diagnostic rules, retention, SLA, and exact permission slugs stay parameters (section 9).

### 4.2 Proposed entities (recommendation)

```
courses
  └── course_admission_profiles (versioned; draft | published | archived)
        ├── course_admission_competencies
        ├── course_admission_evidence_requirements
        └── course_admission_outcome_guidance

course_applications
  ├── course_application_responses (structured D-ADM-01 answers; supports “none”)
  ├── course_application_evidence (files + type + optional competency link)
  ├── course_application_competency_reviews (per entry competency)
  ├── course_application_decisions (append-only academic decisions)
  ├── course_application_conditions (measurable conditions for conditional admit)
  └── course_foundation_plans (+ items, completion checks, completion decision)

course_enrollments (existing)
  └── optional course_application_id (additive FK)

payments (existing)
  └── remains payment verification; admit only if academic decision allows access
```

#### Course admission profile (D-ADM-02)

Suggested fields (illustrative, not a migration):

- `course_id`, `version`, `status` (draft/published/archived)
- `target_learners`, `course_level` (beginner | general_interest | general_technical | intermediate | advanced | specialized_safety — configurable enum)
- `entry_prerequisites` (structured JSON or child rows)
- `acceptable_alternatives` (experience / demonstrated competence text + flags)
- `diagnostic_assessment_mode` (none | optional | required — **wire only**; trigger rules = D-ADM-07)
- `reviewer_guidance`
- `published_at`, `published_by`, `supersedes_profile_id`

Competency rows: code, label, description, `essential_safety_or_foundation` boolean (cannot be waived per D-ADM-05), sort order.

Evidence requirement rows: document type, required boolean, applies_to_competency_id nullable, guidance text.

#### Course application (D-ADM-01, D-ADM-05)

- Links: `course_id`, `user_id`, `admission_profile_id` + `profile_version` (freeze requirements at submit)
- Status machine (academic, separate from enrolment): e.g. `draft` → `submitted` → `under_review` → `additional_information_required` → academic terminal outcomes below
- Academic outcomes (approved vocabulary):  
  - `direct_admission`  
  - `conditional_admission`  
  - `foundation_route`  
  - `not_suitable`  
  Plus non-terminal: `withdrawn`, `additional_information_required`
- Contact snapshot (legal name, email, phone) at submit
- Structured responses for education, experience, the five PLC areas when that profile applies, motivation, expected outcomes, study time, computer access; each experience/qualification area allows `none` / `not_applicable`

#### Decisions and conditions (D-ADM-05, pending D-ADM-10 detail)

- **Append-only** `course_application_decisions`: previous status, new status, actor, timestamp, rationale, profile version
- `course_application_conditions`: description, measurable criterion, due_at optional, completed_at, verified_by — essential competencies cannot be marked waived

#### Foundation plan (D-ADM-06)

- Created from gap list on `foundation_route`
- Items map to identified gaps only
- Objectives, materials/activity references, verification status
- Completion decision record: “met entry requirements?” yes/no — **does not** auto-create intermediate enrolment or auto-admit

#### Enrolment and payment link (D-ADM-08)

Recommended state handoff:

| Academic outcome | Enrolment | Payment | Classroom |
|---|---|---|---|
| Direct admission | Create or set enrolment to **awaiting payment** (`pending_payment` or equivalent existing label) | Learner pays + uploads receipt | After payment **approved** → `admitEnrollmentById` |
| Conditional admission | Same, but classroom or module unlocks may remain restricted until conditions verified (detail configurable) | Same | Access only after payment verify **and** conditions policy |
| Foundation route | No intermediate classroom access; optional separate foundation course enrolment later | No intermediate fee until re-decision | N/A |
| Not suitable | No enrolment / cancelled application | No payment | N/A |

**Change required to existing code (when implemented):** payment approval must refuse to admit if there is no qualifying academic decision (or if course is not in legacy mode). Enrolment PATCH must not treat payment approve and academic admit as one action.

### 4.3 Application layer (recommendation)

| Layer | Proposed location |
|---|---|
| Profile admin CRUD | Admin under `learning:programs` + new permission for publish (exact keys = D-ADM-09) |
| Applicant apply UI | Student/authenticated flow per course; driven by published profile |
| Staff review queue | New admin section (or extend enrolments with academic tab) |
| APIs / server actions | New routes under `/api/admissions/...` or `/app/actions/admissions-*`; keep using `supabaseAdmin` + explicit permission checks |
| Storage | Private or signed paths e.g. `admissions/{applicationId}/...`; do not reuse unauthenticated public receipt upload for sensitive evidence |

---

## 5. Proposed applicant journey and staff review workflow

### 5.1 Applicant journey (courses with a published admission profile)

1. Browse published course → read Programme Report (brochure) and admission summary from profile.
2. Sign in / register.
3. Complete application (D-ADM-01); mark “none” where allowed; upload evidence only if required by profile (D-ADM-03).
4. Submit → status `submitted` / `under_review`; receive confirmation (document pack later).
5. Respond to “additional information required” if asked.
6. Receive academic outcome:
   - **Direct admission** → instructed to pay → upload receipt → wait for payment verification → classroom when `admitted` + active window.
   - **Conditional admission** → see measurable conditions → pay per policy → access rules per conditions.
   - **Foundation route** → foundation plan for identified gaps only → complete verification → **new** academic decision for intermediate entry (not automatic).
   - **Not suitable** → explanation; no payment for this programme.
7. Applicant never self-approves admission or payment.

### 5.2 Staff workflows

**Academic reviewer**

1. Open queue of submitted applications for courses they are authorised to review.
2. See frozen profile version, responses, evidence, competency checklist (for PLC: five entry areas; taught PLC/TIA skills flagged as N/A for entry).
3. Record competency judgements; cannot waive rows marked essential safety/foundation.
4. Choose outcome; enter rationale; for conditional: add measurable conditions; for foundation: generate gap-scoped plan.
5. Append decision history row (detail level = D-ADM-10).

**Payment verifier** (separate responsibility — D-ADM-08)

1. Sees payments only for applications/enrolments in an academically approved payment-eligible state.
2. Approves or rejects receipt.
3. On approve: verify academic gate, then `admitEnrollmentById` (or equivalent).
4. Cannot invent academic approval by approving payment.

**Course owner / programmes admin**

1. Draft admission profile; define competencies and evidence rules per course.
2. Publish version; prior version archived but retained for in-flight applications.

### 5.3 Legacy courses

Courses **without** a published admission profile continue: enrol form → payment → payment verification → admit. Document this as “legacy enrolment mode” so existing programmes are not broken.

---

## 6. Permissions and security matrix

### 6.1 Recommended capability split (keys illustrative until D-ADM-09)

| Capability | Applicant | Academic reviewer | Payment verifier | Course profile editor | Super admin |
|---|---|---|---|---|---|
| Create/edit own draft application | Yes | — | — | — | Yes |
| Submit own application | Yes | — | — | — | Yes |
| Read own application + evidence | Yes | — | — | — | Yes |
| Read others’ applications | No | Yes (scoped) | Limited to payment-needed fields | No | Yes |
| Record academic decision | No | Yes | No | No | Yes |
| Edit admission profile / publish | No | No* | No | Yes | Yes |
| Approve payment / admit classroom | No | No | Yes | No | Yes |
| Waive essential competency | No | No | No | No | No (system rule) |

\*Whether lecturers may review academically is **Unresolved D-ADM-09**.

### 6.2 Mapping to today’s permissions (gap)

| Today | Problem under D-ADM-08 |
|---|---|
| `payments:approve` description includes admitting students | Must stop implying academic admit; admit only after academic gate |
| `learning:students` can PATCH enrolments to `admitted` and approve pending payment | Must require payment permission + academic prerequisite |
| `applications:approve` can review course-linked payments (`canReviewPayment`) | Must not grant payment approve by default for the new flow |
| `support_staff` holds applications + payments + learning students | Role packs must be redesigned when D-ADM-09 is decided |

### 6.3 Data integrity rules (recommendation)

1. Applicants access only rows where `user_id = session.id` (server enforced).
2. Applicants cannot update status to any academic outcome or `admitted`.
3. Payment approval checks: course legacy mode **or** application academic outcome in {direct, conditional with payment allowed} **and** payment pending.
4. Payment approval must not create a new academic decision.
5. Profile publish requires programmes permission; applicants cannot edit profiles.
6. Decision table is insert-only from application code paths.
7. Existing `course_enrollments` / `payments` rows remain untouched by migrations except additive nullable FKs.
8. Prefer private evidence objects + authorised (signed) fetch; harden `/api/public/upload-receipt` or stop using it for admission evidence (it currently has **no auth** and writes public URLs).
9. Keep relying on server-side checks with `supabaseAdmin`; enable deny-all RLS on new admission tables and on `course_enrollments` if client keys could ever touch them.
10. Enforce `isContentUnlocked` (or equivalent) on student learning APIs and `verifyEnrollmentLessonAccess`, not only on the lesson-list UI.

---

## 7. Migration and backward-compatibility strategy

| Step | Approach |
|---|---|
| Schema | Additive tables + nullable `course_enrollments.course_application_id`; no drops |
| Existing enrolments | Unchanged; no backfill of academic decisions |
| Existing payments | Unchanged; continue to work for legacy mode |
| Legacy `applications` / `registrations` | Leave in place for internship/interest forms; do not migrate into course applications automatically |
| Feature flag / per-course opt-in | Classroom admission profile `published` enables new journey; absent profile = current enrol API |
| Payment review code path | Gate admit behind academic check **only when** enrolment has `course_application_id` or course has active profile |
| Free courses | Explicit policy later: either keep instant admit for complimentary packages, or require academic profile too — **do not invent**; flag as implementation config under pilot (D-OPS-01) |
| PLC curriculum | No lesson/course title/publish changes as part of admission work |
| Rollback | Feature flag off + stop writing new application rows; old enrol path remains |

---

## 8. Phased implementation plan

Do not start until management approves this assessment and D-OPS-01 pilot boundary.

| Phase | Scope | Depends on | Exit criteria |
|---|---|---|---|
| **P0 — Design freeze** | Confirm entity names, status enums, legacy mode | This document + D-OPS-01 | Written go-ahead |
| **P1 — Admission profiles** | CRUD + publish versioning + competency/evidence config; seed PLC five competencies for the intermediate course profile only | D-ADM-02/04 approved (done); D-ADM-09 for who publishes | Course owner can publish a profile without affecting enrol |
| **P2 — Applications + evidence** | Applicant form from profile; “none” allowed; evidence upload with auth; staff read-only view | P1; D-ADM-01/03 | Applicant can submit; staff can view |
| **P3 — Academic decisions** | Four outcomes; conditions; append-only decisions; no classroom yet | P2; D-ADM-05; D-ADM-10 minimum fields | Academic decision recorded; learner notified; still no lessons |
| **P4 — Payment gate split** | Enrolment `pending_payment` after direct/conditional; payment approve admits only with academic gate; fix permission overlap | P3; D-ADM-08; D-ADM-09 | Payment alone cannot admit profile-gated courses; academic alone cannot unlock lessons |
| **P5 — Foundation pathway** | Plans, gap-scoped items, completion verification, re-decision | P3; D-ADM-06; foundation duration/fees still separate | Foundation completion ≠ auto intermediate admit |
| **P6 — Diagnostic hook** | Optional/required flag already on profile; wire assessment when D-ADM-07 decided | D-ADM-07 | Configurable without schema rewrite |
| **P7 — Hardening** | Retention jobs (D-ADM-12), SLA displays (D-ADM-11), RLS, signed evidence URLs, audit exports | Pending decisions | Security test pack green |

Phases P1–P4 are the minimum for D-ADM-08 on a pilot course. P5–P7 follow.

---

## 9. Unresolved management decisions — technical implications

| ID | Topic | Technical implication | Can configure later? |
|---|---|---|---|
| **D-ADM-07** | When diagnostic runs and how | Profile already has a mode flag; assessment content, scoring UI, and whether review is blocked until complete wait on this decision | **Yes** — ship profile flag `none/optional/required` without implementing the assessment engine |
| **D-ADM-09** | Which roles approve academic admission, verify payment, final access | Permission keys, `ROLE_PERMISSIONS`, `canReviewPayment`, enrolment PATCH guards | **Must decide before P4 go-live**; scaffolding can use placeholder permissions |
| **D-ADM-10** | Decision-history detail | Column set on `course_application_decisions` (rationale length, attachments, dual control) | **Partially** — start append-only with actor/time/from/to/rationale; extend columns later |
| **D-ADM-11** | Review timeframe | Notifications, dashboards, SLA badges only | **Yes** — no schema blocker |
| **D-ADM-12** | Retention of applications and notes | Scheduled deletion/anonymisation; storage lifecycle | **Yes** after pilot; collect data only with interim retention instruction |
| **D-OPS-01** | Pilot boundary | Which course(s), feature flag, whether free packages exempt, production vs copy | **Must decide before P0 exit** |

Do not treat any row above as approved policy.

---

## 10. Acceptance criteria and testing requirements

### 10.1 Acceptance criteria (for a future implementation)

1. A course with a published admission profile cannot grant classroom lessons until academic decision **and** (for paid) verified payment succeed in that order.
2. Academic `direct_admission` alone leaves content locked (`isContentUnlocked` false).
3. Payment approval without a qualifying academic decision fails for profile-gated enrolments.
4. Payment approval cannot change academic outcome.
5. Applicants read/write only their own applications and evidence.
6. Essential safety/foundation competencies cannot be marked waived.
7. Conditional admission stores measurable conditions.
8. Foundation plan covers only identified gaps; completion does not auto-admit to intermediate.
9. PLC profile lists the five approved entry competencies and does not list TIA/PLC programming as entry prerequisites.
10. Courses without a published profile keep legacy enrol → pay → admit behaviour.
11. Existing enrolments and payments remain valid and queryable.
12. No PLC lesson bodies, titles, or visibility changed by admission work.

### 10.2 Testing requirements

| Area | Tests |
|---|---|
| Unit | Status transitions; waiver block; payment admit gate; profile version freeze at submit |
| API auth | Applicant cannot approve; reviewer without payment permission cannot approve payment; payment verifier without academic permission cannot write academic decisions |
| Integration | Full path Application → Direct admission → Payment → Admit → `isContentUnlocked` true |
| Negative | Payment-first attempt; academic-only access attempt; cross-user evidence fetch |
| Regression | Legacy course enrol; free complimentary enrol (per pilot rules); existing payment UI for non-gated courses |
| Security | Unauthenticated upload rejected for admission evidence; receipt URL not treated as verified payment; upcoming/expired admitted enrolments blocked on student APIs as well as UI |
| Audit | Payment approve and academic decision write append-only history and/or `logAdminAction` |
| Data | Migration additive only; rollback flag restores legacy path |

### 10.3 Pilot suggestion (pending D-OPS-01)

Prefer enabling the profile on a **non-production copy** or feature-flagged course before the live intermediate PLC course; keep seat freeze / `max_seats` ops coordinated.

---

## 11. Summary for management

**Verified today:** course access is enrolment + payment driven. Payment approval admits. Academic competency admission does not exist as a first-class workflow. Legacy `applications`/`registrations` and Programme Report text are not course admission profiles.

**Approved policies require:** per-course configurable profiles, structured applications (including “none”), evidence when justified, four academic outcomes with measurable conditions, foundation pathways, and a hard split between academic decision and payment verification before classroom access.

**Recommended architecture:** additive admission profile + application + decision/condition/foundation tables; link to existing `course_enrollments` and `payments`; opt-in per course; fix payment/enrol APIs so admit is gated; reuse RBAC and R2 with stricter permission separation once D-ADM-09 is set.

**Do not implement** until this assessment is accepted and pilot boundary (D-OPS-01) plus role separation (D-ADM-09) are decided at least for P4.

---

## Appendix A — Key source index

```
lib/enrollment/constants.ts | admit.ts | access.ts | eligibility.ts | packages.ts
lib/payments/enrollment-payment.ts | lib/payments/status.ts
lib/admin/review-payment-core.ts | permissions.ts | nav.ts
lib/admin/data/applications.ts | learning-applications.ts | payments.ts
app/api/learning/enroll/route.ts
app/api/admin/enrollments/route.ts
app/api/public/upload-receipt/route.ts
app/api/admin/payments/review/route.ts
app/actions/student-learning.ts
app/apply/actions.ts
components/learning/course-enroll-form.tsx
components/admin/enrollment-management.tsx | payments-hub.tsx | learning-applications-panel.tsx
lib/storage/object-storage.ts
lib/learning/lesson-integrity.ts
lib/admin/audit-log.ts
scripts/00-create-users-table.sql
scripts/01-create-registrations-table.sql | 03-extend-registrations-table.sql
scripts/02-create-academy-tables.sql
scripts/06-rbac-permissions.sql | 07-manual-payment-verification.sql
scripts/11-course-enrollments.sql | 13-enrollment-access-and-user-link.sql
scripts/57-admin-audit-log.sql
scripts/97-course-report-profiles.sql | 100-enrollment-package-snapshot.sql
```

## Appendix B — Explicit non-actions for this assignment

- No application code changes  
- No migrations created or applied  
- No Supabase data or policy changes  
- No changes to admissions, payments, or student records  
- No publish/deploy/commit/push  
- Pending decisions not converted into approved policy  

**Next step:** Management review of this assessment; explicit approval of architecture and P0/P1 scope before any build.
