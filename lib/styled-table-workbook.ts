import ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';

const line={style:'thin' as const,color:{argb:'FFCBD5E1'}};
const border={top:line,bottom:line,left:line,right:line};
const fill=(argb:string):ExcelJS.Fill=>({type:'pattern',pattern:'solid',fgColor:{argb}});

/** Keep original worksheet names, values and header positions (including import templates). */
export async function styledTableWorkbook(book:XLSX.WorkBook):Promise<Uint8Array>{
 const workbook=new ExcelJS.Workbook();
 workbook.creator='SIMPUL';
 for(const name of book.SheetNames){
  const source=book.Sheets[name];
  const ws=workbook.addWorksheet(name,{views:[{state:'frozen',xSplit:0,ySplit:1,showGridLines:false}],pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0}});
  if(!source['!ref'])continue;
  const range=XLSX.utils.decode_range(source['!ref']);
  const valueAt=(r:number,c:number)=>source[XLSX.utils.encode_cell({r,c})];
  const widths:number[]=[];
  for(let c=range.s.c;c<=range.e.c;c++){
   let longest=0;
   for(let r=range.s.r;r<=range.e.r;r++){
    const v=valueAt(r,c)?.v;
    longest=Math.max(longest,...String(v??'').split('\n').map(s=>s.length));
   }
   const header=String(valueAt(range.s.r,c)?.v??'');
   const min=/nama|peserta|kegiatan|pertemuan|target|keterangan|catatan|alamat/i.test(header)?24:12;
   const width=Math.min(60,Math.max(min,Math.ceil(longest*1.06)+3,source['!cols']?.[c]?.wch||0));
   widths[c]=width;ws.getColumn(c+1).width=width;
  }
  for(let r=range.s.r;r<=range.e.r;r++){
   const row=ws.getRow(r+1);
   const header=r===range.s.r;
   const total=!header&&Array.from({length:Math.min(3,range.e.c+1)},(_,c)=>String(valueAt(r,c)?.v??'')).some(v=>/^TOTAL(?: KELOMPOK)?$/i.test(v));
   let maxLines=1;
   for(let c=range.s.c;c<=range.e.c;c++){
    const original=valueAt(r,c);
    const cell=row.getCell(c+1);
    const v=original?.v;
    if(v!==undefined&&v!==null)cell.value=typeof v==='number'||typeof v==='boolean'||v instanceof Date?v:String(v);
    const column=String(valueAt(range.s.r,c)?.v??'');
    const indicator=String(valueAt(r,range.s.c)?.v??'');
    const percent=typeof v==='number'&&(/%/.test(column)||(/%/.test(indicator)&&c===range.s.c+1));
    if(original?.z&&typeof original.z==='string')cell.numFmt=original.z;
    else if(percent)cell.numFmt='0.00"%"';
    cell.border=border;
    cell.fill=fill(header?'FF243B63':total?'FFDCE9F6':r%2?'FFFFFFFF':'FFF1F5F9');
    cell.font={name:'Aptos',size:11,bold:header||total,color:{argb:header?'FFFFFFFF':'FF1E293B'}};
    cell.alignment={vertical:'middle',horizontal:header||typeof v==='number'?'center':'left',wrapText:true};
    if(!header&&!total&&((/^(alfa)$/i.test(column)&&typeof v==='number'&&v>0)||(/status/i.test(column)&&/^(alfa|A)$/i.test(String(v))))){
     cell.fill=fill('FFFFE4E6');cell.font={name:'Aptos',size:11,bold:true,color:{argb:'FF9F1239'}};
    }
    const lines=String(v??'').split('\n').reduce((sum,s)=>sum+Math.max(1,Math.ceil(s.length/Math.max(8,widths[c]-3))),0);
    maxLines=Math.max(maxLines,lines);
   }
   row.height=Math.min(180,Math.max(header?32:24,maxLines*15+8));
  }
  for(const merge of source['!merges']||[])ws.mergeCells(merge.s.r+1,merge.s.c+1,merge.e.r+1,merge.e.c+1);
  if(range.e.r>range.s.r&&range.e.c>range.s.c)ws.autoFilter={from:{row:range.s.r+1,column:range.s.c+1},to:{row:range.e.r+1,column:range.e.c+1}};
  ws.pageSetup.printTitlesRow='1:1';
 }
 return new Uint8Array(await workbook.xlsx.writeBuffer());
}
export async function downloadStyledTable(book:XLSX.WorkBook,filename:string){
 const bytes=await styledTableWorkbook(book);
 const url=URL.createObjectURL(new Blob([bytes as BlobPart],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
 try{const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();}
 finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
