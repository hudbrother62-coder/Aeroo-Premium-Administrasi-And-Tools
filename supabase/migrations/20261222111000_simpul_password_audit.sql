BEGIN;
CREATE OR REPLACE FUNCTION public.simpul_safe_audit_fields(p jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN p IS NULL THEN NULL ELSE
   COALESCE((SELECT jsonb_object_agg(key,value) FROM jsonb_each(p)
   WHERE key IN ('name','display_name','title','member_name_snapshot','status','state','role','active','event_date','journal_date','revision','sort_order','class_id','level_id','audience','category_id')), '{}'::jsonb) END
$$;
REVOKE ALL ON FUNCTION public.simpul_safe_audit_fields(jsonb) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.audit_resource_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid; v_id text;
BEGIN
  v_actor:=public.current_app_user_id();
  IF v_actor IS NULL THEN RETURN coalesce(NEW,OLD); END IF;
  v_id:=coalesce(to_jsonb(NEW)->>'id',to_jsonb(OLD)->>'id');
  INSERT INTO public.audit_logs(actor_user_id,action,resource_type,resource_id,before_data,after_data)
  VALUES(v_actor,lower(TG_OP),TG_TABLE_NAME,v_id,
    CASE WHEN TG_OP IN ('UPDATE','DELETE') THEN public.simpul_safe_audit_fields(to_jsonb(OLD)) END,
    CASE WHEN TG_OP IN ('INSERT','UPDATE') THEN public.simpul_safe_audit_fields(to_jsonb(NEW)) END);
  RETURN coalesce(NEW,OLD);
END $$;
REVOKE ALL ON FUNCTION public.audit_resource_change() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.simpul_audit_detail(p_resource text,p_action text)
RETURNS TABLE(id bigint,actor_name text,action text,resource_type text,resource_id text,created_at timestamptz,before_data jsonb,after_data jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF public.current_app_role()::text IS DISTINCT FROM 'ADMIN' THEN RAISE EXCEPTION 'Akses audit ditolak' USING ERRCODE='42501'; END IF;
  RETURN QUERY SELECT x.id,u.display_name,x.action,x.resource_type,x.resource_id,x.created_at,
    public.simpul_safe_audit_fields(x.before_data),public.simpul_safe_audit_fields(x.after_data)
  FROM public.audit_logs x LEFT JOIN public.app_users u ON u.id=x.actor_user_id
  WHERE (nullif(p_resource,'') IS NULL OR x.resource_type=p_resource)
    AND (nullif(p_action,'') IS NULL OR x.action=p_action)
  ORDER BY x.created_at DESC,x.id DESC LIMIT 200;
END $$;
REVOKE ALL ON FUNCTION public.simpul_audit_detail(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.simpul_audit_detail(text,text) TO anon,authenticated;
REVOKE SELECT ON public.audit_logs FROM anon,authenticated,PUBLIC;

CREATE OR REPLACE FUNCTION public.simpul_change_my_password(p_old text,p_new text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE who uuid; old_hash text;
BEGIN
  who:=public.current_app_user_id();
  IF who IS NULL OR public.current_app_role()::text NOT IN ('ADMIN','DEWAN_GURU','KELOMPOK')
    OR p_old IS NULL OR p_new IS NULL OR octet_length(p_old)>72 OR octet_length(p_new)>72
    OR length(p_new)<12 OR p_new=p_old THEN RETURN false; END IF;
  SELECT u.password_hash INTO old_hash FROM public.app_users u WHERE u.id=who AND u.active FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF (SELECT count(*) FROM public.audit_logs l WHERE l.actor_user_id=who AND l.action='password_change_declined' AND l.created_at>now()-interval '15 minutes')>=5 THEN RETURN false; END IF;
  IF old_hash IS NULL OR extensions.crypt(p_old,old_hash) IS DISTINCT FROM old_hash THEN
    INSERT INTO public.audit_logs(actor_user_id,action,resource_type,resource_id) VALUES(who,'password_change_declined','app_users',who::text);
    RETURN false;
  END IF;
  UPDATE public.app_users SET password_hash=extensions.crypt(p_new,extensions.gen_salt('bf',12)) WHERE id=who;
  UPDATE public.app_sessions SET revoked_at=clock_timestamp() WHERE user_id=who AND revoked_at IS NULL;
  INSERT INTO public.audit_logs(actor_user_id,action,resource_type,resource_id) VALUES(who,'password_changed','app_users',who::text);
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.simpul_change_my_password(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.simpul_change_my_password(text,text) TO anon,authenticated;
COMMIT;
