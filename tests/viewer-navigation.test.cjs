const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const shell=fs.readFileSync('components/AppShell.tsx','utf8');
test('anonymous and Viewer both get aggregate-only sidebar',()=>{
  assert.match(shell,/const viewerRoutes=new Set\(\['\/'\]\)/);
  assert.match(shell,/viewerRoutes\.has/);
});
test('direct viewer URLs deny details, exports, forms, and write entry points',async()=>{
  const {isPublic,isStaff}=await import('../lib/privacy-policy.mjs');
  for(const p of ['/laporan','/agenda','/database','/jurnal','/presensi/riwayat','/presensi/rekap','/api/attendance/export','/api/members/spreadsheet','/api/reports/summary','/api/report-templates'])assert.equal(isPublic('GET',p),false,p);
  for(const p of ['/api/public/visit','/api/attendance','/api/report-templates'])assert.equal(isPublic('POST',p),false,p);
  assert.equal(isPublic('GET','/api/public/recap'),true);
  assert.equal(isStaff('VIEWER'),false);
});
test('middleware actually checks backend role and fails closed',()=>{
  const middleware=fs.readFileSync('middleware.ts','utf8');
  assert.match(middleware,/rpc\/current_app_role/);
  assert.match(middleware,/!isStaff\(role\)/);
  assert.match(middleware,/role\?403:401/);
});
