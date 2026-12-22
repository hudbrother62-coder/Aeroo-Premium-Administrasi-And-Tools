const assert=require('node:assert/strict'),test=require('node:test');
test('strict origin check supports same-host local Next proxy and declines cross-site, HTTP on Vercel, malformed origins',async()=>{
 const {isSameRequestOrigin:f}=await import('../lib/request-origin.mjs');
 assert.equal(f('http://127.0.0.1:55511','http://localhost:55511','127.0.0.1:55511'),true);
 assert.equal(f('https://preview.example.com','http://internal:3000','preview.example.com',true),true);
 assert.equal(f('http://preview.example.com','http://internal:3000','preview.example.com',true),false);
 assert.equal(f('https://attacker.example.org','http://internal:3000','preview.example.com',true),false);
 assert.equal(f('https://preview.example.com/else','https://preview.example.com','preview.example.com',true),false);
});
