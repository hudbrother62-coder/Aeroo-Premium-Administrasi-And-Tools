-- Filter the running view; no event or status is modified.
BEGIN;
DO $$
DECLARE ddl text;
BEGIN
  ddl:=pg_get_functiondef('public.attendance_recap_scoped(text,text,uuid,uuid,uuid)'::regprocedure);
  IF position('AND (p_event_id IS NULL OR e.id=p_event_id)' in ddl)=0 THEN RAISE EXCEPTION 'Unsupported recap source'; END IF;
  EXECUTE replace(ddl, 'AND (p_event_id IS NULL OR e.id=p_event_id)', 'AND (p_event_id IS NULL OR e.id=p_event_id) AND (p_event_id IS NOT NULL OR e.event_date <= (now() AT TIME ZONE ''Asia/Jakarta'')::date)');
  ddl:=pg_get_functiondef('public.dashboard_scope_snapshot_v1(text,integer)'::regprocedure);
  IF position('where e.event_date>=v_from and e.event_date<v_next' in ddl)=0 THEN RAISE EXCEPTION 'Unsupported dashboard source'; END IF;
  EXECUTE replace(ddl,'where e.event_date>=v_from and e.event_date<v_next','where e.event_date>=v_from and e.event_date<v_next and e.event_date <= (now() AT TIME ZONE ''Asia/Jakarta'')::date');
END $$;
COMMIT;
