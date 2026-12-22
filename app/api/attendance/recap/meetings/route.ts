import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/supabase-server';
const headers={'Cache-Control':'private, no-store'};
const validMonth=(v:string)=>/^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export async function GET(req:NextRequest){
 try{
   const q=req.nextUrl.searchParams,from=q.get('from')||'',to=q.get('to')||'',audience=q.get('audience'),classId=q.get('class_id');
   if(!validMonth(from)||!validMonth(to)||from>to||(Number(to.slice(0,4))-Number(from.slice(0,4)))*12+Number(to.slice(5))-Number(from.slice(5))>5||(classId&&!uuid.test(classId)))
     return NextResponse.json({error:'Periode atau kelas tidak valid.'},{status:400,headers});
   const s=await db();
   const [role,permission]=await Promise.all([s.rpc('current_app_role'),s.rpc('has_app_permission',{p_permission:'attendance.read'})]);
   if(role.error||permission.error)return NextResponse.json({error:'Akses belum dapat diperiksa.'},{status:503,headers});
   if(!['ADMIN','KELOMPOK','DEWAN_GURU'].includes(role.data)||permission.data!==true)return NextResponse.json({error:'Rekap pertemuan hanya untuk petugas berizin.'},{status:role.data?403:401,headers});
   const end=new Date(Date.UTC(Number(to.slice(0,4)),Number(to.slice(5)),1)).toISOString().slice(0,10);
   // Caller RLS controls available events. Only metadata is returned; no participant records.
   const rows:any[]=[];
   for(let offset=0;;offset+=500){
    let query=s.from('attendance_events').select('id,title,event_date,event_time,audience,class_id,state,classes(name),levels(name)'+(classId?',attendance_records(class_id_snapshot)':'')).gte('event_date',from+'-01').lt('event_date',end).neq('state','CANCELLED').order('event_date',{ascending:false}).order('id').range(offset,offset+499);
    if(audience)query=query.eq('audience',audience);
    const result=await query;if(result.error)throw Error(result.error.message);
    const page=result.data||[];rows.push(...page);if(page.length<500)break;
   }
   const name=(v:any)=>String((Array.isArray(v)?v[0]:v)?.name||'');
   return NextResponse.json(rows.filter(e=>!classId||e.class_id===classId||(e.attendance_records||[]).some((r:any)=>r.class_id_snapshot===classId||(!r.class_id_snapshot&&e.class_id===classId))).map(e=>({
    id:e.id,title:e.title,date:String(e.event_date||'').slice(0,10),time:e.event_time,audience:e.audience,class_name:name(e.classes),level_name:name(e.levels),state:e.state,
   })),{headers});
 }catch{return NextResponse.json({error:'Daftar pertemuan belum dapat dimuat.'},{status:503,headers});}
}
