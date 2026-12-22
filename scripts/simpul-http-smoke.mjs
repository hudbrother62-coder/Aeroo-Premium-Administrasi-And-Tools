import assert from 'node:assert/strict';import test from 'node:test';
const base=process.env.SIMPUL_QA_BASE??'http://127.0.0.1:55443';
const ask=(p,token,opts={})=>fetch(base+p,{redirect:'manual',...opts,headers:{...(token?{Cookie:'aeroo_session='+token}:{}),...opts.headers}});
test('anon and Viewer are denied all sensitive API and export URLs; /laporan redirects',async()=>{
 for(const [actor,expected] of [[null,401],['viewer',403]]){
  for(const p of ['/api/members','/api/members/spreadsheet','/api/attendance/export','/api/reports/summary','/api/report-templates','/api/journals','/api/agenda'])assert.equal((await ask(p,actor)).status,expected,p);
  assert.equal((await ask('/api/attendance',actor,{method:'POST'})).status,expected);
  assert.equal((await ask('/api/public/visit',actor,{method:'POST'})).status,expected);
  const r=await ask('/laporan',actor);assert.equal(r.status,307);assert.equal(new URL(r.headers.get('location')).pathname,actor?'/':'/login');
 }
});
test('anon aggregate strips all other fields',async()=>{const r=await ask('/api/public/recap');assert.equal(r.status,200);assert.deepEqual(await r.json(),{hadir:1,izin:0,alpa:0,belum:1,pertemuan:1});});
test('officers reach report page, but admin alone can create a level',async()=>{
 for(const r of ['owner','teacher','operator'])assert.equal((await ask('/laporan',r)).status,200);
 for(const [r,code] of [['owner',201],['teacher',403],['operator',403]])assert.equal((await ask('/api/levels',r,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'QA Fiktif'})})).status,code);
});
test('admin session survives navigation; logout invalidates prior cookie',async()=>{
 const login=await ask('/api/auth/login',null,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'qa-fiktif',password:'qa-fixture-only'})});assert.equal(login.status,200);
 assert.match(login.headers.get('set-cookie'),/aeroo_session=owner.*HttpOnly/);
 for(let i=0;i<2;i++)assert.equal((await (await ask('/api/auth/me','owner')).json()).role,'ADMIN');
 assert.equal((await ask('/laporan','owner')).status,200);
 const logout=await ask('/api/auth/logout','owner',{method:'POST'});assert.equal(logout.status,200);assert.match(logout.headers.get('set-cookie'),/aeroo_session=/);
 assert.equal((await (await ask('/api/auth/me','owner')).json()).public,true);
 assert.equal((await ask('/laporan','owner')).status,307);
});
