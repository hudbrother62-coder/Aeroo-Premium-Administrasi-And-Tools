BEGIN;
-- Event and participant indexes already exist. This FK was not indexed, so
-- the old nested PostgREST projection scanned correction history per attendee.
CREATE INDEX IF NOT EXISTS simpul_attendance_changes_record_idx
  ON public.attendance_changes(record_id, id);

-- Same access contract as the existing SELECT policies on the four tables:
-- staff + attendance.read + scoped event visibility, then can_write_event
-- for correction history and can_read_member for gender (ADMIN shortcut).
-- Checking the event once avoids repeated scope/session lookups for each
-- attendance record and each correction. This function never writes data.
CREATE OR REPLACE FUNCTION public.simpul_attendance_detail_v2(p_event_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security='off'
AS $detail$
DECLARE
  staff_role public.app_role;
  e public.attendance_events%rowtype;
  show_changes boolean;
  roster jsonb;
BEGIN
  staff_role:=public.current_app_role();
  IF staff_role IS NULL OR staff_role::text NOT IN ('ADMIN','DEWAN_GURU','KELOMPOK')
     OR NOT coalesce(public.has_app_permission('attendance.read'),false) THEN
    RAISE EXCEPTION 'Akses detail presensi ditolak.' USING ERRCODE='42501';
  END IF;
  SELECT * INTO e FROM public.attendance_events WHERE id=p_event_id;
  IF NOT FOUND OR NOT coalesce(public.can_read_scoped_audience(e.audience,e.class_id),false) THEN
    RETURN NULL;
  END IF;
  show_changes:=coalesce(public.can_write_event(e.id),false);
  SELECT coalesce(jsonb_agg(
      to_jsonb(r)
      || jsonb_build_object('attendance_changes',
         CASE WHEN show_changes THEN coalesce((
           SELECT jsonb_agg(to_jsonb(c) ORDER BY c.id)
           FROM public.attendance_changes c WHERE c.record_id=r.id
         ),'[]'::jsonb) ELSE '[]'::jsonb END)
      || CASE WHEN e.audience='KELOMPOK' THEN jsonb_build_object('gender',(
           SELECT m.gender FROM public.members m
           WHERE m.id=coalesce(r.member_id,r.participant_key)
             AND CASE WHEN staff_role='ADMIN' THEN true ELSE coalesce(public.can_read_member(m.id),false) END
         )) ELSE '{}'::jsonb END
      ORDER BY r.participant_key),'[]'::jsonb) INTO roster
    FROM public.attendance_records r WHERE r.event_id=e.id;
  RETURN to_jsonb(e)||jsonb_build_object('attendance_records',roster);
END;
$detail$;
REVOKE ALL ON FUNCTION public.simpul_attendance_detail_v2(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.simpul_attendance_detail_v2(uuid) TO anon,authenticated;
COMMIT;
