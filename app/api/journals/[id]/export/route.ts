import {NextRequest,NextResponse} from 'next/server';
import {Document,Packer,Paragraph,HeadingLevel} from 'docx';
import {db} from '@/lib/supabase-server';
import {journalReportFields,journalReportSelect} from '@/lib/journal-report';
import {learningReportExport} from '@/lib/learning-report-export';

export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});

export async function GET(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 try {
  const {id}=await params,format=req.nextUrl.searchParams.get('format')||'json';
  if(!['json','pdf','xlsx','docx'].includes(format))return fail('Format laporan tidak didukung.',400);
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))return fail('Jurnal tidak ditemukan.',404);
  const s=await db(),{data:role,error}=await s.rpc('current_app_role');
  if(error)return fail('Akses belum dapat diperiksa.',503);
  if(!role)return fail('Masuk terlebih dahulu.',401);
  if(!['ADMIN','DEWAN_GURU','KELOMPOK'].includes(role))return fail('Akses petugas diperlukan.',403);
  // Do not use service-role access: journal reads and relations are still subject to RLS.
  const q=await s.from('journals').select(journalReportSelect).eq('id',id).maybeSingle();
  if(q.error)return fail('Jurnal belum dapat dimuat.',503);
  if(!q.data)return fail('Jurnal tidak ditemukan.',404);
  const fields=journalReportFields(q.data),title='Jurnal Kegiatan',filename='jurnal-'+id;
  if(format==='json')return NextResponse.json({title,fields:fields.map(([label,value])=>({label,value}))},{headers});
  if(format==='pdf'||format==='xlsx')return learningReportExport({title,values:Object.fromEntries(fields.map(([k,v])=>[k,String(v)])),details:[],summaryOnly:true,filename},format);
  const doc=new Document({sections:[{children:[
    new Paragraph({text:title,heading:HeadingLevel.TITLE}),
    ...fields.flatMap(([label,value])=>[
      new Paragraph({text:label,heading:HeadingLevel.HEADING_2}),
      ...String(value).split(/\r\n|\r|\n/).map(text=>new Paragraph(text))
    ])
  ]}]});
  return new Response(new Uint8Array(await Packer.toBuffer(doc)),{headers:{...headers,
   'Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
   'Content-Disposition':'attachment; filename="'+filename+'.docx"'}});
 } catch {return fail('Laporan jurnal belum dapat dibuat.',503);}
}
