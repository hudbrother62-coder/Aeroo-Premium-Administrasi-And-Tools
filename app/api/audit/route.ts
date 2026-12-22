import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/supabase-server';

export async function GET(req:NextRequest){
  const s=await db();
  const resource=req.nextUrl.searchParams.get('resource')||null;
  const action=req.nextUrl.searchParams.get('action')||null;
  const {data,error}=await s.rpc('simpul_audit_detail',{p_resource:resource,p_action:action});
  if(error){
    const denied=/akses audit ditolak/i.test(error.message||'');
    return NextResponse.json({error:denied?'Akses audit hanya untuk Super Admin.':error.message},{status:denied?403:400});
  }
  return NextResponse.json(data||[],{headers:{'Cache-Control':'private, no-store'}});
}
