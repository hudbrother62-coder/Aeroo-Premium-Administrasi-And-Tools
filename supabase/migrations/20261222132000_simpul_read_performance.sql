BEGIN;
-- Evaluate the request-wide staff role once per statement; no auth result is
-- cached across requests. Keep restrictive policies and their role predicate.
DO $migration$
DECLARE p record;
BEGIN
 FOR p IN SELECT tablename,policyname FROM pg_policies
 WHERE schemaname='public' AND policyname='simpul_staff_detail_read' AND cmd='SELECT'
   AND permissive='RESTRICTIVE'
   AND qual='((current_app_role())::text = ANY (ARRAY[''ADMIN''::text, ''DEWAN_GURU''::text, ''KELOMPOK''::text]))'
 LOOP
  EXECUTE format('ALTER POLICY %I ON public.%I USING (((SELECT public.current_app_role())::text) IN (''ADMIN'',''DEWAN_GURU'',''KELOMPOK''))',p.policyname,p.tablename);
 END LOOP;
END $migration$;
-- The original can_read_member predicate returns true for ADMIN because
-- has_app_permission and current_app_role both return ADMIN's full access.
-- Other staff still execute exactly the pre-existing predicate.
ALTER POLICY members_read ON public.members USING
 (CASE WHEN (SELECT public.current_app_role())='ADMIN'::public.app_role THEN true ELSE public.can_read_member(id) END);
-- For ADMIN the original category-related predicates are true only with an
-- existing category. Use the same existence test, without repeating the
-- session hash, permission and audience checks per child row.
DO $migration$
DECLARE p record;
BEGIN
 FOR p IN SELECT tablename,policyname,qual FROM pg_policies
 WHERE schemaname='public' AND (tablename,policyname) IN
 (('member_memberships','memberships_read'),('member_categories','member_categories_read'))
 LOOP
  IF position('can_read_member(member_id)' in p.qual)=0 THEN RAISE EXCEPTION 'Unexpected membership policy'; END IF;
  EXECUTE format('ALTER POLICY %I ON public.%I USING (CASE WHEN (SELECT public.current_app_role())=''ADMIN''::public.app_role THEN EXISTS (SELECT 1 FROM public.categories c WHERE c.id=%I.category_id) ELSE (%s) END)',p.policyname,p.tablename,p.tablename,p.qual);
 END LOOP;
END $migration$;
ALTER POLICY attendance_events_read ON public.attendance_events USING
 ((SELECT public.has_app_permission('attendance.read')) AND public.can_read_scoped_audience(audience,class_id));
-- can_read_event is precisely a lookup of attendance_events by id and the
-- same can_read_scoped_audience. The events SELECT RLS also requires attendance.read
-- and the unchanged restrictive staff policy. A set/subplan avoids executing the
-- security-definer function for every attendance record. Orphan/null IDs remain denied.
ALTER POLICY attendance_records_read ON public.attendance_records USING
 ((SELECT public.has_app_permission('attendance.read')) AND event_id IN (SELECT e.id FROM public.attendance_events e));
ALTER POLICY journals_read ON public.journals USING
 ((SELECT public.has_app_permission('journal.read')) AND CASE
 WHEN public.journal_audience(journal_kind)='CABERAWIT'::public.audience_type THEN CASE
 WHEN class_id IS NOT NULL THEN public.can_read_caberawit_class(class_id)
 WHEN event_id IS NOT NULL THEN public.can_read_event(event_id)
 ELSE (SELECT public.can_read_audience_global('CABERAWIT'::public.audience_type)) END
 ELSE public.can_read_audience(public.journal_audience(journal_kind)) END);
ALTER POLICY learning_targets_read ON public.learning_targets USING
 ((SELECT public.has_app_permission('target.read')) AND (class_id IS NULL OR public.can_read_class(class_id)));
COMMIT;
