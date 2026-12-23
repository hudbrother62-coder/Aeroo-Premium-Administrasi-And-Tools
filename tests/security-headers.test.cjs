const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('CSP production uses a per-request nonce, prohibits framing and inline/eval scripts',async()=>{
 const {contentSecurityPolicy,responseSecurityHeaders}=await import('../lib/security-headers.mjs');
 const policy=contentSecurityPolicy('test-nonce'),script=policy.split('; ').find(s=>s.startsWith('script-src '));
 assert.match(script,/'nonce-test-nonce'/);assert.match(script,/'strict-dynamic'/);assert.doesNotMatch(script,/unsafe-inline|unsafe-eval/);
 assert.match(policy,/frame-ancestors 'none'/);assert.match(policy,/object-src 'none'/);
 assert.match(policy,/style-src 'self' 'unsafe-inline'/);
 for(const key of ['X-Frame-Options','X-Content-Type-Options','Referrer-Policy','Permissions-Policy','X-Robots-Tag'])assert.ok(responseSecurityHeaders.some(h=>h.key===key));
});
test('manifest and robots are public read only, never an exception for detail or writes',async()=>{
 const {isPublic}=await import('../lib/privacy-policy.mjs');
 for(const p of ['/manifest.webmanifest','/robots.txt','/simpul-logo.webp']){
  assert.equal(isPublic('GET',p),true);assert.equal(isPublic('HEAD',p),true);assert.equal(isPublic('POST',p),false);
 }
 assert.equal(isPublic('GET','/api/public/overview'),false);
 assert.match(fs.readFileSync('app/layout.tsx','utf8'),/robots:\{index:false,follow:false/);
 assert.match(fs.readFileSync('app/robots.ts','utf8'),/allow:'\/'/);
});
