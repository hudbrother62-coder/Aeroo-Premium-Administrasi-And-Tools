const test=require('node:test'),assert=require('node:assert/strict');
test('names are standardized without changing case',async()=>{const {normalizeNewName:f}=await import('../lib/member-input.mjs');assert.equal(f('  QA   Fiktif  '),'QA Fiktif');assert.equal(f(' '),null);});
test('phones normalize Indonesian mobile and reject invalid new inputs',async()=>{const {normalizeChangedPhone:f}=await import('../lib/member-input.mjs');assert.equal(f('0812-3456 7890'),'+6281234567890');assert.equal(f('+6281234567890'),'+6281234567890');assert.equal(f('0812abc'),null);assert.equal(f(''), '');});
