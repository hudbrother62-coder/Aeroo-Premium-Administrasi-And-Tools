'use client';

import {FormEvent,useEffect,useMemo,useRef,useState} from 'react';
import {ClipboardCheck} from 'lucide-react';
import {audienceLabels,writeScopesForRole,type Audience,type Role} from '@/lib/access';
import {jakartaDate} from '@/lib/domain';
import '@/app/presensi/routine.css';

type Activity={id:string;name:string;audience:string};
type ClassRow={id:string;name:string;audience:string;level_id?:string};
type AgendaRow={id:string;title:string;starts_at:string;audience:Audience;class_id?:string|null;level_id?:string|null;status?:string;attendance_enabled?:boolean;attendance_event_id?:string|null};
type Participant={id:string;name:string;type:'member';meta:string;gender?:'L'|'P'|null};
import {AttendanceSaveQueue,attendancePendingKey,persistAttendancePending,moveAttendancePending,type AttendanceStatus,type AttendanceRow,type AttendanceValue} from '@/lib/attendance-save';
type Status=AttendanceStatus;
type Preset='KELOMPOK'|'CABERAWIT'|'CUSTOM';

export default function Page({embedded=false}:{embedded?:boolean}){
  const[activities,setActivities]=useState<Activity[]>([]);
  const[classes,setClasses]=useState<ClassRow[]>([]);
  const[agendas,setAgendas]=useState<AgendaRow[]>([]);
  const[agendaLoading,setAgendaLoading]=useState(false);
  const[role,setRole]=useState<Role|null>(null);const[scopedWrite,setScopedWrite]=useState<Audience[]|null>(null);
  const[ready,setReady]=useState(false);
  const[people,setPeople]=useState<Participant[]>([]);
  const[status,setStatus]=useState<Record<string,Status>>({});
  const[saving,setSaving]=useState(false);
  const[rosterSyncing,setRosterSyncing]=useState(false);
  const[eventState,setEventState]=useState('');
  const[finalizing,setFinalizing]=useState(false);
  const[exceptionReason,setExceptionReason]=useState('');
  const[eventId,setEventId]=useState('');const[recovery,setRecovery]=useState<Array<{key:string;pending:any}>>([]);const[notes,setNotes]=useState<Record<string,string>>({});const[sync,setSync]=useState<Record<string,string>>({});const[conflicts,setConflicts]=useState<Record<string,AttendanceRow>>({});const[search,setSearch]=useState('');const[audit,setAudit]=useState<Record<string,any[]>>({});const queue=useRef<AttendanceSaveQueue|null>(null);
  const[error,setError]=useState('');
  const[preset,setPreset]=useState<Preset>('CUSTOM');
  const[useAgenda,setUseAgenda]=useState(false);
  const[genderFilter,setGenderFilter]=useState<'ALL'|'L'|'P'>('ALL');
  const today=jakartaDate();
  const[form,setForm]=useState({title:'Kegiatan Kelompok',event_date:today,event_time:'',audience:'KELOMPOK' as Audience,activity_type_id:'',level_id:'',class_id:'',agenda_id:'',teacher_name:'',notes:''});

  const allowed=useMemo(()=>scopedWrite??writeScopesForRole(role),[role,scopedWrite]);

  useEffect(()=>{
    Promise.all([
      fetch('/api/activity-types').then(r=>r.json()),
      fetch('/api/classes').then(r=>r.json()),
      fetch('/api/auth/me').then(r=>r.json())
    ]).then(([a,c,u])=>{
      setActivities(Array.isArray(a)?a:[]);
      setClasses(Array.isArray(c)?c:[]);
      const nextRole=(u.role??'VIEWER') as Role;
      setRole(nextRole);setScopedWrite(Array.isArray(u.write_scopes)?u.write_scopes:null);
      const scopes=Array.isArray(u.write_scopes)?u.write_scopes:writeScopesForRole(nextRole);
      const requested=new URLSearchParams(window.location.search).get('preset');
      if(requested==='kelompok'&&scopes.includes('KELOMPOK')){
        const activity=(Array.isArray(a)?a:[]).find((x:Activity)=>x.audience==='KELOMPOK'&&x.name==='Pengajian Kelompok');
        setPreset('KELOMPOK');setForm(v=>({...v,audience:'KELOMPOK',activity_type_id:activity?.id||'',title:'Kegiatan Kelompok',level_id:'',class_id:'',teacher_name:''}));
      }else if(requested==='caberawit'&&scopes.includes('CABERAWIT')){
        const activity=(Array.isArray(a)?a:[]).find((x:Activity)=>x.audience==='CABERAWIT'&&x.name==='Pengajian Caberawit');
        setPreset('CABERAWIT');setForm(v=>({...v,audience:'CABERAWIT',activity_type_id:activity?.id||'',title:'Pengajian Caberawit',level_id:'',class_id:'',teacher_name:''}));
      }else if(scopes.length){const activity=(Array.isArray(a)?a:[]).find((x:Activity)=>scopes.includes(x.audience));setUseAgenda(!activity);setForm(v=>({...v,audience:(activity?.audience||scopes[0]) as Audience,title:activity?.name||'',activity_type_id:activity?.id||''}));}
      setReady(true);
    }).catch(()=>{setError('Akses presensi belum dapat dimuat.');setReady(true)});
  },[]);

  useEffect(()=>{
    if(!ready||eventId||!form.event_date)return;
    let active=true;setAgendaLoading(true);
    const from=form.event_date+'T00:00:00+07:00';const to=form.event_date+'T23:59:59+07:00';
    fetch('/api/agenda?'+new URLSearchParams({from,to}).toString()).then(async r=>{const j=await r.json();if(!r.ok)throw new Error(j.error||'Gagal membaca agenda.');return j;})
      .then(j=>{if(active)setAgendas(Array.isArray(j)?j:[])}).catch(e=>{if(active){setAgendas([]);setError(e.message)}})
      .finally(()=>{if(active)setAgendaLoading(false)});
    return()=>{active=false};
  },[ready,form.event_date,eventId]);

  async function finalize(withException:boolean){
    if(!eventId||finalizing)return;
    if(Object.values(sync).some(s=>!['saved','idle'].includes(s))||Object.keys(conflicts).length||recovery.length){setError('Selesaikan penyimpanan sebelum menutup kegiatan.');return;}
    if(withException&&(role!=='ADMIN'||exceptionReason.trim().length<5))return;
    if(!window.confirm(withException?'Selesaikan kegiatan dengan pengecualian tercatat? Status kosong tidak diubah.':'Tandai kegiatan ini selesai?'))return;
    setFinalizing(true);setError('');
    try{
      const r=await fetch('/api/attendance/'+eventId,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:withException?'finalize_with_exception':'finalize',reason:withException?exceptionReason:undefined})});
      const j=await r.json();if(!r.ok)throw new Error(j.error||'Kegiatan belum selesai.');
      setEventState('COMPLETED');setExceptionReason('');
    }catch(e){setError(e instanceof Error?e.message:'Kegiatan belum selesai.');}
    finally{setFinalizing(false);}
  }
  async function syncRoster(){
    if(!eventId||rosterSyncing)return;
    if(Object.values(sync).some(state=>!['saved','idle'].includes(state))||Object.keys(conflicts).length||recovery.length){setError('Selesaikan penyimpanan dan konflik sebelum sinkronisasi.');return;}
    setRosterSyncing(true);
    try{
      const r=await fetch('/api/attendance/'+eventId,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'sync_roster'})});
      const j=await r.json();if(!r.ok)throw new Error(j.error||'Sinkronisasi gagal.');
      await openEvent(eventId);
    }catch(e){setError(e instanceof Error?e.message:'Sinkronisasi gagal.');}
    finally{setRosterSyncing(false);}
  }
  async function openEvent(id:string):Promise<void>{
    const response=await fetch('/api/attendance/'+id,{cache:'no-store'});const event=await response.json();if(!response.ok)throw new Error(event.error||'Daftar belum dapat dimuat.');
    if(event.redirect_event_id&&event.redirect_event_id!==id){await openEvent(event.redirect_event_id);window.history.replaceState(null,'','/presensi/buat?event_id='+event.redirect_event_id);return;}
    setEventId(id);setEventState(event.state??'');setUseAgenda(!!event.agenda_id);const inferred:Preset=event.audience==='KELOMPOK'&&event.title==='Pengajian Kelompok'?'KELOMPOK':event.audience==='CABERAWIT'&&String(event.title||'').startsWith('Pengajian Caberawit')?'CABERAWIT':'CUSTOM';setPreset(inferred);setForm({title:event.title,event_date:event.event_date,event_time:event.event_time||'',audience:event.audience,activity_type_id:event.activity_type_id||'',level_id:event.level_id||'',class_id:event.class_id||'',agenda_id:event.agenda_id||'',teacher_name:event.teacher_name||'',notes:event.notes||''});
    const rows=event.attendance_records||[];
     setError(rows.length?'':'Daftar peserta kelas ini belum tersedia untuk tanggal tersebut. Periksa data kelas atau coba muat ulang; presensi lama tidak dihapus.');
     setSearch('');
     setPeople([...rows].sort((a:any,b:any)=>String(a.member_name_snapshot||'').localeCompare(String(b.member_name_snapshot||''),'id')).map((r:any)=>({id:r.participant_key,name:r.member_name_snapshot||'Peserta',type:'member',meta:[r.class_name_snapshot,r.level_name_snapshot].filter(Boolean).join(' · '),gender:r.gender||null})));setStatus(Object.fromEntries(rows.map((r:any)=>[r.participant_key,r.status])));setNotes(Object.fromEntries(rows.map((r:any)=>[r.participant_key,r.notes||''])));setAudit(Object.fromEntries(rows.map((r:any)=>[r.participant_key,r.attendance_changes||[]])));
    const writerId=crypto.randomUUID();const marker='attendance-writer:'+id;const priorWriter=sessionStorage.getItem(marker);sessionStorage.setItem(marker,writerId);const storageKey=attendancePendingKey(id,writerId);const priorKey=priorWriter?attendancePendingKey(id,priorWriter):'attendance-pending:'+id;const nextQueue=new AttendanceSaveQueue(async(key,value,revision)=>{const r=await fetch('/api/attendance/'+id,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({participant_key:key,revision,...value})});const data=await r.json();if(!r.ok&&r.status!==409)throw new Error(data.error);return data},(key,state,record)=>{setSync(v=>({...v,[key]:state}));if(state==='conflict'&&record)setConflicts(v=>({...v,[key]:record}));if(state==='saved'&&record){setStatus(v=>({...v,[key]:record.status}));setNotes(v=>({...v,[key]:record.notes||''}))}},pending=>{try{persistAttendancePending(localStorage,storageKey,pending)}catch{setError('Perubahan belum dapat disimpan di perangkat. Jangan tutup halaman.')}},()=>navigator.onLine);
    rows.forEach((r:any)=>nextQueue.seed(r.participant_key,{status:r.status,notes:r.notes||'',revision:r.revision??0}));queue.current=nextQueue;setSync({});setConflicts({});
    try{const pending=moveAttendancePending(localStorage,priorKey,storageKey);for(const key of Object.keys(pending)){if(!rows.some((r:any)=>r.participant_key===key))continue;const recoveredRevision=pending[key].revision;if(typeof recoveredRevision==='number'&&Number.isInteger(recoveredRevision))nextQueue.seed(key,{status:pending[key].status,notes:pending[key].notes||'',revision:recoveredRevision});setStatus(v=>({...v,[key]:pending[key].status}));setNotes(v=>({...v,[key]:pending[key].notes||''}));nextQueue.enqueue(key,pending[key])}const foreign=Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)).filter((key):key is string=>!!key&&key.startsWith('attendance-pending:'+id+':')&&key!==storageKey);setRecovery(foreign.map(key=>({key,pending:JSON.parse(localStorage.getItem(key)||'{}')})))}catch{setError('Perubahan perangkat tidak dapat dimuat.')}
  }
  useEffect(()=>{if(!ready)return;const q=new URLSearchParams(window.location.search);const id=q.get('event_id');const agenda=q.get('agenda_id');if(id)void openEvent(id).catch(e=>setError(e.message));else if(agenda)void fetch('/api/attendance',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({agenda_id:agenda})}).then(async r=>{const data=await r.json();if(!r.ok)throw new Error(data.error);await openEvent(data.id)}).catch(e=>setError(e.message))},[ready]);
  useEffect(()=>{const retry=()=>queue.current?.retry();window.addEventListener('online',retry);return()=>window.removeEventListener('online',retry)},[]);
  function change(key:string,value:AttendanceValue){setStatus(v=>({...v,[key]:value.status}));setNotes(v=>({...v,[key]:value.notes}));queue.current?.enqueue(key,value)}
  function recoverPending(item:{key:string;pending:any}){for(const [key,value] of Object.entries(item.pending) as Array<[string,any]>){if(!people.some(p=>p.id===key))continue;if(Number.isInteger(value.revision))queue.current?.seed(key,{...value,revision:value.revision});change(key,value)}setRecovery(v=>v.filter(x=>x.key!==item.key))}
  const displayedPeople=people.filter(p=>(form.audience!=='KELOMPOK'||genderFilter==='ALL'||p.gender===genderFilter)&&p.name.toLowerCase().includes(search.toLowerCase()));
  function resolve(key:string,keep:boolean){const server=conflicts[key];queue.current?.resolve(key,server,keep);setConflicts(v=>{const next={...v};delete next[key];return next})}

  const classOptions=useMemo(()=>classes.filter(c=>c.audience===form.audience),[classes,form.audience]);
  // Agenda is only for extraordinary/one-off activities, never a prerequisite for regular attendance.
  const matchingAgendas=useMemo(()=>agendas.filter(a=>allowed.includes(a.audience)&&a.attendance_enabled!==false&&a.status!=='CANCELLED'),[agendas,allowed]);
  const selectedAgenda=matchingAgendas.find(a=>a.id===form.agenda_id);
  const requiredAgenda=useAgenda;
  const selectedActivity=activities.find(a=>a.id===form.activity_type_id&&a.audience===form.audience);
  useEffect(()=>{if(form.agenda_id&&!matchingAgendas.some(a=>a.id===form.agenda_id))setForm(v=>({...v,agenda_id:''}));},[form.agenda_id,matchingAgendas]);

  async function save(e:FormEvent){
    e.preventDefault();setSaving(true);setError('');
    try{
      if(!form.event_date)throw new Error('Pilih tanggal pertemuan.');
      if(!requiredAgenda&&form.audience==='CABERAWIT'&&!form.class_id)throw new Error('Pilih kelas Caberawit terlebih dahulu.');
      if(requiredAgenda&&!selectedAgenda)throw new Error('Pilih agenda khusus sesuai tanggal.');
      if(!requiredAgenda&&!selectedActivity)throw new Error('Pilih kegiatan rutin terlebih dahulu.');
      const payload=requiredAgenda?{agenda_id:selectedAgenda!.id}:{
        event_date:form.event_date,audience:form.audience,activity_type_id:form.activity_type_id||null,
        class_id:form.class_id||null,level_id:null,
        title:selectedActivity?.name||form.title.trim(),
        teacher_name:form.teacher_name||null
      };
      const r=await fetch('/api/attendance',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});
      const j=await r.json();if(!r.ok)throw new Error(j.error||'Gagal membuka daftar.');
      await openEvent(j.id);
      window.history.replaceState(null,'','/presensi/buat?event_id='+j.id);
    }catch(e){setError(e instanceof Error?e.message:'Gagal membuka daftar.');}
    finally{setSaving(false);}
  }
  const count=(s:Status)=>Object.values(status).filter(v=>v===s).length;

  if(ready&&!allowed.length){
    return <>
      <div className="pageHeader"><div><h1>Buat Presensi</h1></div></div>
      <div className="notice scopeNotice"><div><strong>Akses hanya-baca</strong><span>Akun ini tidak diberi hak input presensi.</span></div></div>
    </>;
  }

  return <>
    {!embedded&&<div className="pageHeader"><div><h1>{eventId?'Edit Presensi':'Absensi Baru'}</h1></div></div>}
    {!eventId&&<section className="attendanceStartIntro"><div className="attendanceStartIcon"><span>01</span></div><div><h2>Mulai Absensi</h2></div></section>}
    <form onSubmit={e=>{if(eventId)e.preventDefault();else void save(e)}} className="section">
      {!eventId?<section className="card attendanceStartCard">
        <div className="attendanceSteps"><span>1. Tanggal</span><span>2. Kegiatan & kelas</span><span>3. Buka daftar</span><span>4. Tandai presensi</span></div>
        <div className="formGrid attendanceFormGrid">
          <label>1. Tanggal pertemuan<input className="input" type="date" required value={form.event_date} onChange={e=>setForm(v=>({...v,event_date:e.target.value,agenda_id:''}))}/></label>
          <label>2. Pilih kegiatan<select className="select" value={requiredAgenda?'AGENDA':form.activity_type_id} onChange={e=>{
            const value=e.target.value;
            if(value==='AGENDA'){setUseAgenda(true);setForm(v=>({...v,agenda_id:'',class_id:'',level_id:''}));return;}
            const activity=activities.find(a=>a.id===value&&allowed.includes(a.audience as Audience));
            if(!activity)return;
            setUseAgenda(false);setForm(v=>({...v,audience:activity.audience as Audience,activity_type_id:activity.id,title:activity.name,class_id:'',level_id:'',agenda_id:''}));
          }}>
            <option value="" disabled>Pilih jenis kegiatan</option>
            {activities.filter(a=>allowed.includes(a.audience as Audience)).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
            <option value="AGENDA">Lainnya — dari agenda khusus</option>
          </select></label>
          {!requiredAgenda&&(form.audience==='CABERAWIT'||form.audience==='MUDA_MUDI')&&
             <label>3. Kelas<select className="select" required={form.audience==='CABERAWIT'} value={form.class_id} onChange={e=>setForm(v=>({...v,class_id:e.target.value,level_id:'',agenda_id:''}))}>
               <option value="">{form.audience==='CABERAWIT'?'Pilih kelas':'Semua kelas'}</option>
               {classOptions.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
             </select></label>}
          {requiredAgenda&&<label className="span2">3. Agenda / kegiatan yang akan diabsen<select className="select" required disabled={agendaLoading} value={form.agenda_id} onChange={e=>setForm(v=>({...v,agenda_id:e.target.value}))}>
             <option value="">{agendaLoading?'Memuat agenda…':'Pilih agenda yang tersedia'}</option>
             {matchingAgendas.map(a=><option key={a.id} value={a.id}>{a.title+' · '+new Date(a.starts_at).toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit'})}{a.attendance_event_id?' · sudah ada presensi':''}</option>)}
          </select></label>}
        </div>
        {requiredAgenda&&(selectedAgenda?<div className="attendanceSelectedAgenda"><ClipboardCheck size={19}/><div><strong>{selectedAgenda.title}</strong><span>{new Date(selectedAgenda.starts_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})} · Peserta akan mengikuti data agenda.</span></div></div>:!agendaLoading&&<div className="attendanceAgendaHint"><strong>{matchingAgendas.length?'Pilih agenda di atas.':'Belum ada agenda sesuai pilihan.'}</strong><span>{matchingAgendas.length?'Data peserta mengikuti agenda yang kamu pilih.':'Buat agenda dengan tanggal, lingkup dan kelas yang sama terlebih dahulu.'}</span><a href="/agenda">Kelola agenda →</a></div>)}
        {!requiredAgenda&&<div className="attendanceSelectedAgenda"><ClipboardCheck size={19}/><div><strong>{selectedActivity?.name||'Kegiatan rutin'} — tanpa agenda</strong><span>Presensi dan jurnal dihubungkan berdasarkan tanggal, kegiatan, dan kelas yang sama.</span></div></div>}
        <div className="attendanceStartActions"><button className="btn" disabled={saving||(requiredAgenda&&(!selectedAgenda||agendaLoading))} type="submit">{saving?'Membuka daftar…':requiredAgenda&&selectedAgenda?.attendance_event_id?'Buka absensi yang sudah ada':'Lanjut ke daftar peserta'} <span aria-hidden="true">→</span></button></div>
      </section>:<section className="card attendanceActiveHeader"><div><span className="attendanceEyebrow">Pertemuan aktif</span><h2>{form.title}</h2><p>{new Date(form.event_date+'T12:00:00').toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'})} · {audienceLabels[form.audience]}{classes.find(c=>c.id===form.class_id)?.name?' · '+classes.find(c=>c.id===form.class_id)?.name:''}</p></div><a href="/presensi/riwayat" className="btn ghost">Kembali ke Riwayat</a></section>}

      {eventId&&<section className="section">
        <div className="cardHead"><div><h2>Peserta</h2><p>{displayedPeople.length} ditampilkan dari {people.length} orang</p></div>{form.audience==='CABERAWIT'&&form.class_id&&!form.agenda_id&&<button type="button" className="btn ghost" disabled={rosterSyncing} onClick={()=>void syncRoster()}>{rosterSyncing?'Menyinkronkan…':'Sinkronkan daftar peserta'}</button>}</div>
        {form.audience==='KELOMPOK'&&<div className="attendanceGenderTabs" role="group" aria-label="Tampilkan peserta kelompok">
          <button type="button" className={genderFilter==='ALL'?'active':''} onClick={()=>setGenderFilter('ALL')}>Semuanya</button>
          <button type="button" className={genderFilter==='L'?'active':''} onClick={()=>setGenderFilter('L')}>Laki-laki</button>
          <button type="button" className={genderFilter==='P'?'active':''} onClick={()=>setGenderFilter('P')}>Perempuan</button>
        </div>}
        {recovery.map(item=><div className="notice" key={item.key}>Ada perubahan belum tersimpan dari tab atau sesi lain. <button type="button" onClick={()=>recoverPending(item)}>Pulihkan perubahan</button></div>)}
        <input className="input" placeholder="Cari peserta" value={search} onChange={e=>setSearch(e.target.value)}/>
        <div className="list">
          {displayedPeople.map((p,index)=><div className="item" key={p.id}><div className="row between"><div><div className="itemTitle">{index+1}. {p.name}</div><div className="itemMeta">{p.meta} · {status[p.id]??'Belum dicatat'}</div></div><div className="attendanceButtons">{(['H','I','A',null] as Status[]).map((value,i)=><button type="button" className={status[p.id]===value?'on':''} key={i} onClick={()=>change(p.id,{status:value,notes:notes[p.id]||''})}>{value==='H'?'Hadir':value==='I'?'Izin':value==='A'?'Alpa':'Belum dicatat'}</button>)}</div></div>
            <input className="input" aria-label={`Keterangan ${p.name}`} placeholder="Keterangan (opsional)" maxLength={2000} value={notes[p.id]||''} onChange={e=>change(p.id,{status:status[p.id]??null,notes:e.target.value})}/>
            <div className="itemMeta">{sync[p.id]==='pending'?'Menunggu sinkronisasi…':sync[p.id]==='saving'?'Menyimpan…':sync[p.id]==='saved'?'Tersimpan':sync[p.id]==='error'?'Gagal sinkron; perubahan tetap di perangkat':sync[p.id]==='conflict'?'Konflik: peserta diubah pada perangkat lain':''}</div>
            {(sync[p.id]==='error'||sync[p.id]==='pending')&&<button type="button" className="btn" onClick={()=>queue.current?.retry(p.id)}>{sync[p.id]==='pending'?'Sinkronkan sekarang':'Coba lagi'}</button>}
            {conflicts[p.id]&&<div className="notice error">Data tersimpan: {conflicts[p.id].status??'Belum dicatat'} · {conflicts[p.id].notes||'-'}<button type="button" onClick={()=>resolve(p.id,false)}>Gunakan data tersimpan</button><button type="button" onClick={()=>resolve(p.id,true)}>Simpan perubahan saya</button></div>}
            {!!audit[p.id]?.length&&<details><summary>Riwayat perubahan</summary>{audit[p.id].map((a:any)=><div key={a.id}>{a.changed_at} · {a.actor_name||'Petugas'} · {a.old_status??'Kosong'} → {a.new_status??'Kosong'} · {a.new_notes||'-'}</div>)}</details>}
          </div>)}
          {eventState==='ONGOING'&&people.length>0&&<section className="card section">
            <h3>Finalisasi presensi</h3><p>{people.filter(p=>status[p.id]==null).length} peserta belum dicatat.</p>
            <button type="button" className="btn" disabled={finalizing||rosterSyncing} onClick={()=>void finalize(false)}>Selesaikan presensi</button>
            {role==='ADMIN'&&people.some(p=>status[p.id]==null)&&<div className="section">
              <label>Alasan pengecualian<textarea className="textarea" maxLength={1000} value={exceptionReason} onChange={e=>setExceptionReason(e.target.value)}/></label>
              <button type="button" className="btn ghost" disabled={finalizing||rosterSyncing||exceptionReason.trim().length<5} onClick={()=>void finalize(true)}>Selesaikan dengan pengecualian</button>
            </div>}
          </section>}
          {eventState==='COMPLETED'&&<p role="status">Presensi sudah selesai.</p>}
          {!people.length&&<div className="emptyState"><strong>Daftar peserta belum tersedia.</strong><p>Pastikan tanggal dan kelas sudah benar. Data presensi yang lama tetap aman.</p><button className="btn ghost" type="button" onClick={()=>void openEvent(eventId).catch(e=>setError(e.message))}>Muat ulang peserta</button></div>}
        </div>
      </section>}

      {error&&<div className="notice error section">{error}</div>}
      {eventId&&<div className="stickyAction row between"><div><strong>{count('H')} H</strong><span> · {count('I')} I · {count('A')} A · {people.length-count('H')-count('I')-count('A')} belum diisi</span></div><span>{Object.values(sync).some(v=>v==='pending')?'Ada perubahan menunggu sinkronisasi':'Tersimpan otomatis'}</span></div>}
    </form>
  </>;
}
