import {NextRequest,NextResponse} from 'next/server';
import {publicDb} from '@/lib/supabase-server';
import {jakartaDate} from '@/lib/domain';
import {isValidDashboardMonth} from '@/lib/dashboard-analytics';
const noStore={'Cache-Control':'private, no-store'};
export async function GET(req:NextRequest){
 const month=req.nextUrl.searchParams.get('month')||jakartaDate().slice(0,7);
 const span=Number(req.nextUrl.searchParams.get('span')||1);
 if(!isValidDashboardMonth(month)||![1,3,6].includes(span))return NextResponse.json({error:'Filter ringkasan tidak valid.'},{status:400,headers:noStore});
 const {data,error}=await publicDb().rpc('simpul_public_totals_v2',{p_month:month+'-01',p_span:span});
 if(error||!data||typeof data!=='object')return NextResponse.json({error:'Ringkasan belum tersedia.'},{status:503,headers:noStore});
 const totals:Record<string,number>={};
 for(const key of ['hadir','izin','alpa','belum','pertemuan']){
   const value=data[key];
   if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)return NextResponse.json({error:'Ringkasan belum tersedia.'},{status:503,headers:noStore});
   totals[key]=value;
 }
 return NextResponse.json(totals,{headers:noStore});
}
