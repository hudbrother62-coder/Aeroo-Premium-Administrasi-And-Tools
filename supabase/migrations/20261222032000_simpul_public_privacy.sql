BEGIN;
CREATE FUNCTION public.simpul_public_totals_v2(p_month date,p_span integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
WITH period AS (
 SELECT (date_trunc('month',p_month)+interval '1 month')::date AS endpoint,
 (now() at time zone 'Asia/Jakarta')::date AS today
 WHERE p_span IN (1,3,6)
), counts AS (
 SELECT count(*) FILTER (WHERE r.status='H') AS hadir,
 count(*) FILTER (WHERE r.status='I') AS izin,
 count(*) FILTER (WHERE r.status='A') AS alpa,
 count(*) FILTER (WHERE r.id IS NOT NULL AND r.status IS NULL) AS belum,
 count(DISTINCT e.id) AS pertemuan
 FROM period p
 JOIN public.attendance_events e ON e.event_date>=p.endpoint-make_interval(months=>p_span) AND e.event_date<p.endpoint AND e.event_date<=p.today
 AND e.state IN ('ONGOING','COMPLETED','LOCKED') AND e.audience::text<>'PENGURUS'
 LEFT JOIN public.attendance_records r ON r.event_id=e.id
)
SELECT jsonb_build_object('hadir',hadir,'izin',izin,'alpa',alpa,'belum',belum,'pertemuan',pertemuan) FROM counts;
$$;
REVOKE ALL ON FUNCTION public.simpul_public_totals_v2(date,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.simpul_public_totals_v2(date,integer) TO anon,authenticated;
REVOKE EXECUTE ON FUNCTION public.viewer_data(text),public.record_viewer_visit(text,text),public.create_public_viewer_session() FROM PUBLIC,anon,authenticated;
DO $guard$
DECLARE fn regprocedure; ddl text; needle text := '  v_role := public.current_app_role();'; replacement text;
BEGIN
 replacement := needle || E'\n  IF v_role IS NULL OR v_role::text=\'VIEWER\' THEN RAISE EXCEPTION \'Data rinci hanya untuk petugas.\' USING ERRCODE=\'42501\'; END IF;';
 FOREACH fn IN ARRAY ARRAY['public.attendance_recap_scoped(text,text,uuid,uuid,uuid)'::regprocedure,'public.simpul_attendance_history_month(text,text,uuid)'::regprocedure] LOOP
  ddl:=pg_get_functiondef(fn);
  IF position(needle in ddl)=0 THEN RAISE EXCEPTION 'Unsupported function revision: %',fn; END IF;
  EXECUTE replace(ddl,needle,replacement);
 END LOOP;
 ddl:=pg_get_functiondef('public.target_review_catalog(uuid)'::regprocedure);
 IF position(chr(10)||'  select coalesce(' in ddl)=0 OR position(E'  );\n' || '$function$' in ddl)=0 THEN RAISE EXCEPTION 'Unsupported target catalog revision'; END IF;
 EXECUTE replace(replace(ddl,chr(10)||'  select coalesce(',chr(10)||'  select case when public.current_app_role()::text in (''ADMIN'',''DEWAN_GURU'',''KELOMPOK'') then coalesce('),E'  );\n' || '$function$',E'  ) else null::jsonb end;\n' || '$function$');
END;
$guard$;
COMMIT;

