const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('finalization requires role and in-scope write; exception is explicit and admin-only',()=>{
 const route=fs.readFileSync('app/api/attendance/[id]/route.ts','utf8');
 const ui=fs.readFileSync('components/AttendanceCreate.tsx','utf8');
 assert.match(route,/has_app_permission/);assert.match(route,/can_write_event/);
 assert.match(route,/if\(role!=='ADMIN'\)/);assert.match(route,/simpul_finalize_with_exception/);
 assert.match(route,/23514/);assert.match(ui,/onClick=\{\(\)=>void finalize\(true\)/);
 assert.match(ui,/Status kosong tidak diubah/);assert.doesNotMatch(ui,/Tandai yang tampil Hadir/);
});
