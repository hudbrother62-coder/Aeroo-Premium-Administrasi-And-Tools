import { NextResponse } from 'next/server';
import { db, AEROO_SESSION_COOKIE } from '@/lib/supabase-server';

export async function POST() {
  try {
    const supabase = await db();
    const {data,error}=await supabase.rpc('logout_app');
    if(error||data!==true)throw new Error('Session revoke failed');
  } catch {
    return NextResponse.json({error:'Sesi belum bisa ditutup. Coba lagi.'},{status:503,headers:{'Cache-Control':'private, no-store'}});
  }

  const res = NextResponse.json({ ok: true },{headers:{'Cache-Control':'private, no-store'}});
  res.cookies.set(AEROO_SESSION_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}
