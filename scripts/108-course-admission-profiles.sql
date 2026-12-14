-- P1: Course-specific admission profiles (additive / idempotent).
-- Development migration only until separately authorised for production.
-- Does not alter course_enrollments, payments, lesson content, or publish any profile.
-- Application-layer authorization is still required: supabaseAdmin bypasses RLS.

-- ---------------------------------------------------------------------------
-- Profiles (versioned draft | published | archived)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS course_admission_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  version INT NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft',
  title TEXT NOT NULL,
  course_level TEXT NOT NULL DEFAULT 'intermediate',
  target_learners TEXT,
  entry_prerequisites TEXT,
  acceptable_alternatives TEXT,
  reviewer_guidance TEXT,
  diagnostic_assessment_mode TEXT NOT NULL DEFAULT 'none',
  available_outcomes TEXT[] NOT NULL DEFAULT ARRAY[
    'direct_admission',
    'conditional_admission',
    'foundation_route',
    'not_suitable'
  ]::TEXT[],
  notes TEXT,
  supersedes_profile_id UUID REFERENCES course_admission_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ,
  published_by UUID REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT course_admission_profiles_status_check
    CHECK (status IN ('draft', 'published', 'archived')),
  CONSTRAINT course_admission_profiles_version_check
    CHECK (version >= 1),
  CONSTRAINT course_admission_profiles_level_check
    CHECK (
      course_level IN (
        'beginner',
        'general_interest',
        'general_technical',
        'intermediate',
        'advanced',
        'specialized_safety'
      )
    ),
  CONSTRAINT course_admission_profiles_diagnostic_check
    CHECK (diagnostic_assessment_mode IN ('none', 'optional', 'required')),
  CONSTRAINT course_admission_profiles_published_at_check
    CHECK (
      (status = 'published' AND published_at IS NOT NULL)
      OR (status <> 'published')
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS course_admission_profiles_one_draft_idx
  ON course_admission_profiles (course_id)
  WHERE status = 'draft';

CREATE UNIQUE INDEX IF NOT EXISTS course_admission_profiles_one_published_idx
  ON course_admission_profiles (course_id)
  WHERE status = 'published';

CREATE UNIQUE INDEX IF NOT EXISTS course_admission_profiles_course_version_uidx
  ON course_admission_profiles (course_id, version);

CREATE INDEX IF NOT EXISTS course_admission_profiles_course_status_idx
  ON course_admission_profiles (course_id, status, version DESC);

-- ---------------------------------------------------------------------------
-- Entry competencies (profile-scoped)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS course_admission_competencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES course_admission_profiles(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  label TEXT NOT NULL,
  description TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  is_required BOOLEAN NOT NULL DEFAULT true,
  essential_safety_or_foundation BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT course_admission_competencies_sort_check CHECK (sort_order >= 0),
  CONSTRAINT course_admission_competencies_code_unique UNIQUE (profile_id, code)
);

CREATE INDEX IF NOT EXISTS course_admission_competencies_profile_idx
  ON course_admission_competencies (profile_id, sort_order);

-- ---------------------------------------------------------------------------
-- Supporting-evidence requirements (profile-scoped)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS course_admission_evidence_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES course_admission_profiles(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL,
  label TEXT NOT NULL,
  guidance TEXT,
  is_required BOOLEAN NOT NULL DEFAULT false,
  applies_to_competency_id UUID REFERENCES course_admission_competencies(id) ON DELETE SET NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT course_admission_evidence_sort_check CHECK (sort_order >= 0),
  CONSTRAINT course_admission_evidence_type_check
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

CREATE INDEX IF NOT EXISTS course_admission_evidence_profile_idx
  ON course_admission_evidence_requirements (profile_id, sort_order);

-- ---------------------------------------------------------------------------
-- Outcome guidance notes for reviewers
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS course_admission_outcome_guidance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES course_admission_profiles(id) ON DELETE CASCADE,
  outcome TEXT NOT NULL,
  guidance TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT course_admission_outcome_guidance_outcome_check
    CHECK (
      outcome IN (
        'direct_admission',
        'conditional_admission',
        'foundation_route',
        'not_suitable'
      )
    ),
  CONSTRAINT course_admission_outcome_guidance_unique UNIQUE (profile_id, outcome)
);

CREATE INDEX IF NOT EXISTS course_admission_outcome_guidance_profile_idx
  ON course_admission_outcome_guidance (profile_id, sort_order);

-- ---------------------------------------------------------------------------
-- Immutability: published/archived profiles are not edited in place
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION admission_profile_writes_allowed()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(current_setting('app.admission_profile_write', true), '') = '1';
$$;

CREATE OR REPLACE FUNCTION prevent_admission_profile_update()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF admission_profile_writes_allowed() THEN
    RETURN NEW;
  END IF;
  IF OLD.status IN ('published', 'archived') THEN
    RAISE EXCEPTION 'Published and archived admission profiles cannot be modified in place.';
  END IF;
  IF NEW.status IN ('published', 'archived') AND OLD.status = 'draft' THEN
    RAISE EXCEPTION 'Publish admission profiles through the authorised publish path only.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS course_admission_profiles_immutable_update ON course_admission_profiles;
CREATE TRIGGER course_admission_profiles_immutable_update
  BEFORE UPDATE ON course_admission_profiles
  FOR EACH ROW
  EXECUTE PROCEDURE prevent_admission_profile_update();

CREATE OR REPLACE FUNCTION prevent_admission_profile_child_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_status TEXT;
  v_profile_id UUID;
BEGIN
  IF admission_profile_writes_allowed() THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  v_profile_id := COALESCE(NEW.profile_id, OLD.profile_id);
  SELECT status INTO v_status
  FROM course_admission_profiles
  WHERE id = v_profile_id;

  IF NOT FOUND THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  IF v_status IN ('published', 'archived') THEN
    RAISE EXCEPTION 'Cannot change competencies or evidence on a % admission profile.', v_status;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS course_admission_competencies_immutable ON course_admission_competencies;
CREATE TRIGGER course_admission_competencies_immutable
  BEFORE INSERT OR UPDATE OR DELETE ON course_admission_competencies
  FOR EACH ROW
  EXECUTE PROCEDURE prevent_admission_profile_child_mutation();

DROP TRIGGER IF EXISTS course_admission_evidence_immutable ON course_admission_evidence_requirements;
CREATE TRIGGER course_admission_evidence_immutable
  BEFORE INSERT OR UPDATE OR DELETE ON course_admission_evidence_requirements
  FOR EACH ROW
  EXECUTE PROCEDURE prevent_admission_profile_child_mutation();

DROP TRIGGER IF EXISTS course_admission_outcome_guidance_immutable ON course_admission_outcome_guidance;
CREATE TRIGGER course_admission_outcome_guidance_immutable
  BEFORE INSERT OR UPDATE OR DELETE ON course_admission_outcome_guidance
  FOR EACH ROW
  EXECUTE PROCEDURE prevent_admission_profile_child_mutation();

-- ---------------------------------------------------------------------------
-- RLS: deny direct PostgREST access (service-role / supabaseAdmin bypasses)
-- ---------------------------------------------------------------------------

ALTER TABLE course_admission_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_admission_competencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_admission_evidence_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_admission_outcome_guidance ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "course_admission_profiles_no_direct_access" ON course_admission_profiles;
CREATE POLICY "course_admission_profiles_no_direct_access"
  ON course_admission_profiles FOR ALL USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "course_admission_competencies_no_direct_access" ON course_admission_competencies;
CREATE POLICY "course_admission_competencies_no_direct_access"
  ON course_admission_competencies FOR ALL USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "course_admission_evidence_no_direct_access" ON course_admission_evidence_requirements;
CREATE POLICY "course_admission_evidence_no_direct_access"
  ON course_admission_evidence_requirements FOR ALL USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "course_admission_outcome_guidance_no_direct_access" ON course_admission_outcome_guidance;
CREATE POLICY "course_admission_outcome_guidance_no_direct_access"
  ON course_admission_outcome_guidance FOR ALL USING (false) WITH CHECK (false);

COMMENT ON TABLE course_admission_profiles IS
  'Versioned course admission requirements. Only status=published activates the new applicant workflow. Draft edits do not affect historical applications (P2+).';
COMMENT ON TABLE course_admission_competencies IS
  'Entry competencies for a specific admission profile version. Essential safety/foundation rows must not be waived in later decision phases.';
COMMENT ON TABLE course_admission_evidence_requirements IS
  'Supporting document requirements driven by the course admission profile.';
COMMENT ON TABLE course_admission_outcome_guidance IS
  'Reviewer guidance per academic outcome for a profile version.';

NOTIFY pgrst, 'reload schema';
