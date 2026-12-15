-- P2: Course applications, structured responses, and private evidence (additive / idempotent).
-- Development migration only until separately authorised for production.
-- Does not publish any admission profile or alter lesson content.
-- Application-layer authorization is still required: supabaseAdmin bypasses RLS.

-- ---------------------------------------------------------------------------
-- Applications (profile-frozen at submit)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS course_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  admission_profile_id UUID NOT NULL REFERENCES course_admission_profiles(id) ON DELETE RESTRICT,
  profile_version INT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  applicant_name TEXT,
  applicant_email TEXT,
  applicant_phone TEXT,
  submitted_at TIMESTAMPTZ,
  withdrawn_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT course_applications_profile_version_check CHECK (profile_version >= 1),
  CONSTRAINT course_applications_status_check
    CHECK (
      status IN (
        'draft',
        'submitted',
        'under_review',
        'additional_information_required',
        'withdrawn',
        'direct_admission',
        'conditional_admission',
        'foundation_route',
        'not_suitable'
      )
    ),
  CONSTRAINT course_applications_submitted_at_check
    CHECK (
      (status = 'draft' AND submitted_at IS NULL)
      OR (status <> 'draft')
    )
);

-- One editable draft per user + course
CREATE UNIQUE INDEX IF NOT EXISTS course_applications_one_draft_idx
  ON course_applications (course_id, user_id)
  WHERE status = 'draft';

CREATE INDEX IF NOT EXISTS course_applications_course_status_idx
  ON course_applications (course_id, status, submitted_at DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS course_applications_user_idx
  ON course_applications (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS course_applications_profile_idx
  ON course_applications (admission_profile_id);

-- ---------------------------------------------------------------------------
-- Structured D-ADM-01 responses (supports explicit "none" / not applicable)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS course_application_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES course_applications(id) ON DELETE CASCADE,
  field_key TEXT NOT NULL,
  answer_kind TEXT NOT NULL DEFAULT 'text',
  answer_text TEXT,
  answer_choice TEXT,
  competency_id UUID REFERENCES course_admission_competencies(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT course_application_responses_kind_check
    CHECK (answer_kind IN ('none', 'not_applicable', 'text', 'choice', 'yes_no')),
  CONSTRAINT course_application_responses_field_unique UNIQUE (application_id, field_key)
);

CREATE INDEX IF NOT EXISTS course_application_responses_app_idx
  ON course_application_responses (application_id);

-- ---------------------------------------------------------------------------
-- Evidence files (private storage keys only — no public URLs)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS course_application_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES course_applications(id) ON DELETE CASCADE,
  evidence_requirement_id UUID REFERENCES course_admission_evidence_requirements(id) ON DELETE SET NULL,
  document_type TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INT NOT NULL,
  competency_id UUID REFERENCES course_admission_competencies(id) ON DELETE SET NULL,
  uploaded_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT course_application_evidence_size_check CHECK (size_bytes > 0),
  CONSTRAINT course_application_evidence_type_check
    CHECK (
      document_type IN (
        'academic_certificate',
        'technical_training_certificate',
        'employment_or_internship_record',
        'project_report',
        'portfolio',
        'project_photograph',
        'other_evidence'
      )
    )
);

CREATE INDEX IF NOT EXISTS course_application_evidence_app_idx
  ON course_application_evidence (application_id)
  WHERE deleted_at IS NULL;

-- ---------------------------------------------------------------------------
-- Optional link from enrolment → application (nullable; unused until P4)
-- ---------------------------------------------------------------------------

ALTER TABLE course_enrollments
  ADD COLUMN IF NOT EXISTS course_application_id UUID
    REFERENCES course_applications(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS course_enrollments_application_idx
  ON course_enrollments (course_application_id)
  WHERE course_application_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Draft immutability after submit: block response/evidence edits unless draft
-- or additional_information_required
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION course_application_mutations_allowed(p_application_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM course_applications a
    WHERE a.id = p_application_id
      AND a.status IN ('draft', 'additional_information_required')
  );
$$;

CREATE OR REPLACE FUNCTION prevent_locked_application_response_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT course_application_mutations_allowed(COALESCE(NEW.application_id, OLD.application_id)) THEN
    RAISE EXCEPTION 'Application responses can only be changed while draft or when additional information is required.';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS course_application_responses_lock ON course_application_responses;
CREATE TRIGGER course_application_responses_lock
  BEFORE INSERT OR UPDATE OR DELETE ON course_application_responses
  FOR EACH ROW
  EXECUTE PROCEDURE prevent_locked_application_response_mutation();

CREATE OR REPLACE FUNCTION prevent_locked_application_evidence_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Soft-delete (set deleted_at) is allowed for staff cleanup via service role;
  -- applicant hard mutations only while editable.
  IF TG_OP = 'UPDATE' AND NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL THEN
    RETURN NEW;
  END IF;
  IF NOT course_application_mutations_allowed(COALESCE(NEW.application_id, OLD.application_id)) THEN
    RAISE EXCEPTION 'Application evidence can only be changed while draft or when additional information is required.';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS course_application_evidence_lock ON course_application_evidence;
CREATE TRIGGER course_application_evidence_lock
  BEFORE INSERT OR UPDATE OR DELETE ON course_application_evidence
  FOR EACH ROW
  EXECUTE PROCEDURE prevent_locked_application_evidence_mutation();

-- ---------------------------------------------------------------------------
-- RLS: deny direct PostgREST access (service-role / supabaseAdmin bypasses)
-- ---------------------------------------------------------------------------

ALTER TABLE course_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_application_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_application_evidence ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "course_applications_no_direct_access" ON course_applications;
CREATE POLICY "course_applications_no_direct_access"
  ON course_applications FOR ALL USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "course_application_responses_no_direct_access" ON course_application_responses;
CREATE POLICY "course_application_responses_no_direct_access"
  ON course_application_responses FOR ALL USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "course_application_evidence_no_direct_access" ON course_application_evidence;
CREATE POLICY "course_application_evidence_no_direct_access"
  ON course_application_evidence FOR ALL USING (false) WITH CHECK (false);

COMMENT ON TABLE course_applications IS
  'Learner applications against a frozen published admission profile version. Draft → submitted/under_review; academic outcomes filled in later phases.';
COMMENT ON TABLE course_application_responses IS
  'Structured D-ADM-01 answers. answer_kind=none/not_applicable allows explicit no-experience reporting.';
COMMENT ON TABLE course_application_evidence IS
  'Private evidence objects referenced by storage_key only; serve via short-lived signed GET.';
COMMENT ON COLUMN course_enrollments.course_application_id IS
  'Optional link to the academic application that authorised this enrolment (wired in P4).';

NOTIFY pgrst, 'reload schema';
