import {NextResponse} from 'next/server';
import {db} from '@/lib/supabase-server';

export async function GET(){
  const s=await db();
  const auth=await s.rpc('current_app_role');
  const headers={'Cache-Control':'private, no-store'};
  if(auth.error)return NextResponse.json({error:'Izin belum dapat diperiksa.'},{status:503,headers});
  if(auth.data!=='ADMIN')return NextResponse.json({error:'Akses ditolak.'},{status:403,headers});
  const{data,error}=await s.from('login_history').select('id,username,success,user_agent,created_at').order('created_at',{ascending:false}).limit(100);
  return error?NextResponse.json({error:'Riwayat login belum bisa dimuat.'},{status:503,headers}):NextResponse.json(data??[],{headers});
}
