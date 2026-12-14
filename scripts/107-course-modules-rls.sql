-- Stage 1 safeguard: deny direct PostgREST access to course_modules.
-- Mirrors curriculum_learning_outcomes deny-direct RLS (scripts/103).
-- Service-role / supabaseAdmin bypasses RLS and remains the authoring path.
-- Do not apply until explicitly authorized for production.

ALTER TABLE course_modules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "course_modules_no_direct_access" ON course_modules;
CREATE POLICY "course_modules_no_direct_access"
  ON course_modules
  FOR ALL
  USING (false)
  WITH CHECK (false);

COMMENT ON TABLE course_modules IS
  'Lesson groups for a course. Direct anon/authenticated access denied; use service-role server APIs. Deleting a module SET NULLs lesson.module_id only.';

NOTIFY pgrst, 'reload schema';
