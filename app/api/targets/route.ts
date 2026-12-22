import {publicProjection} from '@/lib/public-read';
import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/supabase-server';

export async function GET(req:NextRequest){const projection=await publicProjection(req,'targets');if(projection)return projection;
  const s=await db();
  const level=req.nextUrl.searchParams.get('level_id');
  const classId=req.nextUrl.searchParams.get('class_id');
  const versionId=req.nextUrl.searchParams.get('version_id');

  let q=s.from('learning_targets')
    .select('*,levels(id,name),classes(id,name,audience),target_versions(id,title,version,period_start,period_end,published_at)')
    .eq('active',true).order('sort_order').order('title');
  if(level)q=q.eq('level_id',level);
  if(classId)q=q.eq('class_id',classId);
  if(versionId)q=versionId==='__unversioned__'?q.is('version_id',null):q.eq('version_id',versionId);

  const{data,error}=await q;
  return error?NextResponse.json({error:error.message},{status:400}):NextResponse.json(data??[]);
}

export async function POST(req:NextRequest){
  const s=await db();
  const b=await req.json();
  if(typeof b?.target_month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(b.target_month))return NextResponse.json({error:'Pilih bulan target.'},{status:400});
  const{data,error}=await s.rpc('save_learning_target',{p_target:{
    level_id:b.level_id,
    class_id:b.class_id||null,
    version_id:b.version_id||null,
    code:b.code||null,
    title:String(b.title??'').trim(),
    description:b.description||null,
    target_value:b.target_value===null||b.target_value===''?null:Number(b.target_value),
    target_unit:b.target_unit||null,
    target_month:b.target_month||null,
    sort_order:Number(b.sort_order??0),
    active:true
  }});
  return error?NextResponse.json({error:error.message},{status:400}):NextResponse.json(data,{status:201});
}
