import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/supabase-server';

export async function GET(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{
  const {id}=await params;const s=await db();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return NextResponse.json({error:'Pertemuan tidak ditemukan.'},{status:404});
  const {data,error}=await s.rpc('simpul_attendance_detail_v2',{p_event_id:id});
  if(error)return NextResponse.json({error:error.code==='42501'?'Detail presensi khusus petugas.':error.code==='57014'?'Daftar peserta belum selesai dimuat. Silakan coba lagi.':'Daftar peserta belum dapat dimuat.'},{status:error.code==='42501'?403:503});
  if(!data)return NextResponse.json({error:'Pertemuan tidak ditemukan.'},{status:404});

  const records=data.attendance_records||[];
  const today=new Date(Date.now()+7*60*60*1000).toISOString().slice(0,10);
  // Past sessions may predate the original member import (6-7 October 2026).
  // GET only suggests a redirect to the existing historical event. Never changes its roster.
  if(data.audience==='CABERAWIT'&&data.class_id&&!data.agenda_id){
    const {data:canWrite,error:scopeError}=await s.rpc('can_write_scoped_audience',{p_audience:data.audience,p_class_id:data.class_id});
    const {data:writePermission,error:writeError}=await s.rpc('has_app_permission',{p_permission:'attendance.write'});
    if(scopeError||writeError)return NextResponse.json({error:'Gagal memeriksa izin presensi.'},{status:403});
    if(canWrite&&writePermission){
      // An imported, already-marked session is authoritative for the same
      // date/class/activity. Redirect legacy empty sessions rather than duplicating H/I/A.
      if(records.length===0&&data.activity_type_id&&data.event_date<today){
        const {data:alternatives,error:lookupError}=await s.from('attendance_events')
          .select('id,attendance_records(status)')
          .eq('audience','CABERAWIT').eq('class_id',data.class_id)
          .eq('event_date',data.event_date).eq('activity_type_id',data.activity_type_id)
          .neq('id',id).is('agenda_id',null).neq('state','CANCELLED').limit(40);
        if(lookupError)return NextResponse.json({error:'Riwayat presensi belum bisa diperiksa.'},{status:503});
        const existing=(alternatives||[]).find((candidate:any)=>
          (candidate.attendance_records||[]).some((r:any)=>['H','I','A'].includes(r.status)));
        if(existing){
          const {data:canEdit}=await s.rpc('can_write_event',{p_event_id:existing.id});
          if(canEdit)return NextResponse.json({...data,attendance_records:records,redirect_event_id:existing.id});
        }
      }

    }
  }

  return NextResponse.json({...data,attendance_records:records},{headers:{'Cache-Control':'private, no-store'}});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Gagal memuat pertemuan.'},{status:400})}
}
export async function PATCH(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{const {id}=await params;const b=await req.json();if(!b.participant_key||!Number.isInteger(b.revision)||b.revision<0||![null,'H','I','A'].includes(b.status)||typeof b.notes!=='string'||b.notes.length>2000)return NextResponse.json({error:'Perubahan peserta tidak valid.'},{status:400});const s=await db();const {data:canEdit,error:permissionError}=await s.rpc('has_app_permission',{p_permission:'attendance.write'});if(permissionError||!canEdit)return NextResponse.json({error:'Akun tidak memiliki izin koreksi presensi.'},{status:403});const {data,error}=await s.rpc('save_attendance_record',{p_event_id:id,p_participant_key:b.participant_key,p_revision:b.revision,p_status:b.status,p_notes:b.notes});return error?NextResponse.json({error:error.message},{status:400}):NextResponse.json(data,{status:data?.conflict?409:200});}catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Gagal menyimpan presensi.'},{status:400})}
}


// Staff must explicitly request an additive roster sync; GET never writes.
export async function POST(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{
  const {id}=await params;
  const body=await req.json();
  if(!['sync_roster','finalize','finalize_with_exception'].includes(body?.action))return NextResponse.json({error:'Aksi tidak dikenal.'},{status:400});
  const s=await db();
  const {error:roleError,data:role}=await s.rpc('current_app_role');
  if(roleError)return NextResponse.json({error:'Akses belum bisa diperiksa.'},{status:503});
  if(!role)return NextResponse.json({error:'Login diperlukan.'},{status:401});
  if(role==='VIEWER')return NextResponse.json({error:'Aksi khusus petugas.'},{status:403});
  const [permission,scope]=await Promise.all([s.rpc('has_app_permission',{p_permission:'attendance.write'}),s.rpc('can_write_event',{p_event_id:id})]);
  if(permission.error||scope.error)return NextResponse.json({error:'Izin belum bisa diperiksa.'},{status:503});
  if(permission.data!==true||scope.data!==true)return NextResponse.json({error:'Tidak memiliki izin pada kegiatan ini.'},{status:403});
  const {data:event,error}=await s.from('attendance_events').select('id,audience,agenda_id,class_id,event_date,state').eq('id',id).single();
  if(error||!event)return NextResponse.json({error:'Kegiatan tidak ditemukan.'},{status:404});
  if(body.action==='finalize'||body.action==='finalize_with_exception'){
    if(event.state!=='ONGOING')return NextResponse.json({error:'Kegiatan tidak sedang berjalan.'},{status:409});
    if(body.action==='finalize_with_exception'){
      if(role!=='ADMIN')return NextResponse.json({error:'Pengecualian hanya boleh dicatat Admin.'},{status:403});
      const reason=typeof body.reason==='string'?body.reason.trim():'';
      if(reason.length<5||reason.length>1000)return NextResponse.json({error:'Tuliskan alasan 5–1000 karakter.'},{status:400});
      const x=await s.rpc('simpul_finalize_with_exception',{p_event_id:id,p_reason:reason});
      if(x.error)return NextResponse.json({error:'Pengecualian tidak tersimpan; muat ulang dan periksa ulang status.'},{status:409});
    }else{
      const x=await s.rpc('simpul_finalize_attendance',{p_event_id:id});
      if(x.error||!x.data)return NextResponse.json({error:x.error?.code==='23514'?'Masih ada presensi berstatus Belum dicatat.':'Kegiatan belum berhasil diselesaikan.'},{status:409});
    }
    return NextResponse.json({ok:true},{headers:{'Cache-Control':'private, no-store'}});
  }
  if(event.audience!=='CABERAWIT'||!event.class_id||event.agenda_id||event.state!=='ONGOING')return NextResponse.json({error:'Sinkronisasi hanya untuk daftar Caberawit rutin yang sedang berjalan.'},{status:409});
  const today=new Date(Date.now()+7*60*60*1000).toISOString().slice(0,10);
  // Both existing RPCs insert missing rows only (ON CONFLICT DO NOTHING); the row INSERT audit trigger records every addition.
  const rpc=event.event_date<today?'simpul_restore_empty_caberawit_roster':'sync_caberawit_attendance_roster';
  const {error:syncError}=await s.rpc(rpc,{p_event_id:id});
  if(syncError)return NextResponse.json({error:'Sinkronisasi tidak berhasil.'},{status:409});
  return NextResponse.json({ok:true},{headers:{'Cache-Control':'private, no-store'}});
 }catch{return NextResponse.json({error:'Permintaan sinkronisasi tidak valid.'},{status:400});}
}
