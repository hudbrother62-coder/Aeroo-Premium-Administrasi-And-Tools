const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),ExcelJS=require('exceljs');
const filename=path.resolve('lib/individual-recap-xlsx.ts');
const compiled=ts.transpileModule(fs.readFileSync(filename,'utf8'),{fileName:filename,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}});
const mod=new Module(filename,module);mod.filename=filename;mod.paths=Module._nodeModulePaths(path.dirname(filename));mod._compile(compiled.outputText,filename);
test('individual recap downloads the styled server workbook',()=>{
 const src=fs.readFileSync('components/AttendanceRecap.tsx','utf8');
 assert.match(src,/\/api\/attendance\/recap\/export\?/);
});
test('gender sheets are separate, styled, and preserve scoped status totals',async()=>{
 const p=(id,name,H,I,A)=>({id,name,class_name:'',H,I,A,pending:0});
 const bytes=await mod.exports.individualRecapXlsx({individuals:[p('m','Ahmad',2,1,1),p('f','Ani',3,0,1),p('u','Legacy',1,0,3)]},new Map([['m','L'],['f','P']]),'2026-09 s.d. 2026-11','Kelompok');
 const wb=new ExcelJS.Workbook();await wb.xlsx.load(Buffer.from(bytes));
 assert.deepEqual(wb.worksheets.map(s=>s.name),['Ringkasan','Laki-laki','Perempuan','Belum tercatat']);
 assert.equal(wb.getWorksheet('Laki-laki').getCell('B5').value,'Ahmad');
 assert.equal(wb.getWorksheet('Perempuan').getCell('B5').value,'Ani');
 assert.equal(wb.getWorksheet('Belum tercatat').getCell('B5').value,'Legacy');
 assert.equal(wb.getWorksheet('Laki-laki').getCell('I5').value,0.5);
 assert.equal(wb.getWorksheet('Laki-laki').getCell('I5').numFmt,'0.00%');
 for(const sheet of wb.worksheets){
  assert.equal(sheet.getCell('A4').border.bottom.style,'thin');
  assert.equal(sheet.getCell('B5').border.left.style,'thin');
 }
 assert.equal(wb.getWorksheet('Ringkasan').getCell('E8').value,5);
});

test('total attendance percentage uses combined attendance counts, not average of percentages',async()=>{
 const people=[{id:'m',name:'A',class_name:'',H:1,I:0,A:0,pending:0},{id:'f',name:'B',class_name:'',H:2,I:0,A:7,pending:0}];
 const wb=new ExcelJS.Workbook();await wb.xlsx.load(Buffer.from(await mod.exports.individualRecapXlsx({individuals:people},new Map([['m','L'],['f','P']]),'2026-11','Kelompok')));
 assert.equal(wb.getWorksheet('Ringkasan').getCell('H8').value,0.3);
 assert.equal(wb.getWorksheet('Laki-laki').getCell('I6').value,1);
});
