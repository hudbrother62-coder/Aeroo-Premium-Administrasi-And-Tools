const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=p=>fs.readFileSync(p,'utf8');
test('public home has one session request and does not gate safe aggregate on it',()=>{
 const p=src('app/page.tsx'),shell=src('components/AppShell.tsx'),me=src('app/api/auth/me/route.ts');
 assert.match(p,/useSimpulSession\(\)/);assert.doesNotMatch(p,/fetch\('\/api\/auth\/me'/);
 assert.match(shell,/checking&&path!=='\/'/);assert.match(shell,/SessionContext.Provider/);
 assert.match(me,/if\(!\(await cookies\(\)\).get\(AEROO_SESSION_COOKIE\)\?\.value\)return publicViewer\(\)/);
 assert.match(me,/get_current_app_user/);
});
test('report and class counts use narrow authenticated member projections, not duplicate full lists',()=>{
 const report=src('app/laporan/page.tsx'),db=src('app/database/page.tsx'),api=src('app/api/members/route.ts');
 assert.match(report,/status=ALL&mode=report/);assert.doesNotMatch(report,/members\?archived=1/);
 assert.match(db,/mode:'counts'/);assert.match(api,/effectiveMembership\(m\)&&m.class_id/);assert.match(api,/private, no-store/);
});
test('optimized private RLS checks keep role and attendance scope, no persisted data operations',()=>{
 const sql=src('supabase/migrations/20261222132000_simpul_read_performance.sql');
 assert.match(sql,/simpul_staff_detail_read/);assert.match(sql,/RESTRICTIVE/);
 assert.match(sql,/ELSE public.can_read_member\(id\)/);
 assert.match(sql,/event_id IN \(SELECT e.id FROM public.attendance_events e\)/);
 assert.doesNotMatch(sql,/\b(?:DELETE FROM|UPDATE public\.|INSERT INTO|TRUNCATE|DROP TABLE)\b/i);
});
test('fast journal dashboard projection stays separate from detail and printable data',()=>{
 const api=src('app/api/journals/route.ts'),page=src('app/jurnal/page.tsx');
 assert.match(page,/mode=summary&month=/);assert.match(api,/journal_progress\(member_id,participant_key,target_id,progress_value\)/);
 assert.match(api,/journal_progress\(id,member_id,target_id,progress_value,progress_note,assessment,follow_up,learning_targets\(title\)\)/);
});
test('member directory is paginated for rendering without truncating selection or class totals',()=>{
 const p=src('app/database/page.tsx');
 assert.match(p,/pageSize=30/);assert.match(p,/visibleData=data.slice\(offset,offset\+pageSize\)/);
 assert.equal((p.match(/visibleData\.map/g)||[]).length,2);
 assert.match(p,/data.map\(x=>x.id\)/);assert.match(p,/useSimpulSession\(\)/);
 assert.doesNotMatch(p,/fetch\('\/api\/auth\/me'/);
});
