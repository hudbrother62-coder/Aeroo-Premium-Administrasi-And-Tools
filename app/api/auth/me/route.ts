import {NextResponse} from 'next/server';
import {db,AEROO_SESSION_COOKIE} from '@/lib/supabase-server';
import {cookies} from 'next/headers';
import {readScopesForRole,writeScopesForRole,type Audience} from '@/lib/access';

const publicViewer=()=>NextResponse.json({id:null,username:'publik',display_name:'Viewer publik',role:'VIEWER',public:true,active:true,read_scopes:readScopesForRole('VIEWER'),write_scopes:[],permissions:{}},{headers:{'Cache-Control':'private, no-store'}});
export async function GET(){
  // No session cookie means no DB session to verify. Never skips verification for a token.
  if(!(await cookies()).get(AEROO_SESSION_COOKIE)?.value)return publicViewer();
  const supabase=await db();
  const {data,error}=await supabase.rpc('get_current_app_user');
  if(error)return NextResponse.json({error:'Sesi belum dapat diverifikasi.'},{status:503,headers:{'Cache-Control':'private, no-store'}});
  if(!data?.length||!data[0].active)return publicViewer();
  const me=data[0];
  const [scopes,perms,classScope]=await Promise.all([
    supabase.from('user_audience_scopes').select('audience,can_read,can_write').eq('user_id',me.id),
    supabase.from('user_permissions').select('permission,allowed').eq('user_id',me.id),
    supabase.from('user_class_scopes').select('class_id,can_read,can_write,classes(name)').eq('user_id',me.id).maybeSingle()
  ]);
  if(scopes.error||perms.error||classScope.error)return NextResponse.json({error:'Akses belum dapat diverifikasi.'},{status:503,headers:{'Cache-Control':'private, no-store'}});
  const explicit=me.role==='ADMIN'?[]:scopes.data||[];
  let read_scopes:Audience[]=explicit.length?explicit.filter((x:any)=>x.can_read).map((x:any)=>x.audience):readScopesForRole(me.role);
  let write_scopes:Audience[]=explicit.length?explicit.filter((x:any)=>x.can_write).map((x:any)=>x.audience):writeScopesForRole(me.role);
  if(classScope.data?.can_read&&!read_scopes.includes('CABERAWIT'))read_scopes=[...read_scopes,'CABERAWIT'];
  if(classScope.data?.can_write&&!write_scopes.includes('CABERAWIT'))write_scopes=[...write_scopes,'CABERAWIT'];
  return NextResponse.json({...me,read_scopes,write_scopes,class_scope:classScope.data||null,permissions:Object.fromEntries((perms.data||[]).map((x:any)=>[x.permission,me.role==='ADMIN'||x.allowed]))},{headers:{'Cache-Control':'private, no-store'}});
}
