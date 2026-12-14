-- P1: Seed DRAFT admission profile for PLC Programming Fundamentals.
-- Course UUID: 009a706d-79ab-4f91-b9c2-a8a924d2bf3c
-- Does NOT publish. Does NOT activate the new admission workflow.
-- Safe to re-run: skips if a draft (or any profile) already exists for the course.
-- Do not apply to production until separately authorised.

DO $$
DECLARE
  v_course_id UUID := '009a706d-79ab-4f91-b9c2-a8a924d2bf3c';
  v_profile_id UUID;
  v_existing INT;
  v_course_exists INT;
BEGIN
  SELECT COUNT(*) INTO v_course_exists FROM courses WHERE id = v_course_id;
  IF v_course_exists = 0 THEN
    RAISE NOTICE 'PLC course % not found — skipping draft admission profile seed.', v_course_id;
    RETURN;
  END IF;

  SELECT COUNT(*) INTO v_existing
  FROM course_admission_profiles
  WHERE course_id = v_course_id;

  IF v_existing > 0 THEN
    RAISE NOTICE 'Admission profile(s) already exist for PLC course — skipping seed.';
    RETURN;
  END IF;

  INSERT INTO course_admission_profiles (
    course_id,
    version,
    status,
    title,
    course_level,
    target_learners,
    entry_prerequisites,
    acceptable_alternatives,
    reviewer_guidance,
    diagnostic_assessment_mode,
    available_outcomes,
    notes
  ) VALUES (
    v_course_id,
    1,
    'draft',
    'PLC Programming Fundamentals — Intermediate entry profile',
    'intermediate',
    'Technicians, engineering graduates, and practitioners seeking intermediate Siemens S7-1200/S7-1500 and TIA Portal competence. Not intended as a first introduction to electricity.',
    'Demonstrable readiness in basic electrical principles and safety, common electrical components, basic control circuits, reading basic electrical diagrams, and computer literacy. Formal academic qualifications are not universally mandatory.',
    'Relevant employment, internship, workshop practice, or demonstrated competence may satisfy entry readiness in place of formal certificates where the reviewer is satisfied.',
    'Assess the five entry competencies only. Do not treat PLC programming, Ladder Logic, Siemens TIA Portal, PLC hardware configuration, HMI/SCADA, or advanced automation as admission prerequisites — those are programme learning outcomes. Essential safety and foundational competencies must not be waived. Allow applicants to report no formal qualification or experience in a given area.',
    'none',
    ARRAY[
      'direct_admission',
      'conditional_admission',
      'foundation_route',
      'not_suitable'
    ]::TEXT[],
    'P1 draft seed. Must remain draft until management authorises publication. Publishing activates the new admission workflow for new applicants only.'
  )
  RETURNING id INTO v_profile_id;

  INSERT INTO course_admission_competencies (
    profile_id, code, label, description, sort_order, is_required, essential_safety_or_foundation
  ) VALUES
    (
      v_profile_id,
      'elec_principles_safety',
      'Basic electrical principles and safety',
      'Understands fundamental electrical concepts and safe working practice around electrical systems.',
      1,
      true,
      true
    ),
    (
      v_profile_id,
      'elec_components',
      'Recognition of common electrical components',
      'Can identify common devices used in electrical and control installations.',
      2,
      true,
      true
    ),
    (
      v_profile_id,
      'elec_control_circuits',
      'Basic electrical control circuits',
      'Understands simple control circuit behaviour (for example start/stop and interlocking concepts at a basic level).',
      3,
      true,
      true
    ),
    (
      v_profile_id,
      'elec_diagrams',
      'Reading basic electrical diagrams',
      'Can interpret basic electrical and control diagrams sufficiently to follow supervised practical work.',
      4,
      true,
      true
    ),
    (
      v_profile_id,
      'computer_literacy',
      'Computer literacy',
      'Can use a personal computer for study, file handling, and engineering software at a basic level.',
      5,
      true,
      false
    );

  INSERT INTO course_admission_evidence_requirements (
    profile_id, document_type, label, guidance, is_required, sort_order
  ) VALUES
    (
      v_profile_id,
      'technical_training_certificate',
      'Technical training certificate (optional)',
      'Upload only if available. Formal certificates are not universally mandatory.',
      false,
      1
    ),
    (
      v_profile_id,
      'employment_or_internship_record',
      'Employment or internship record (optional)',
      'Evidence of relevant practical exposure where it supports readiness.',
      false,
      2
    ),
    (
      v_profile_id,
      'other_evidence',
      'Other evidence of practical competence (optional)',
      'Project notes, photographs, or portfolios may be attached when helpful.',
      false,
      3
    );

  INSERT INTO course_admission_outcome_guidance (
    profile_id, outcome, guidance, sort_order
  ) VALUES
    (
      v_profile_id,
      'direct_admission',
      'Sufficient readiness demonstrated across the five entry competencies. Proceed to payment only after this academic decision; classroom access still requires verified payment.',
      1
    ),
    (
      v_profile_id,
      'conditional_admission',
      'Limited gaps that can be addressed through specified, measurable preparation activities. Document conditions and verification criteria. Do not waive essential safety or foundational competencies.',
      2
    ),
    (
      v_profile_id,
      'foundation_route',
      'Substantial gaps requiring foundational learning before intermediate entry. Create a foundation plan covering only identified gaps. Foundation completion does not automatically grant intermediate admission.',
      3
    ),
    (
      v_profile_id,
      'not_suitable',
      'Preparation or learning needs do not match this programme even with reasonable preparation. Record a clear rationale. Do not auto-reject solely for lacking a formal academic qualification.',
      4
    );

  -- Guard: seed must never create a published row.
  IF EXISTS (
    SELECT 1 FROM course_admission_profiles
    WHERE id = v_profile_id AND status <> 'draft'
  ) THEN
    RAISE EXCEPTION 'PLC admission profile seed produced a non-draft status — aborting.';
  END IF;

  RAISE NOTICE 'Created DRAFT PLC admission profile % (unpublished).', v_profile_id;
END $$;

NOTIFY pgrst, 'reload schema';
