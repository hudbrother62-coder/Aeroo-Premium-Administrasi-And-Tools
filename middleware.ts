import {NextRequest,NextResponse} from 'next/server';
import {AEROO_SESSION_COOKIE,AEROO_SUPABASE_URL,AEROO_SUPABASE_PUBLISHABLE_KEY} from './lib/supabase-config';
import {isPublic,isStaff} from './lib/privacy-policy.mjs';
import {isSameRequestOrigin} from './lib/request-origin.mjs';
const noStore={'Cache-Control':'private, no-store'};
export async function middleware(req:NextRequest){
 const p=req.nextUrl.pathname, method=req.method;
 if(!['GET','HEAD','OPTIONS'].includes(method)){
  const origin=req.headers.get('origin');
  if(origin&&!isSameRequestOrigin(origin,req.nextUrl.origin,req.headers.get('host'),Boolean(process.env.VERCEL_ENV)))return NextResponse.json({error:'Asal permintaan tidak sesuai.'},{status:403,headers:noStore});
 }
 if(isPublic(method,p)||p==='/simpul-logo.webp')return NextResponse.next();
 const token=req.cookies.get(AEROO_SESSION_COOKIE)?.value;
 let role:unknown=null;
 if(token){
  try{
   const result=await fetch(AEROO_SUPABASE_URL+'/rest/v1/rpc/current_app_role',{method:'POST',headers:{apikey:AEROO_SUPABASE_PUBLISHABLE_KEY,'x-aeroo-session':token,'content-type':'application/json'},body:'{}',cache:'no-store',signal:AbortSignal.timeout(5000)});
   if(!result.ok)throw new Error('Role service unavailable');
   role=await result.json();
  }catch{return NextResponse.json({error:'Akses belum bisa diperiksa.'},{status:503,headers:noStore});}
 }
 if(!isStaff(role)){
  if(p.startsWith('/api/'))return NextResponse.json({error:'Data rinci hanya untuk petugas.'},{status:role?403:401,headers:noStore});
  const url=req.nextUrl.clone();url.pathname=role?'/':'/login';url.search='';
  return NextResponse.redirect(url,{headers:noStore});
 }
 return NextResponse.next({headers:noStore});
}
export const config={matcher:['/((?!_next/static|_next/image|robots.txt|sitemap.xml|favicon.ico).*)']};
