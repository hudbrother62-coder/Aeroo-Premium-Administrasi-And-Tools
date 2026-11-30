import ExcelJS from 'exceljs';
import type {CombinedRecap,RecapPerson} from './attendance-trends';

type Gender='L'|'P'|'UNKNOWN';
const groups: Array<{key:Gender;label:string}>=[
 {key:'L',label:'Laki-laki'},{key:'P',label:'Perempuan'},{key:'UNKNOWN',label:'Belum tercatat'}
];
const border:Partial<ExcelJS.Borders>={
 top:{style:'thin',color:{argb:'FFB4C2CF'}},bottom:{style:'thin',color:{argb:'FFB4C2CF'}},
 left:{style:'thin',color:{argb:'FFB4C2CF'}},right:{style:'thin',color:{argb:'FFB4C2CF'}}
};
const fill=(argb:string):ExcelJS.Fill=>({type:'pattern',pattern:'solid',fgColor:{argb}});
const percent=(h:number,i:number,a:number)=>h+i+a?h/(h+i+a):null;
const total=(people:RecapPerson[])=>people.reduce((s,p)=>({H:s.H+p.H,I:s.I+p.I,A:s.A+p.A,pending:s.pending+p.pending}),{H:0,I:0,A:0,pending:0});
const pageSetup:Partial<ExcelJS.PageSetup>={paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:0.25,right:0.25,top:0.5,bottom:0.5,header:0.2,footer:0.2}};
function tableRow(ws:ExcelJS.Worksheet,n:number,values:ExcelJS.CellValue[],kind:'header'|'body'|'total'){
 const row=ws.getRow(n);row.height=kind==='header'?32:24;
 values.forEach((value,i)=>{
  const c=row.getCell(i+1);c.value=value;c.border=border;
  const bg=kind==='header'?'FF243B63':kind==='total'?'FFE1EAF6':n%2===0?'FFF1F5F9':'FFFFFFFF';
  c.fill=fill(bg);c.font={name:'Aptos',size:11,bold:kind!=='body',color:{argb:kind==='header'?'FFFFFFFF':'FF1E293B'}};
  c.alignment={horizontal:i===1||i===2?'left':'center',vertical:'middle',wrapText:true};
 });
}
function heading(ws:ExcelJS.Worksheet,cols:number,title:string,meta:string){
 ws.mergeCells(1,1,1,cols);ws.getCell('A1').value=title;
 ws.getCell('A1').font={name:'Aptos',size:17,bold:true,color:{argb:'FFFFFFFF'}};
 ws.getCell('A1').fill=fill('FF172D50');ws.getCell('A1').alignment={vertical:'middle',horizontal:'left',indent:1};ws.getRow(1).height=34;
 ws.mergeCells(2,1,2,cols);ws.getCell('A2').value=meta;ws.getCell('A2').font={name:'Aptos',size:11,color:{argb:'FF475569'}};
 ws.getCell('A2').alignment={vertical:'middle',wrapText:true};ws.getRow(2).height=28;
 ws.headerFooter.oddFooter='&LSIMPUL &CRekap Individu &RHalaman &P / &N';
}
export async function individualRecapXlsx(recap:CombinedRecap,genderMap:ReadonlyMap<string,Gender>,period:string,category:string):Promise<Uint8Array>{
 const wb=new ExcelJS.Workbook();wb.creator='SIMPUL';wb.title='Rekap Individu SIMPUL';
 const grouped=groups.map(g=>({...g,people:recap.individuals.filter(p=>(genderMap.get(p.id)||'UNKNOWN')===g.key)}));
 const summary=wb.addWorksheet('Ringkasan',{views:[{state:'frozen',xSplit:0,ySplit:4,showGridLines:false}],pageSetup});
 [25,14,12,12,12,16,17,17].forEach((w,i)=>summary.getColumn(i+1).width=w);
 heading(summary,8,'SIMPUL — RINGKASAN PRESENSI',period+' | '+category);
 tableRow(summary,4,['Jenis kelamin','Peserta','Hadir','Izin','Alfa','Belum diisi','Wajib hadir','Kehadiran (%)'],'header');
 grouped.forEach((g,i)=>{
  const t=total(g.people),n=i+5;tableRow(summary,n,[g.label,g.people.length,t.H,t.I,t.A,t.pending,t.H+t.I+t.A,percent(t.H,t.I,t.A)],'body');summary.getCell(n,8).numFmt='0.00%';
 });
 const t=total(recap.individuals);tableRow(summary,8,['TOTAL',recap.individuals.length,t.H,t.I,t.A,t.pending,t.H+t.I+t.A,percent(t.H,t.I,t.A)],'total');summary.getCell(8,8).numFmt='0.00%';
 summary.mergeCells('A10:H10');summary.getCell('A10').value='Kehadiran = Hadir / (Hadir + Izin + Alfa). Status mengikuti rekap SIMPUL; gender yang tidak tersedia dipisahkan.';
 summary.getCell('A10').alignment={wrapText:true,vertical:'middle'};summary.getRow(10).height=32;
 for(const g of grouped){
  if(g.key==='UNKNOWN'&&!g.people.length)continue;
  const ws=wb.addWorksheet(g.label,{views:[{state:'frozen',xSplit:2,ySplit:4,showGridLines:false}],pageSetup});
  const nameWidth=Math.min(64,Math.max(38,...g.people.map(p=>Math.ceil(p.name.length*1.1)+4)));
  const classWidth=Math.min(42,Math.max(20,...g.people.map(p=>Math.ceil((p.class_name||'').length*1.1)+4)));
  [7,nameWidth,classWidth,11,11,11,16,16,19].forEach((w,i)=>ws.getColumn(i+1).width=w);
  heading(ws,9,'SIMPUL — REKAP '+g.label.toUpperCase(),period+' | '+category+' | '+g.people.length+' peserta');
  tableRow(ws,4,['No.','Nama peserta','Kelas','Hadir','Izin','Alfa','Belum diisi','Wajib hadir','Kehadiran (%)'],'header');
  const people=[...g.people].sort((a,b)=>a.name.localeCompare(b.name,'id'));
  people.forEach((p,i)=>{
   const n=i+5;tableRow(ws,n,[i+1,p.name,p.class_name||'—',p.H,p.I,p.A,p.pending,p.H+p.I+p.A,percent(p.H,p.I,p.A)],'body');
   ws.getCell(n,9).numFmt='0.00%';
   ws.getRow(n).height=Math.max(24,Math.ceil(p.name.length/(nameWidth-4))*16+8,Math.ceil((p.class_name||'').length/(classWidth-4))*16+8);
   if(p.A>0){ws.getCell(n,6).fill=fill('FFFFE4E6');ws.getCell(n,6).font={name:'Aptos',size:11,bold:true,color:{argb:'FF9F1239'}};}
  });
  const n=people.length+5,tot=total(people);
  tableRow(ws,n,['','TOTAL','',tot.H,tot.I,tot.A,tot.pending,tot.H+tot.I+tot.A,percent(tot.H,tot.I,tot.A)],'total');ws.getCell(n,9).numFmt='0.00%';
  if(people.length)ws.autoFilter={from:{row:4,column:1},to:{row:n-1,column:9}};
  ws.pageSetup.printTitlesRow='1:4';
 }
 return new Uint8Array(await wb.xlsx.writeBuffer());
}
