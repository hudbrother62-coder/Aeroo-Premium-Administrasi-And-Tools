BEGIN;
CREATE TABLE IF NOT EXISTS public.simpul_attendance_finalize_exceptions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id uuid NOT NULL REFERENCES public.attendance_events(id) ON DELETE RESTRICT,
  actor_id uuid NOT NULL REFERENCES public.app_users(id) ON DELETE RESTRICT,
  reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 5 AND 1000),
  missing_keys uuid[] NOT NULL CHECK(cardinality(missing_keys)>0),
  recorded_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.simpul_attendance_finalize_exceptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.simpul_attendance_finalize_exceptions FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.simpul_finalize_with_exception(p_event_id uuid,p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid; v_missing uuid[]; v_state text;
BEGIN
  v_actor:=public.current_app_user_id();
  IF v_actor IS NULL OR public.current_app_role()::text IS DISTINCT FROM 'ADMIN' THEN
    RAISE EXCEPTION 'Pengecualian hanya untuk admin' USING ERRCODE='42501';
  END IF;
  SELECT state INTO v_state FROM public.attendance_events WHERE id=p_event_id FOR UPDATE;
  IF v_state IS DISTINCT FROM 'ONGOING' THEN RAISE EXCEPTION 'Kegiatan belum berjalan'; END IF;
  SELECT array_agg(participant_key ORDER BY participant_key) INTO v_missing
  FROM public.attendance_records WHERE event_id=p_event_id AND status IS NULL;
  IF v_missing IS NULL THEN RAISE EXCEPTION 'Tidak ada status kosong'; END IF;
  INSERT INTO public.simpul_attendance_finalize_exceptions(event_id,actor_id,reason,missing_keys)
  VALUES(p_event_id,v_actor,trim(p_reason),v_missing);
  UPDATE public.attendance_events SET state='COMPLETED' WHERE id=p_event_id;
END;
$$;
REVOKE ALL ON FUNCTION public.simpul_finalize_with_exception(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.simpul_finalize_with_exception(uuid,text) TO anon,authenticated;

CREATE OR REPLACE FUNCTION public.simpul_guard_attendance_finalize()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_missing uuid[];
BEGIN
  IF NEW.state NOT IN ('COMPLETED','LOCKED') OR OLD.state IN ('COMPLETED','LOCKED') THEN RETURN NEW; END IF;
  SELECT array_agg(participant_key ORDER BY participant_key) INTO v_missing
  FROM public.attendance_records WHERE event_id=NEW.id AND status IS NULL;
  IF v_missing IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.simpul_attendance_finalize_exceptions x
    WHERE x.event_id=NEW.id AND x.missing_keys=v_missing AND x.recorded_at=now()
      AND x.actor_id=public.current_app_user_id()
  ) THEN RAISE EXCEPTION 'Masih ada peserta berstatus Belum dicatat.' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.simpul_guard_attendance_finalize() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER simpul_require_filled_on_finalize BEFORE UPDATE OF state ON public.attendance_events
FOR EACH ROW EXECUTE FUNCTION public.simpul_guard_attendance_finalize();
COMMIT;
