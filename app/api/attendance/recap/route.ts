import {NextRequest,NextResponse} from 'next/server';
import {publicRecap} from '@/lib/public-read';
import {db} from '@/lib/supabase-server';
export async function GET(req:NextRequest){
 const headers={'Cache-Control':'private, no-store'};
 try{
   const result=await publicRecap(req);
   const eventId=req.nextUrl.searchParams.get('event_id');
   if(!eventId)return NextResponse.json(result,{headers});
   const s=await db();
   const [role,read,write,scope]=await Promise.all([s.rpc('current_app_role'),s.rpc('has_app_permission',{p_permission:'attendance.read'}),s.rpc('has_app_permission',{p_permission:'attendance.write'}),s.rpc('can_write_event',{p_event_id:eventId})]);
   if(role.error||read.error)return NextResponse.json({error:'Izin belum dapat diperiksa.'},{status:503,headers});
   if(!['ADMIN','KELOMPOK','DEWAN_GURU'].includes(role.data)||read.data!==true)return NextResponse.json({error:'Rekap hanya untuk petugas berizin.'},{status:role.data?403:401,headers});
   return NextResponse.json({...result,can_edit:!write.error&&!scope.error&&write.data===true&&scope.data===true},{headers});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Data tidak dapat dimuat.'},{status:400,headers});}
}
