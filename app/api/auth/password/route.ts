import {NextRequest,NextResponse} from 'next/server';
import {db,AEROO_SESSION_COOKIE} from '@/lib/supabase-server';
import {isSameRequestOrigin} from '@/lib/request-origin.mjs';
const headers={'Cache-Control':'private, no-store'};
export async function POST(req:NextRequest){
  if(!req.cookies.get(AEROO_SESSION_COOKIE)?.value)return NextResponse.json({error:'Login diperlukan.'},{status:401,headers});
  const origin=req.headers.get('origin');
  if(!isSameRequestOrigin(origin,req.nextUrl.origin,req.headers.get('host'),Boolean(process.env.VERCEL_ENV)))return NextResponse.json({error:'Asal permintaan tidak sesuai.'},{status:403,headers});
  try{
    const input=await req.json();const old=input?.current_password;const next=input?.new_password;
    if(typeof old!=='string'||typeof next!=='string'||next.length<12||Buffer.byteLength(old)>72||Buffer.byteLength(next)>72||old===next)
      return NextResponse.json({error:'Gunakan password baru yang berbeda, minimal 12 karakter dan maksimal 72 byte.'},{status:400,headers});
    const s=await db();const result=await s.rpc('simpul_change_my_password',{p_old:old,p_new:next});
    if(result.error)return NextResponse.json({error:'Perubahan password belum bisa diproses.'},{status:503,headers});
    if(result.data!==true)return NextResponse.json({error:'Perubahan ditolak. Periksa password lama atau coba lagi nanti.'},{status:403,headers});
    const res=NextResponse.json({ok:true},{headers});res.cookies.set(AEROO_SESSION_COOKIE,'',{path:'/',httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',maxAge:0});return res;
  }catch{return NextResponse.json({error:'Permintaan tidak valid.'},{status:400,headers})}
}
