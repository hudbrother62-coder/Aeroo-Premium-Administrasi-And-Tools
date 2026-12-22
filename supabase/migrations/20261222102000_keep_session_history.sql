BEGIN;
ALTER TABLE public.app_sessions ADD COLUMN IF NOT EXISTS revoked_at timestamptz;
CREATE OR REPLACE FUNCTION public.current_app_user_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET row_security TO 'off'
AS $function$
  select s.user_id
  from public.app_sessions s
  join public.app_users u on u.id = s.user_id
  where u.active
    and s.expires_at > now()
    and s.revoked_at is null
    and s.token_hash = encode(
      extensions.digest(coalesce(public.request_aeroo_session_token(), ''), 'sha256'),
      'hex'
    )
  limit 1
$function$;
CREATE OR REPLACE FUNCTION public.login_app_audited(p_username text, p_password text, p_ip_hash text DEFAULT NULL::text, p_user_agent text DEFAULT NULL::text)
 RETURNS TABLE(token text, user_id uuid, username text, display_name text, role app_role, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
declare u public.app_users%rowtype;v_token text;v_expires timestamptz:=now()+interval '7 days';v_fail integer;v_success boolean:=false;begin
 if p_username is null or length(trim(p_username))=0 or length(p_username)>100 or p_password is null or length(p_password)=0 or length(p_password)>512 then return;end if;
 select * into u from public.app_users a where lower(a.username)=lower(trim(p_username)) limit 1 for update;
 if u.id is not null and u.active and (u.locked_until is null or u.locked_until<=now()) then
 if extensions.crypt(p_password,u.password_hash)=u.password_hash then v_success:=true;
 update public.app_users set failed_attempts=0,locked_until=null,updated_at=now() where id=u.id;
 -- Expired sessions remain recorded; lookup excludes them.
 v_token:=encode(extensions.gen_random_bytes(32),'hex');insert into public.app_sessions(user_id,token_hash,expires_at) values(u.id,encode(extensions.digest(v_token,'sha256'),'hex'),v_expires);
 else v_fail:=case when u.locked_until is not null and u.locked_until<=now() then 1 else coalesce(u.failed_attempts,0)+1 end;
 update public.app_users set failed_attempts=v_fail,locked_until=case when v_fail>=5 then now()+interval '10 minutes' end,updated_at=now() where id=u.id;
 end if;end if;
 insert into public.login_history(user_id,username,success,ip_hash,user_agent) values(u.id,left(trim(p_username),100),v_success,left(p_ip_hash,64),left(p_user_agent,500));
 if v_success then return query select v_token,u.id,u.username,u.display_name,u.role,v_expires;end if;
end $function$;
CREATE OR REPLACE FUNCTION public.logout_app()
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET row_security TO 'off'
AS $function$
declare
  v_token text := public.request_aeroo_session_token();
begin
  if v_token is null then return true; end if;
  update public.app_sessions set revoked_at=clock_timestamp()
  where revoked_at is null and token_hash = encode(extensions.digest(v_token, 'sha256'), 'hex');
  return true;
end
$function$;
COMMIT;
