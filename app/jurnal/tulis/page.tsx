'use client';

import Link from 'next/link';
import {useEffect,useMemo,useState} from 'react';
import {ArrowLeft,BookOpen,CheckCircle2,FileText,LoaderCircle,RefreshCw,Sparkles} from 'lucide-react';
import {jakartaDate} from '@/lib/domain';
import {writeScopesForRole,type Audience} from '@/lib/access';
import {meetingTypes,normalizeMeetingType,type MeetingType} from '@/lib/journal-kind';
import './tulis.css';

type ClassRow={id:string;name:string;level_id?:string|null;audience:string};
type Activity={id:string;name:string;audience:string};
type EventRow={id:string;event_date:string;title:string;audience:string;class_id?:string|null;activity_type_id?:string|null;agenda_id?:string|null;state?:string;session_key?:string|null;attendance_records?:Array<{status?:string|null}>};
type AgendaRow={id:string;title:string;audience:string;class_id?:string|null;activity_type_id?:string|null;status?:string;starts_at:string};
type TargetMatch={target_id:string;title:string;reason:string;quote:string;relation:string};
type Analysis={summary:string;suggestion:string;matches:TargetMatch[];created_at:string;status:string};
const journalKinds=[
  {value:'KELOMPOK',label:'Kegiatan Kelompok',audience:'KELOMPOK'},
  {value:'PENGKAJIAN',label:'Pengkajian Kelompok',audience:'KELOMPOK'},
  {value:'CABERAWIT_CLASS',label:'Pembelajaran Caberawit',audience:'CABERAWIT'},
  {value:'MUDA_MUDI_CLASS',label:'Pembelajaran Muda-Mudi',audience:'MUDA_MUDI'},
  {value:'IBU_IBU',label:'Kegiatan Ibu-Ibu',audience:'IBU_IBU'},
  {value:'PENGURUS',label:'Rapat atau kegiatan pengurus',audience:'PENGURUS'}
];
export default function TulisJurnal(){
  const [role,setRole]=useState('VIEWER');
  const [scopes,setScopes]=useState<Audience[]>([]);
  const [classes,setClasses]=useState<ClassRow[]>([]);
  const [activities,setActivities]=useState<Activity[]>([]);
  const [events,setEvents]=useState<EventRow[]>([]);
  const [ready,setReady]=useState(false);
  const [minutesMode,setMinutesMode]=useState(false);
  const [meetingType,setMeetingType]=useState<MeetingType>('Kelompok');
  const [date,setDate]=useState(jakartaDate());
  const [kind,setKind]=useState('KELOMPOK');
  const [classId,setClassId]=useState('');
  const [activityId,setActivityId]=useState('');
  const [selectedEvent,setSelectedEvent]=useState('');
  const [fromAgenda,setFromAgenda]=useState(false);
  const [agendaId,setAgendaId]=useState('');
  const [agendaOptions,setAgendaOptions]=useState<AgendaRow[]>([]);
  const [title,setTitle]=useState('');
  const [startedAt,setStartedAt]=useState('');
  const [endedAt,setEndedAt]=useState('');
  const [proposal,setProposal]=useState('');
  const [decisions,setDecisions]=useState('');
  const [meetingNotes,setMeetingNotes]=useState('');
  const [pic,setPic]=useState('');
  const [deadline,setDeadline]=useState('');
  const [execution,setExecution]=useState('');
  const [presenter,setPresenter]=useState('');
  const [responsible,setResponsible]=useState('');
  const [additionalPresenters,setAdditionalPresenters]=useState('');
  const [extended,setExtended]=useState({implementation:'',evaluation:'',documentation:'',purpose:'',theme:'',improvement_plan:''});
  const [achievement,setAchievement]=useState('');
  const [result,setResult]=useState('');
  const [generalNotes,setGeneralNotes]=useState('');
  const [material,setMaterial]=useState('');
  const [summary,setSummary]=useState('');
  const [obstacles,setObstacles]=useState('');
  const [followUp,setFollowUp]=useState('');
  const [saving,setSaving]=useState(false);
  const [analyzing,setAnalyzing]=useState(false);
  const [error,setError]=useState('');
  const [aiError,setAiError]=useState('');
  const [savedId,setSavedId]=useState('');
  const [analysis,setAnalysis]=useState<Analysis|null>(null);
  const scope=(journalKinds.find(x=>x.value===kind)?.audience||'KELOMPOK') as Audience;
  const options=journalKinds.filter(k=>scopes.includes(k.audience as Audience)&&(minutesMode?k.value==='PENGURUS':k.value!=='PENGURUS'));
  const availableClasses=classes.filter(c=>c.audience===scope);
  const availableActivities=activities.filter(a=>a.audience===scope);
  const selectedAgenda=agendaOptions.find(a=>a.id===agendaId);
  const selectedActivity=availableActivities.find(a=>a.id===activityId);
  const isMeeting=minutesMode||kind==='PENGURUS'||/musyawarah|rapat|notulen/i.test([selectedAgenda?.title,selectedActivity?.name].filter(Boolean).join(' '));
  useEffect(()=>{
    setActivityId(previous=>activities.some(a=>a.id===previous&&a.audience===scope)?previous:activities.find(a=>a.audience===scope)?.id||'');
  },[scope,activities]);
  useEffect(()=>{
    let alive=true;
    if(!fromAgenda||!date){setAgendaOptions([]);return;}
    const from=date+'T00:00:00+07:00',to=date+'T23:59:59+07:00';
    fetch('/api/agenda?'+new URLSearchParams({from,to}),{cache:'no-store'})
      .then(async r=>{const v=await r.json();if(!r.ok)throw Error(v.error||'Agenda gagal dimuat.');return v})
      .then(v=>{if(alive)setAgendaOptions(Array.isArray(v)?v.filter((a:AgendaRow)=>a.audience===scope&&a.status!=='CANCELLED'):[])})
      .catch(e=>{if(alive){setAgendaOptions([]);setError(e.message)}});
    return()=>{alive=false};
  },[fromAgenda,date,scope]);
  useEffect(()=>{
    Promise.all([
      fetch('/api/auth/me').then(r=>r.json()),
      fetch('/api/classes').then(r=>r.json()),
      fetch('/api/activity-types').then(r=>r.json())
    ]).then(([u,c,a])=>{
      setRole(u.role||'VIEWER');
      const allowed=(Array.isArray(u.write_scopes)?u.write_scopes:writeScopesForRole(u.role||'VIEWER')) as Audience[];
      setScopes(allowed);setClasses(Array.isArray(c)?c:[]);setActivities(Array.isArray(a)?a:[]);
      const params=new URLSearchParams(window.location.search);
      const minutes=params.get('mode')==='notulensi';setMinutesMode(minutes);
      setMeetingType(normalizeMeetingType(params.get('type')));
      const requested=params.get('kind');
      const first=minutes?journalKinds.find(x=>x.value==='PENGURUS'):journalKinds.find(x=>x.value===requested&&x.value!=='PENGURUS'&&allowed.includes(x.audience as Audience))||
        journalKinds.find(x=>x.value!=='PENGURUS'&&allowed.includes(x.audience as Audience));
      if(first)setKind(first.value);
      setReady(true);
    }).catch(()=>{setError('Data awal tidak dapat dimuat.');setReady(true)});
  },[]);
  useEffect(()=>{
    let alive=true;
    setSelectedEvent('');
    if(!date||!scope){setEvents([]);return;}
    fetch('/api/attendance?'+new URLSearchParams({from:date,to:date,audience:scope}),{cache:'no-store'})
      .then(async r=>{const v=await r.json();if(!r.ok)throw Error(v.error||'Presensi gagal dimuat');return v})
      .then(v=>{if(alive)setEvents(Array.isArray(v)?v:[])}).catch(()=>{if(alive)setEvents([])});
    return()=>{alive=false};
  },[date,scope]);
  // Prefer previously filled historical sessions to empty shadow sessions of the
  // same day, class, and activity. Do not require creating attendance to write a journal.
  const matching=useMemo(()=>{
    const candidates=events.filter(e=>e.state!=='CANCELLED'&&(!classId||e.class_id===classId)&&(fromAgenda?!!agendaId&&e.agenda_id===agendaId:e.agenda_id==null&&!!activityId&&e.activity_type_id===activityId));
    return candidates.filter(e=>{
      if(!e.session_key?.startsWith('routine:')||(e.attendance_records||[]).length>0)return true;
      return !candidates.some(other=>other.id!==e.id&&other.session_key?.startsWith('archive:')
        &&other.class_id===e.class_id&&other.activity_type_id===e.activity_type_id
        &&(other.attendance_records||[]).some(r=>['H','I','A'].includes(r.status||'')));
    });
  },[events,classId,activityId,fromAgenda,agendaId]);
  const event=matching.find(x=>x.id===selectedEvent)||matching.length===1?matching.find(x=>x.id===selectedEvent)||matching[0]:null;
  const classRequired=scope==='CABERAWIT'||scope==='MUDA_MUDI';
  async function analyze(id:string){
    setAnalyzing(true);setAiError('');
    try{
      const r=await fetch('/api/journals/'+id+'/analyze',{method:'POST'});
      const v=await r.json();if(!r.ok)throw Error(v.error||'Analisis belum bisa dijalankan.');
      setAnalysis(v.analysis);
    }catch(e){setAiError((e as Error).message)}finally{setAnalyzing(false)}
  }
  async function save(){
    if(saving||!scopes.includes(scope))return;
    if(!date){setError('Pilih tanggal jurnal.');return;}
    if(isMeeting&&!proposal.trim()&&!summary.trim()&&!decisions.trim()&&!meetingNotes.trim()){setError('Isi usulan, ringkasan, keputusan, atau catatan musyawarah.');return;}
    if(!isMeeting&&!summary.trim()&&!material.trim()){setError('Tuliskan isi jurnal atau materi kegiatan terlebih dahulu.');return;}
    if(startedAt&&endedAt&&startedAt===endedAt){setError('Jam mulai dan selesai tidak boleh sama.');return;}
    if(fromAgenda&&!selectedAgenda){setError('Pilih agenda khusus terlebih dahulu.');return;}
    if(!minutesMode&&!fromAgenda&&!activityId){setError('Pilih jenis kegiatan terlebih dahulu.');return;}
    if(classRequired&&!classId&&!selectedAgenda?.class_id){setError('Pilih kelas supaya jurnal sesuai dengan peserta dan target.');return;}
    if(matching.length>1&&!selectedEvent){setError('Ada beberapa presensi di hari itu. Pilih pertemuan yang tepat.');return;}
    setSaving(true);setError('');
    try{
      const e=event;
      const linkedClass=classId||selectedAgenda?.class_id||'';
      const classroom=availableClasses.find(c=>c.id===linkedClass);
      const body={
        journal_kind:kind,journal_date:date,title:title.trim()||(minutesMode?'Musyawarah '+meetingType+' - '+date:'Jurnal '+(selectedAgenda?.title||availableActivities.find(a=>a.id===activityId)?.name||journalKinds.find(x=>x.value===kind)?.label||'kegiatan')+' - '+date),
        event_id:e?.id||null,agenda_id:e?.agenda_id||selectedAgenda?.id||null,class_id:linkedClass||null,activity_type_id:e?.activity_type_id||selectedAgenda?.activity_type_id||activityId||null,
        person_in_charge:responsible.trim()||null,
        started_at:startedAt||null,ended_at:endedAt||null,
        material:isMeeting?null:material.trim()||null,
        summary:summary.trim()||null,
        decisions:isMeeting?decisions.trim()||null:null,
        notes:(isMeeting?meetingNotes:generalNotes).trim()||null,
        result:isMeeting?null:result.trim()||null,
        achievement:isMeeting?null:achievement.trim()||null,
        improvement_plan:isMeeting?null:extended.improvement_plan.trim()||null,
        obstacles:isMeeting?null:obstacles.trim()||null,
        follow_up:isMeeting?null:followUp.trim()||null,
        assessment:{free_form:true,source:'TEACHER_TEXT',presenter:presenter.trim()||null,presenters:additionalPresenters.split(/\r?\n/).map(v=>v.trim()).filter(Boolean),implementation:extended.implementation.trim()||null,evaluation:extended.evaluation.trim()||null,documentation:extended.documentation.trim()||null,purpose:extended.purpose.trim()||null,theme:extended.theme.trim()||null,meeting_minutes:isMeeting,meeting_type:minutesMode?meetingType:null,proposal:isMeeting?proposal.trim():null,pic:isMeeting?pic.trim()||null:null,deadline:isMeeting?deadline||null:null,execution:isMeeting?execution.trim()||null:null,class_assessment:{level_id:classroom?.level_id||null}},
        progress:[],revision:0,state:'COMPLETED'
      };
      // Meeting notes have no attendance/agenda dependency; keep the established linkage for all ordinary journals.
      if(minutesMode){body.event_id=null;body.agenda_id=null;body.class_id=null;body.activity_type_id=null;}
      const response=await fetch('/api/journals',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      const saved=await response.json();if(!response.ok)throw Error(saved.error||'Jurnal gagal disimpan.');
      if(!saved.id)throw Error('Respons penyimpanan belum memberi ID. Periksa riwayat sebelum mengulangi.');
      setSavedId(saved.id);
      if(!isMeeting)await analyze(saved.id);
    }catch(e){setError((e as Error).message)}finally{setSaving(false)}
  }
  if(!ready)return <div className="fj-shell"><div className="card section">Memuat formulir jurnal…</div></div>;
  if(!options.length)return <div className="fj-shell"><p className="notice">Akun ini belum diberi izin menulis {minutesMode?'notulensi':'jurnal'}.</p><Link href={minutesMode?'/notulensi':'/jurnal'}>Kembali</Link></div>;

  return <main className="fj-shell">
    <Link href={minutesMode?'/notulensi':'/jurnal'} className="fj-back"><ArrowLeft size={17}/> Kembali</Link>
    <header className="fj-header"><span><BookOpen size={18}/> {minutesMode?'CATATAN MUSYAWARAH':'CATATAN GURU'}</span><h1>{minutesMode?'Tulis Notulensi':'Tulis Jurnal'}</h1></header>
    {!savedId?<section className="fj-panel fj-entry">
      <div className="fj-sectionHead"><span>01</span><div><h2>Identitas kegiatan</h2><p>Jenis, tanggal dan pertemuan yang dicatat.</p></div></div>
      <div className="fj-row">
        {minutesMode&&<label>Jenis musyawarah<select value={meetingType} onChange={e=>setMeetingType(e.target.value as MeetingType)}>{meetingTypes.map(t=><option value={t} key={t}>{t}</option>)}</select></label>}
        {!minutesMode&&<label>Jenis kegiatan<select value={kind} onChange={e=>{setKind(e.target.value);setClassId('');setActivityId('');setSelectedEvent('');setFromAgenda(false);setAgendaId('')}}>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>}
        <label>Tanggal<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
        {classRequired&&<label>Kelas<select value={classId} onChange={e=>{setClassId(e.target.value);setSelectedEvent('')}}><option value="">Pilih kelas</option>{availableClasses.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
        {!minutesMode&&<label>Kegiatan<select value={fromAgenda?'AGENDA':activityId} onChange={e=>{const value=e.target.value;setFromAgenda(value==='AGENDA');setAgendaId('');setSelectedEvent('');setActivityId(value==='AGENDA'?'':value);}}>
          <option value="" disabled>Pilih kegiatan</option>{availableActivities.map(a=><option value={a.id} key={a.id}>{a.name}</option>)}<option value="AGENDA">Lainnya — dari agenda khusus</option>
        </select></label>}
        {!minutesMode&&fromAgenda&&<label>Agenda khusus<select value={agendaId} onChange={e=>{const value=e.target.value;setAgendaId(value);setSelectedEvent('');const a=agendaOptions.find(x=>x.id===value);if(a?.class_id)setClassId(a.class_id);}}><option value="">Pilih agenda yang sudah dibuat</option>{agendaOptions.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select></label>}
      </div>
      {!minutesMode&&matching.length>0&&<div className="fj-attendance">
        <CheckCircle2 size={18}/><div><strong>Presensi tanggal ini ditemukan</strong></div>
        {matching.length>1&&<select aria-label="Pilih presensi terkait" value={selectedEvent} onChange={e=>setSelectedEvent(e.target.value)}><option value="">Pilih pertemuan</option>{matching.map(e=><option value={e.id} key={e.id}>{e.title}</option>)}</select>}
      </div>}
      <label className="fj-field">Judul<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Judul kegiatan"/></label>
      <div className="fj-sectionHead"><span>02</span><div><h2>Waktu dan petugas</h2><p>Isi sesuai pelaksanaan kegiatan.</p></div></div>
      <div className="fj-row">
        <label>Jam mulai<input type="time" value={startedAt} onChange={e=>setStartedAt(e.target.value)}/></label>
        <label>Jam selesai<input type="time" value={endedAt} onChange={e=>setEndedAt(e.target.value)}/></label>
        <label>Penanggung jawab kegiatan<input maxLength={200} value={responsible} onChange={e=>setResponsible(e.target.value)}/></label>
        <label>Pemateri<input maxLength={200} value={presenter} onChange={e=>setPresenter(e.target.value)}/></label>
      </div>
      <details className="fj-optional"><summary>Tema, tujuan dan pelaksanaan <small>Opsional · ikut laporan cetak</small></summary>
        <label className="fj-field">Pemateri tambahan<textarea rows={2} value={additionalPresenters} onChange={e=>setAdditionalPresenters(e.target.value)} placeholder="Satu nama per baris"/></label>
        <label className="fj-field">Tema<input value={extended.theme} onChange={e=>setExtended(v=>({...v,theme:e.target.value}))}/></label>
        <label className="fj-field">Tujuan<textarea value={extended.purpose} onChange={e=>setExtended(v=>({...v,purpose:e.target.value}))}/></label>
        <label className="fj-field">Pelaksanaan<textarea value={extended.implementation} onChange={e=>setExtended(v=>({...v,implementation:e.target.value}))}/></label>
        <label className="fj-field">Evaluasi<textarea value={extended.evaluation} onChange={e=>setExtended(v=>({...v,evaluation:e.target.value}))}/></label>
        <label className="fj-field">Dokumentasi (tautan)<input inputMode="url" value={extended.documentation} onChange={e=>setExtended(v=>({...v,documentation:e.target.value}))}/></label>
      </details>
      <div className="fj-sectionHead"><span>03</span><div><h2>{isMeeting?'Isi musyawarah':'Materi dan ringkasan'}</h2><p>{isMeeting?'Catat usulan, keputusan dan tindak lanjut.':'Isi materi atau ringkasan kegiatan yang akan dicetak.'}</p></div></div>
      {isMeeting?<>
        <label className="fj-field">Usulan<textarea rows={3} value={proposal} onChange={e=>setProposal(e.target.value)} placeholder="Usulan yang disampaikan"/></label>
        <label className="fj-field">Ringkasan<textarea rows={3} value={summary} onChange={e=>setSummary(e.target.value)}/></label>
        <label className="fj-field">Keputusan<textarea rows={3} value={decisions} onChange={e=>setDecisions(e.target.value)} placeholder="Keputusan musyawarah"/></label>
        <label className="fj-field">Catatan<textarea rows={4} value={meetingNotes} onChange={e=>setMeetingNotes(e.target.value)} placeholder="Catatan penting"/></label>
        <div className="fj-row">
          <label>PIC keputusan<input value={pic} onChange={e=>setPic(e.target.value)}/></label>
          <label>Tenggat<input type="date" value={deadline} onChange={e=>setDeadline(e.target.value)}/></label>
        </div>
        <label className="fj-field">Pelaksanaan keputusan<textarea rows={2} value={execution} onChange={e=>setExecution(e.target.value)}/></label>
      </>:<>
        <label className="fj-field">Materi<textarea rows={2} value={material} onChange={e=>setMaterial(e.target.value)} placeholder="Materi kegiatan"/></label>
        <label className="fj-field">Ringkasan<textarea rows={7} value={summary} onChange={e=>setSummary(e.target.value)} placeholder="Isi jurnal"/></label>
        <div className="fj-sectionHead"><span>04</span><div><h2>Hasil dan tindak lanjut</h2><p>Lengkapi jika informasi tersedia.</p></div></div>
        <details className="fj-optional"><summary>Hasil, capaian dan evaluasi tindak lanjut <small>Opsional · ikut laporan cetak</small></summary>
          <label className="fj-field">Hasil<textarea rows={2} value={result} onChange={e=>setResult(e.target.value)}/></label>
          <label className="fj-field">Capaian<textarea rows={2} value={achievement} onChange={e=>setAchievement(e.target.value)}/></label>
          <label className="fj-field">Kendala<textarea rows={2} value={obstacles} onChange={e=>setObstacles(e.target.value)} placeholder="Kendala"/></label>
          <label className="fj-field">Tindak lanjut<textarea rows={2} value={followUp} onChange={e=>setFollowUp(e.target.value)} placeholder="Tindak lanjut"/></label>
          <label className="fj-field">Rencana perbaikan<textarea rows={2} value={extended.improvement_plan} onChange={e=>setExtended(v=>({...v,improvement_plan:e.target.value}))}/></label>
          <label className="fj-field">Catatan<textarea rows={2} value={generalNotes} onChange={e=>setGeneralNotes(e.target.value)}/></label>
        </details>
      </>}
      {error&&<div className="fj-error" role="alert">{error}</div>}
      <div className="fj-actions fj-savebar"><Link href={minutesMode?'/notulensi':'/jurnal'} className="fj-secondary">Batal</Link><button type="button" className="fj-primary" disabled={saving} onClick={()=>void save()}>{saving?<LoaderCircle size={19}/>:<FileText size={19}/>} {saving?'Menyimpan…':minutesMode?'Simpan notulensi':'Simpan jurnal'}</button></div>
    </section>:<section className="fj-panel">
      <div className="fj-success"><CheckCircle2 size={38}/><h2>{minutesMode?'Notulensi berhasil disimpan':'Jurnal berhasil disimpan'}</h2></div>
      {analyzing&&<div className="fj-status"><Sparkles size={19}/> Groq sedang membaca jurnal dan mencari target yang relevan…</div>}
      {aiError&&<div className="fj-hint" role="status">Analisis AI belum tersedia: {aiError} <button type="button" onClick={()=>void analyze(savedId)} disabled={analyzing}><RefreshCw size={15}/> Coba lagi</button></div>}
      {!isMeeting&&analysis&&<div className="fj-ai">
        <h3><Sparkles size={18}/> Analisis AI</h3>
        <p>{analysis.summary}</p>
        {analysis.matches.length>0?<div className="fj-matches">{analysis.matches.map(x=><article key={x.target_id}><strong>{x.title}</strong><span>{x.relation==='DIAJARKAN'?'Materi tercatat diajarkan':x.relation==='INDIKASI'?'Kemungkinan terkait':'Belum terbukti'}</span><p>{x.reason}</p><blockquote>“{x.quote}”</blockquote></article>)}</div>:<div className="fj-hint">Target belum cocok.</div>}
        {analysis.suggestion&&<p className="fj-suggestion"><strong>Saran tindak lanjut:</strong> {analysis.suggestion}</p>}
        
      </div>}
      <div className="fj-actions"><Link className="fj-secondary" href={'/jurnal/hasil/'+encodeURIComponent(savedId)}>Pratinjau cetak jurnal</Link>{(['xlsx','pdf','docx'] as const).map((format)=> <a key={format} className="fj-secondary" href={'/api/journals/'+encodeURIComponent(savedId)+'/export?format='+format}>Unduh {format==='xlsx'?'Excel':format==='docx'?'Word':'PDF'}</a>)}<Link className="fj-secondary" href={minutesMode?"/notulensi?month="+date.slice(0,7)+"&type="+encodeURIComponent(meetingType):"/jurnal/hasil/"+savedId}>{minutesMode?"Lihat notulensi":"Lihat hasil dan AI"}</Link><Link className="fj-secondary" href={minutesMode?'/notulensi':'/jurnal/riwayat'}>Riwayat</Link><Link className="fj-primary" href={minutesMode?'/jurnal/tulis?mode=notulensi':'/jurnal/tulis'}>{minutesMode?'Buat notulensi lagi':'Tulis jurnal baru'}</Link></div>
    </section>}
  </main>;
}
