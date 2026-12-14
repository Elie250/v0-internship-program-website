-- P1: Transactional publish for course admission profiles.
-- Run after scripts/108-course-admission-profiles.sql.
-- Does not seed or publish the PLC pilot. Application layer still blocks PLC publish
-- until management sets PLC_PILOT_PUBLISH_ALLOWED.

CREATE OR REPLACE FUNCTION publish_course_admission_profile(
  p_profile_id UUID,
  p_actor_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_course_id UUID;
  v_status TEXT;
  v_now TIMESTAMPTZ := NOW();
  v_prev UUID;
BEGIN
  PERFORM set_config('app.admission_profile_write', '1', true);

  SELECT course_id, status
  INTO v_course_id, v_status
  FROM course_admission_profiles
  WHERE id = p_profile_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Admission profile not found.';
  END IF;

  IF v_status <> 'draft' THEN
    RAISE EXCEPTION 'Only a draft admission profile can be published.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM course_admission_competencies WHERE profile_id = p_profile_id
  ) THEN
    RAISE EXCEPTION 'Add at least one entry competency before publishing.';
  END IF;

  SELECT id INTO v_prev
  FROM course_admission_profiles
  WHERE course_id = v_course_id
    AND status = 'published'
  FOR UPDATE;

  IF v_prev IS NOT NULL THEN
    UPDATE course_admission_profiles
    SET
      status = 'archived',
      updated_at = v_now,
      updated_by = p_actor_id
    WHERE id = v_prev;
  END IF;

  UPDATE course_admission_profiles
  SET
    status = 'published',
    published_at = v_now,
    published_by = p_actor_id,
    updated_at = v_now,
    updated_by = p_actor_id
  WHERE id = p_profile_id;

  RETURN p_profile_id;
END;
$$;

COMMENT ON FUNCTION publish_course_admission_profile(UUID, UUID) IS
  'Publishes a draft admission profile and archives any previously published profile for the same course. Application layer must still block PLC pilot publish until authorised.';

NOTIFY pgrst, 'reload schema';
