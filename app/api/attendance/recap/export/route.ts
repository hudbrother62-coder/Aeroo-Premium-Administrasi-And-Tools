import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/supabase-server';
import {publicRows} from '@/lib/public-read';
import {monthsEnding,mergeRecapMonths,type MonthlyRecap} from '@/lib/attendance-trends';
import {reportGender,type ReportGender} from '@/lib/attendance-gender-recap';
import {individualRecapXlsx} from '@/lib/individual-recap-xlsx';

export const runtime='nodejs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const labels:Record<string,string>={KELOMPOK:'Kelompok',CABERAWIT:'Caberawit',MUDA_MUDI:'Muda-Mudi',IBU_IBU:'Ibu-Ibu',PENGURUS:'Pengurus'};

export async function GET(req:NextRequest){
 try{
  const q=req.nextUrl.searchParams,month=q.get('month')||'',span=Number(q.get('span')||1),audience=q.get('audience')||'',classId=q.get('class_id')||'';
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||![1,3,6].includes(span)||(audience&&!Object.prototype.hasOwnProperty.call(labels,audience))||(classId&&(!uuid.test(classId)||audience!=='CABERAWIT')))
   return NextResponse.json({error:'Filter ekspor tidak valid.'},{status:400});
  const s=await db();
  const months=monthsEnding(month,span as 1|3|6);
  const results=await Promise.all(months.map(async m=>{
   const {data,error}=await s.rpc('attendance_recap_scoped',{p_month:m,p_audience:audience||null,p_class_id:classId||null,p_level_id:null,p_event_id:null});
   if(error||!data||!Array.isArray(data.individuals))throw Error('Rekap '+m+' tidak dapat dimuat.');
   return data as MonthlyRecap;
  }));
  const recap=mergeRecapMonths(results);
  const ids=new Set(recap.individuals.map(p=>p.id).filter(id=>uuid.test(id)));
  const genderMap=new Map<string,ReportGender>();
  // Read only identities already authorized by the scoped recap. Never infer gender from names.
  const {data:role,error:roleError}=await s.rpc('current_app_role');
  if(roleError)throw Error('Akses peserta tidak dapat diperiksa.');
  if(!role||role==='VIEWER'){
   const people=await publicRows('members');
   for(const p of people)if(ids.has(p.id))genderMap.set(p.id,reportGender(p.gender));
  }else{
   const list=[...ids];
   for(let offset=0;offset<list.length;offset+=100){
    const {data,error}=await s.from('members').select('id,gender').in('id',list.slice(offset,offset+100));
    if(error)throw Error('Data jenis kelamin tidak dapat dimuat.');
    for(const p of data||[])genderMap.set(p.id,reportGender(p.gender));
   }
   // Historical identities remain historical; use only confirmed classifications
   // from the protected registry, limited to identities in the scoped recap.
   const legacyIds=recap.individuals.map(p=>p.id).filter(id=>id.startsWith('legacy:KELOMPOK:'));
   for(let offset=0;offset<legacyIds.length;offset+=100){
    const {data,error}=await s.from('attendance_legacy_gender').select('recap_id,gender').in('recap_id',legacyIds.slice(offset,offset+100));
    if(error)throw Error('Data jenis kelamin riwayat tidak dapat dimuat.');
    for(const p of data||[])genderMap.set(p.recap_id,reportGender(p.gender));
   }
  }
  const period=months[0]===month?month:months[0]+' s.d. '+month;
  const bytes=await individualRecapXlsx(recap,genderMap,period,labels[audience]||'Keseluruhan');
  return new Response(bytes as BodyInit,{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="simpul-rekap-individu-'+month+'-'+span+'bulan.xlsx"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Gagal mengekspor rekap.'},{status:500});}
}
