const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const sql=fs.readFileSync('supabase/migrations/20261223210000_simpul_fast_attendance_detail.sql','utf8');
const route=fs.readFileSync('app/api/attendance/[id]/route.ts','utf8');
test('detail uses indexed single-event roster RPC and no nested PostgREST correction scan',()=>{
 assert.match(route,/rpc\('simpul_attendance_detail_v2',\{p_event_id:id\}\)/);
 assert.doesNotMatch(route,/attendance_records\(\*,attendance_changes\(\*\)\)/);
 assert.match(sql,/ON public.attendance_changes\(record_id, id\)/);
 assert.match(sql,/WHERE r.event_id=e.id/);
 assert.match(sql,/WHERE c.record_id=r.id/);
 assert.match(sql,/STABLE SECURITY DEFINER SET search_path='' SET row_security='off'/);
 assert.doesNotMatch(sql,/\b(?:DELETE FROM|UPDATE public\.|INSERT INTO|TRUNCATE|DROP TABLE)\b/i);
});
test('RPC guards all data projections like original read policies and preserves the correction history',()=>{
 assert.match(sql,/staff_role IS NULL OR staff_role::text NOT IN \('ADMIN','DEWAN_GURU','KELOMPOK'\)/);
 assert.match(sql,/has_app_permission\('attendance.read'\)/);
 assert.match(sql,/can_read_scoped_audience\(e.audience,e.class_id\)/);
 assert.match(sql,/show_changes:=coalesce\(public.can_write_event\(e.id\),false\)/);
 assert.match(sql,/can_read_member\(m.id\)/);
 assert.match(sql,/REVOKE ALL ON FUNCTION public.simpul_attendance_detail_v2\(uuid\) FROM PUBLIC/);
 assert.match(route,/Cache-Control':'private, no-store/);
});
