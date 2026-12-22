-- Only future inserts and explicit field edits are validated; no backfill.
BEGIN;
CREATE FUNCTION public.simpul_clean_changed_phone(p text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE q text; digits text;
BEGIN
  IF p IS NULL OR btrim(p)='' THEN RETURN NULL; END IF;
  IF p !~ '^[+0-9() .-]+$' THEN RAISE EXCEPTION 'Nomor HP tidak valid' USING ERRCODE='23514'; END IF;
  q:=regexp_replace(p,'[() .-]','','g');
  IF q !~ '^\+?[0-9]{8,15}$' THEN RAISE EXCEPTION 'Nomor HP harus 8–15 digit' USING ERRCODE='23514'; END IF;
  digits:=ltrim(q,'+');
  IF digits LIKE '08%' THEN RETURN '+62'||substring(digits from 2); END IF;
  IF digits LIKE '62%' THEN RETURN '+'||digits; END IF;
  RETURN q;
END $$;
REVOKE ALL ON FUNCTION public.simpul_clean_changed_phone(text) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.simpul_forward_member_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE previous public.members%ROWTYPE; existed boolean:=false;
BEGIN
  IF TG_OP='UPDATE' THEN previous:=OLD; existed:=true;
  ELSE
    -- The existing save_member RPC uses INSERT ON CONFLICT for edits.
    -- Preserve unchanged old values even during the BEFORE INSERT phase.
    SELECT * INTO previous FROM public.members WHERE id=NEW.id;
    existed:=FOUND;
  END IF;
  IF NOT existed OR NEW.name IS DISTINCT FROM previous.name THEN
    NEW.name:=btrim(regexp_replace(normalize(NEW.name,NFC),'[[:space:]]+',' ','g'));
    IF NEW.name IS NULL OR char_length(NEW.name) NOT BETWEEN 2 AND 160 THEN RAISE EXCEPTION 'Nama harus 2–160 karakter' USING ERRCODE='23514'; END IF;
  END IF;
  IF NOT existed OR NEW.phone IS DISTINCT FROM previous.phone THEN NEW.phone:=public.simpul_clean_changed_phone(NEW.phone); END IF;
  IF NOT existed OR NEW.guardian_phone IS DISTINCT FROM previous.guardian_phone THEN NEW.guardian_phone:=public.simpul_clean_changed_phone(NEW.guardian_phone); END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.simpul_forward_member_fields() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER simpul_forward_member_fields BEFORE INSERT OR UPDATE OF name,phone,guardian_phone ON public.members
FOR EACH ROW EXECUTE FUNCTION public.simpul_forward_member_fields();
DO $$
DECLARE ddl text;
BEGIN
  ddl:=pg_get_functiondef('public.save_member(uuid,integer,jsonb,jsonb)'::regprocedure);
  IF position('trim(p_person->>''name''),' in ddl)=0 THEN RAISE EXCEPTION 'Unexpected save_member revision'; END IF;
  EXECUTE replace(ddl,'trim(p_person->>''name''),','p_person->>''name'',');
END $$;
COMMIT;
