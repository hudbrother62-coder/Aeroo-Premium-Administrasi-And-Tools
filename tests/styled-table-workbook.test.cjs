const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),ExcelJS=require('exceljs'),XLSX=require('xlsx');
const filename=path.resolve('lib/styled-table-workbook.ts');
const compiled=ts.transpileModule(fs.readFileSync(filename,'utf8'),{fileName:filename,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}});
const mod=new Module(filename,module);mod.filename=filename;mod.paths=Module._nodeModulePaths(path.dirname(filename));mod._compile(compiled.outputText,filename);
test('common export preserves header positions, values, borders and numeric percentages',async()=>{
 const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([['Nama','Kehadiran (%)','Alfa'],['Nama panjang agar kolom menyesuaikan',75,2],['TOTAL',75,2]]),'Anggota');
 const wb=new ExcelJS.Workbook();await wb.xlsx.load(Buffer.from(await mod.exports.styledTableWorkbook(book)));
 const ws=wb.getWorksheet('Anggota');
 assert.equal(ws.getCell('A1').value,'Nama');assert.equal(ws.getCell('B2').value,75);assert.equal(ws.getCell('B2').numFmt,'0.00"%"');
 assert.equal(ws.getCell('A2').border.left.style,'thin');assert.ok(ws.getColumn(1).width>=35);assert.equal(ws.getCell('A3').font.bold,true);
});
