-- Additive, no recorded row changed by the migration.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE OR REPLACE FUNCTION public.has_app_permission(p_permission text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
  select case
    when public.current_app_role()='ADMIN'::public.app_role then true
    when public.current_app_role()='VIEWER'::public.app_role then false
    when p_permission='archive.manage' then false
    when public.current_app_user_id() is null then false
    when exists (
      select 1 from public.user_permissions up
      where up.user_id=public.current_app_user_id() and up.permission=p_permission
    ) then coalesce((
      select up.allowed from public.user_permissions up
      where up.user_id=public.current_app_user_id() and up.permission=p_permission
      limit 1
    ),false)
    else case p_permission
      when 'person.read' then public.current_app_role() in ('DEWAN_GURU','KELOMPOK','VIEWER')
      when 'person.write' then public.current_app_role() in ('DEWAN_GURU','KELOMPOK')
      when 'agenda.read' then public.current_app_role() in ('DEWAN_GURU','KELOMPOK','VIEWER')
      when 'agenda.write' then public.current_app_role() in ('DEWAN_GURU','KELOMPOK')
      when 'attendance.read' then public.current_app_role() in ('DEWAN_GURU','KELOMPOK','VIEWER')
      when 'attendance.write' then public.current_app_role() in ('DEWAN_GURU','KELOMPOK')
      when 'journal.read' then public.current_app_role() in ('DEWAN_GURU','KELOMPOK','VIEWER')
      when 'journal.write' then public.current_app_role() in ('DEWAN_GURU','KELOMPOK')
      when 'target.read' then public.current_app_role() in ('DEWAN_GURU','VIEWER')
      when 'target.write' then public.current_app_role()='DEWAN_GURU'
      when 'position.read' then public.current_app_role()='KELOMPOK'
      when 'position.write' then public.current_app_role()='KELOMPOK'
      when 'decision.write' then public.current_app_role()='KELOMPOK'
      when 'report.read' then public.current_app_role() in ('DEWAN_GURU','KELOMPOK','VIEWER')
      when 'report.publish' then public.current_app_role() in ('DEWAN_GURU','KELOMPOK')
      when 'import.manage' then public.current_app_role() in ('DEWAN_GURU','KELOMPOK')
      when 'archive.manage' then public.current_app_role() in ('DEWAN_GURU','KELOMPOK')
      when 'note.read' then public.current_app_role() in ('DEWAN_GURU','KELOMPOK','VIEWER')
      when 'note.write' then public.current_app_role() in ('DEWAN_GURU','KELOMPOK')
      else false
    end
  end
$function$;
CREATE OR REPLACE FUNCTION public.can_read_audience_global(p_audience audience_type)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
  select case
    when public.current_app_role()='ADMIN'::public.app_role then true
    when public.current_app_role()='VIEWER'::public.app_role then false
    when public.current_app_user_id() is null then false
    when exists(
      select 1 from public.user_audience_scopes s
      where s.user_id=public.current_app_user_id()
        and s.audience=p_audience
    ) then coalesce((
      select s.can_read from public.user_audience_scopes s
      where s.user_id=public.current_app_user_id()
        and s.audience=p_audience
      limit 1
    ),false)
    when exists(
      select 1 from public.user_audience_scopes s
      where s.user_id=public.current_app_user_id()
    ) then false
    else case public.current_app_role()
      when 'DEWAN_GURU'::public.app_role then false
      when 'KELOMPOK'::public.app_role then p_audience in ('KELOMPOK','MUDA_MUDI','IBU_IBU','PENGURUS')
      when 'VIEWER'::public.app_role then p_audience in ('KELOMPOK','MUDA_MUDI','CABERAWIT','IBU_IBU')
      else false
    end
  end
$function$;
CREATE OR REPLACE FUNCTION public.can_read_caberawit_class(p_class_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
  select case
    when public.current_app_role()='ADMIN'::public.app_role then true
    when public.current_app_role()='VIEWER'::public.app_role then false
    when public.current_app_user_id() is null then false
    when public.can_read_audience_global('CABERAWIT'::public.audience_type) then true
    when public.current_app_role()='DEWAN_GURU'::public.app_role
      and p_class_id is not null
      then exists(
        select 1
        from public.user_class_scopes s
        join public.classes c on c.id=s.class_id
        where s.user_id=public.current_app_user_id()
          and s.class_id=p_class_id
          and s.can_read
          and c.audience='CABERAWIT'::public.audience_type
          and c.active
      )
    else false
  end
$function$;

CREATE OR REPLACE FUNCTION public.list_context_notes(p_status text DEFAULT 'ACTIVE'::text)
 RETURNS SETOF personal_notes
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
  select n.*
  from public.personal_notes n
  where public.current_app_role()::text IN ('ADMIN','DEWAN_GURU','KELOMPOK')
    and n.status=p_status
    and public.can_access_context_note(n.id,false)
  order by n.is_pinned desc,n.updated_at desc
$function$;
CREATE OR REPLACE FUNCTION public.list_scope_notes(p_scope text, p_status text DEFAULT 'ACTIVE'::text)
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
declare v_user uuid:=public.current_app_user_id(); v_role public.app_role:=public.current_app_role();
begin
 if v_user is null then raise exception 'Login diperlukan'; end if;
 if v_role IS NULL OR v_role::text NOT IN ('ADMIN','DEWAN_GURU','KELOMPOK') THEN RAISE EXCEPTION 'Akses catatan dibatasi untuk petugas.' USING ERRCODE='42501'; END IF;
 if p_scope not in ('PERSONAL','ROLE','MAIN') then raise exception 'Jenis catatan tidak valid'; end if;
 if p_status not in ('ACTIVE','ARCHIVED','DELETED') then raise exception 'Status catatan tidak valid'; end if;
 if p_scope='PERSONAL' then
  return query select to_jsonb(n)||jsonb_build_object('scope','PERSONAL') from public.personal_notes n
   where n.owner_user_id=v_user and n.visibility='PRIVATE' and n.status=p_status
   order by n.is_pinned desc,n.updated_at desc;
 elsif p_scope='ROLE' then
  return query select to_jsonb(n)||jsonb_build_object('scope','ROLE') from public.role_notes n
   where n.role_scope=v_role and n.status=p_status
   order by n.is_pinned desc,n.updated_at desc;
 else
  return query select to_jsonb(n)||jsonb_build_object('scope','MAIN') from public.main_notes n
   where n.status=p_status
   order by n.is_pinned desc,n.updated_at desc;
 end if;
end
$function$;

CREATE OR REPLACE FUNCTION public.can_write_audience_global(p_audience audience_type)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
  select case
    when public.current_app_role()='ADMIN'::public.app_role then true
    when public.current_app_role()='VIEWER'::public.app_role then false
    when public.current_app_user_id() is null then false
    when exists(
      select 1 from public.user_audience_scopes s
      where s.user_id=public.current_app_user_id()
        and s.audience=p_audience
    ) then coalesce((
      select s.can_write from public.user_audience_scopes s
      where s.user_id=public.current_app_user_id()
        and s.audience=p_audience
      limit 1
    ),false)
    when exists(
      select 1 from public.user_audience_scopes s
      where s.user_id=public.current_app_user_id()
    ) then false
    else case public.current_app_role()
      when 'DEWAN_GURU'::public.app_role then false
      when 'KELOMPOK'::public.app_role then p_audience in ('KELOMPOK','IBU_IBU','PENGURUS')
      else false
    end
  end
$function$;
CREATE OR REPLACE FUNCTION public.can_write_caberawit_class(p_class_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
  select case
    when public.current_app_role()='ADMIN'::public.app_role then true
    when public.current_app_role()='VIEWER'::public.app_role then false
    when public.current_app_user_id() is null then false
    when public.can_write_audience_global('CABERAWIT'::public.audience_type) then true
    when public.current_app_role()='DEWAN_GURU'::public.app_role
      and p_class_id is not null
      then exists(
        select 1
        from public.user_class_scopes s
        join public.classes c on c.id=s.class_id
        where s.user_id=public.current_app_user_id()
          and s.class_id=p_class_id
          and s.can_write
          and c.audience='CABERAWIT'::public.audience_type
          and c.active
      )
    else false
  end
$function$;
CREATE OR REPLACE FUNCTION public.save_context_note(p_id uuid, p_revision integer, p_body jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
declare
  n public.personal_notes%rowtype;
  uid uuid:=public.current_app_user_id();
  s text; ct text; vis text;
  target_member uuid; target_class uuid; target_event uuid; target_agenda uuid; target_journal uuid;
  target_audience public.audience_type; scope_role public.app_role; allowed boolean:=false;
begin
  if uid is null then raise exception 'Login diperlukan'; end if;
  IF public.current_app_role()::text NOT IN ('ADMIN','DEWAN_GURU','KELOMPOK') THEN RAISE EXCEPTION 'Akses catatan dibatasi untuk petugas.' USING ERRCODE='42501'; END IF;
  if p_revision is null or p_revision<0 then raise exception 'Revisi tidak valid'; end if;
  s:=coalesce(p_body->>'status','ACTIVE'); ct:=coalesce(p_body->>'context_type','PERSONAL'); vis:=coalesce(p_body->>'visibility','PRIVATE');
  if s not in ('ACTIVE','ARCHIVED','DELETED') then raise exception 'Status catatan tidak valid'; end if;
  if ct not in ('PERSONAL','MEMBER','MEETING','CLASS','PROGRAM','GENERAL') then raise exception 'Jenis catatan tidak valid'; end if;
  if vis not in ('PRIVATE','ROLE','ACCESS') then raise exception 'Visibilitas catatan tidak valid'; end if;
  if length(coalesce(p_body->>'title',''))>200 or length(coalesce(p_body->>'content',''))>100000 then raise exception 'Catatan terlalu panjang'; end if;
  if ct<>'PERSONAL' and not public.has_app_permission('note.write') then raise exception 'Akses menulis catatan ditolak'; end if;

  target_member:=nullif(p_body->>'member_id','')::uuid;
  target_class:=nullif(p_body->>'class_id','')::uuid;
  target_event:=nullif(p_body->>'attendance_event_id','')::uuid;
  target_agenda:=nullif(p_body->>'agenda_id','')::uuid;
  target_journal:=nullif(p_body->>'journal_id','')::uuid;
  if nullif(p_body->>'audience','') is not null then target_audience:=(p_body->>'audience')::public.audience_type; end if;
  if vis='ROLE' then scope_role:=public.current_app_role(); end if;

  if ct='PERSONAL' then
    target_member:=null;target_class:=null;target_event:=null;target_agenda:=null;target_journal:=null;target_audience:=null;vis:='PRIVATE';scope_role:=null;
  elsif ct='MEMBER' and target_member is null then raise exception 'Pilih individu untuk catatan';
  elsif ct='CLASS' and target_class is null then raise exception 'Pilih kelas untuk catatan';
  elsif ct='PROGRAM' and target_audience is null then raise exception 'Pilih lingkup untuk catatan';
  elsif ct='MEETING' and target_event is null and target_agenda is null and target_journal is null then raise exception 'Pilih kegiatan atau pertemuan untuk catatan';
  end if;

  if ct='PERSONAL' then allowed:=true;
  elsif target_member is not null then allowed:=public.can_write_member(target_member);
  elsif target_event is not null then allowed:=public.can_write_event(target_event);
  elsif target_journal is not null then allowed:=public.can_write_journal_id(target_journal);
  elsif target_agenda is not null then select public.can_write_scoped_audience(a.audience,a.class_id) into allowed from public.agenda a where a.id=target_agenda;
  elsif target_class is not null then select public.can_write_scoped_audience(c.audience,c.id) into allowed from public.classes c where c.id=target_class;
  elsif target_audience is not null then allowed:=public.can_write_audience(target_audience);
  else allowed:=public.current_app_role()='ADMIN'::public.app_role;
  end if;
  if not coalesce(allowed,false) then raise exception 'Konteks catatan di luar akses tulis'; end if;

  if p_id is null then
    insert into public.personal_notes(owner_user_id,title,content,is_pinned,status,archived_at,deleted_at,context_type,visibility,audience,class_id,member_id,attendance_event_id,agenda_id,journal_id,role_scope)
    values(uid,coalesce(nullif(trim(p_body->>'title'),''),'Tanpa judul'),coalesce(p_body->>'content',''),coalesce((p_body->>'is_pinned')::boolean,false),s,
      case when s='ARCHIVED' then now() end,case when s='DELETED' then now() end,ct,vis,target_audience,target_class,target_member,target_event,target_agenda,target_journal,scope_role)
    returning * into n;
  else
    select * into n from public.personal_notes where id=p_id for update;
    if not found or not public.can_access_context_note(p_id,true) then raise exception 'Catatan tidak ditemukan atau akses ditolak'; end if;
    if n.revision<>p_revision then raise exception 'CONFLICT: Catatan sudah diubah'; end if;
    update public.personal_notes set
      title=coalesce(nullif(trim(p_body->>'title'),''),'Tanpa judul'),content=coalesce(p_body->>'content',''),
      is_pinned=coalesce((p_body->>'is_pinned')::boolean,false),status=s,revision=revision+1,updated_at=now(),
      archived_at=case when s='ARCHIVED' then coalesce(archived_at,now()) else archived_at end,
      deleted_at=case when s='DELETED' then coalesce(deleted_at,now()) else deleted_at end,
      context_type=ct,visibility=vis,audience=target_audience,class_id=target_class,member_id=target_member,
      attendance_event_id=target_event,agenda_id=target_agenda,journal_id=target_journal,role_scope=scope_role
    where id=p_id returning * into n;
  end if;
  return to_jsonb(n);
end
$function$;
CREATE OR REPLACE FUNCTION public.save_scope_note(p_scope text, p_id uuid, p_revision integer, p_body jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
declare
 v_user uuid:=public.current_app_user_id();
 v_role public.app_role:=public.current_app_role();
 v_status text:=coalesce(p_body->>'status','ACTIVE');
 v_title text:=coalesce(nullif(trim(p_body->>'title'),''),'Tanpa judul');
 v_content text:=coalesce(p_body->>'content','');
 v_pin boolean:=coalesce((p_body->>'is_pinned')::boolean,false);
 v_note jsonb; v_old integer; v_owner uuid;
begin
 if v_user is null then raise exception 'Login diperlukan'; end if;
  IF public.current_app_role()::text NOT IN ('ADMIN','DEWAN_GURU','KELOMPOK') THEN RAISE EXCEPTION 'Akses catatan dibatasi untuk petugas.' USING ERRCODE='42501'; END IF;
 if p_scope not in ('PERSONAL','ROLE','MAIN') then raise exception 'Jenis catatan tidak valid'; end if;
 if p_revision is null or p_revision<0 then raise exception 'Revisi tidak valid'; end if;
 if v_status not in ('ACTIVE','ARCHIVED','DELETED') then raise exception 'Status catatan tidak valid'; end if;
 if length(v_title)>200 or length(v_content)>100000 then raise exception 'Catatan terlalu panjang'; end if;
 if p_scope='MAIN' and v_role<>'ADMIN'::public.app_role then
  raise exception 'Hanya Admin Utama yang dapat mengubah catatan utama';
 end if;
 if p_scope='ROLE' and (v_role='VIEWER'::public.app_role or not public.has_app_permission('note.write')) then
  raise exception 'Akses menulis catatan role ditolak';
 end if;
 if p_scope='PERSONAL' then
  if p_id is null then
   insert into public.personal_notes(owner_user_id,title,content,is_pinned,status,context_type,visibility,
     archived_at,deleted_at)
    values(v_user,v_title,v_content,v_pin,v_status,'PERSONAL','PRIVATE',
     case when v_status='ARCHIVED' then now() end,case when v_status='DELETED' then now() end)
    returning to_jsonb(personal_notes)||jsonb_build_object('scope','PERSONAL') into v_note;
  else
   select revision,owner_user_id into v_old,v_owner from public.personal_notes
    where id=p_id and visibility='PRIVATE' for update;
   if not found or v_owner<>v_user then raise exception 'Catatan pribadi tidak ditemukan'; end if;
   if v_old<>p_revision then raise exception 'CONFLICT: Catatan sudah diubah di perangkat lain'; end if;
   update public.personal_notes set title=v_title,content=v_content,is_pinned=v_pin,status=v_status,
    context_type='PERSONAL',visibility='PRIVATE',revision=revision+1,updated_at=now(),
    archived_at=case when v_status='ARCHIVED' then coalesce(archived_at,now()) else archived_at end,
    deleted_at=case when v_status='DELETED' then coalesce(deleted_at,now()) else deleted_at end
    where id=p_id returning to_jsonb(personal_notes)||jsonb_build_object('scope','PERSONAL') into v_note;
  end if;
 elsif p_scope='ROLE' then
  if p_id is null then
   insert into public.role_notes(owner_user_id,role_scope,title,content,is_pinned,status,archived_at,deleted_at)
    values(v_user,v_role,v_title,v_content,v_pin,v_status,
      case when v_status='ARCHIVED' then now() end,case when v_status='DELETED' then now() end)
    returning to_jsonb(role_notes)||jsonb_build_object('scope','ROLE') into v_note;
  else
   select revision,owner_user_id into v_old,v_owner from public.role_notes
    where id=p_id and role_scope=v_role for update;
   if not found then raise exception 'Catatan role tidak ditemukan'; end if;
   if v_owner<>v_user then raise exception 'Hanya pembuat yang dapat mengedit catatan role'; end if;
   if v_old<>p_revision then raise exception 'CONFLICT: Catatan sudah diubah di perangkat lain'; end if;
   update public.role_notes set title=v_title,content=v_content,is_pinned=v_pin,status=v_status,
    revision=revision+1,updated_at=now(),
    archived_at=case when v_status='ARCHIVED' then coalesce(archived_at,now()) else archived_at end,
    deleted_at=case when v_status='DELETED' then coalesce(deleted_at,now()) else deleted_at end
    where id=p_id returning to_jsonb(role_notes)||jsonb_build_object('scope','ROLE') into v_note;
  end if;
 else
  if p_id is null then
   insert into public.main_notes(owner_user_id,title,content,is_pinned,status,archived_at,deleted_at)
   values(v_user,v_title,v_content,v_pin,v_status,
      case when v_status='ARCHIVED' then now() end,case when v_status='DELETED' then now() end)
   returning to_jsonb(main_notes)||jsonb_build_object('scope','MAIN') into v_note;
  else
   select revision into v_old from public.main_notes where id=p_id for update;
   if not found then raise exception 'Catatan utama tidak ditemukan'; end if;
   if v_old<>p_revision then raise exception 'CONFLICT: Catatan sudah diubah di perangkat lain'; end if;
   update public.main_notes set title=v_title,content=v_content,is_pinned=v_pin,status=v_status,
    revision=revision+1,updated_at=now(),
    archived_at=case when v_status='ARCHIVED' then coalesce(archived_at,now()) else archived_at end,
    deleted_at=case when v_status='DELETED' then coalesce(deleted_at,now()) else deleted_at end
    where id=p_id returning to_jsonb(main_notes)||jsonb_build_object('scope','MAIN') into v_note;
  end if;
 end if;
 return v_note;
end
$function$;

-- Public browser access is through explicitly bounded scalar RPCs, never a raw Viewer session.
-- The existing permissive RLS policies still apply in addition to this gate for staff.
DO $policies$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'agenda','members','member_categories','member_memberships','caberawit','caberawit_progress',
    'attendance_events','attendance_records','attendance_changes','attendance_legacy_gender',
    'journals','journal_attachments','journal_progress','journal_revisions','meeting_decisions','meeting_minutes_archives',
    'learning_targets','target_versions','report_snapshots','report_templates','class_teachers',
    'organizational_positions','position_revisions','resource_attachments','simpul_inventory','simpul_org_units','simpul_schedule_reference',
    'context_notes','personal_notes','import_jobs','login_history','audit_logs',
    'activity_types','app_sessions','app_settings','app_users','categories','classes','levels','main_notes','notification_reads','role_notes','simpul_agenda_routines','user_audience_scopes','user_class_scopes','user_permissions','viewer_visits'
  ] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=t AND c.relrowsecurity) THEN
      RAISE EXCEPTION 'Missing RLS for restricted Simpul table: %', t;
    END IF;
    EXECUTE format('CREATE POLICY simpul_staff_detail_read ON public.%I AS RESTRICTIVE FOR SELECT TO anon, authenticated USING (public.current_app_role()::text IN (''ADMIN'',''DEWAN_GURU'',''KELOMPOK''))',t);
  END LOOP;
END $policies$;

CREATE FUNCTION public.simpul_finalize_attendance(p_event_id uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security='off' AS $rpc$
DECLARE result uuid;
BEGIN
  IF public.current_app_role()::text IS NULL OR public.current_app_role()::text NOT IN ('ADMIN','DEWAN_GURU','KELOMPOK')
    OR NOT COALESCE(public.has_app_permission('attendance.write'),false)
    OR NOT COALESCE(public.can_write_event(p_event_id),false) THEN
    RAISE EXCEPTION 'Tidak memiliki izin menyelesaikan presensi.' USING ERRCODE='42501';
  END IF;
  UPDATE public.attendance_events SET state='COMPLETED'
    WHERE id=p_event_id AND state='ONGOING' RETURNING id INTO result;
  IF result IS NULL THEN
    RAISE EXCEPTION 'Kegiatan tidak sedang berjalan atau sudah selesai.' USING ERRCODE='23514';
  END IF;
  RETURN result;
END
$rpc$;
REVOKE ALL ON FUNCTION public.simpul_finalize_attendance(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.simpul_finalize_attendance(uuid) TO anon,authenticated;
COMMIT;

