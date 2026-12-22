'use client';

import MeetingDecisions from '@/components/MeetingDecisions';
import JournalAttachments from '@/components/JournalAttachments';
import {studyDuration} from '@/lib/rebuild';
import {jakartaDate} from '@/lib/domain';
import {writeScopesForRole,type Audience} from '@/lib/access';
import {normalizeMeetingType,meetingTypes} from '@/lib/journal-kind';
import {FormEvent,useEffect,useMemo,useState} from 'react';
import {prepareJournalPayloadProgress} from '../helpers';
import {matchingJournalEvents,uniqueJournalEvent} from '@/lib/journal-event-link';

type Activity={id:string;name:string;audience:string};
type ClassRow={id:string;name:string;audience:string;level_id?:string};
type LevelRow={id:string;name:string};
type TargetRow={id:string;title:string;class_id?:string;level_id?:string;target_month?:string|null;levels?:{name?:string};source_metadata?:{subject?:string;aspect?:string}};

const kinds=[['PENGKAJIAN','Pengkajian Kelompok'],['KELOMPOK','Kegiatan Kelompok'],['IBU_IBU','Ibu-Ibu'],['PENGURUS','Musyawarah Pengurus'],['CABERAWIT_CLASS','Caberawit Kelas'],['MUDA_MUDI_CLASS','Muda-Mudi Kelas']] as const;

export default function Page(){
  const today=jakartaDate();const[role,setRole]=useState('VIEWER'),[scopedWrite,setScopedWrite]=useState<Audience[]|null>(null);useEffect(()=>{fetch('/api/auth/me').then(r=>r.json()).then(u=>{setRole(u.role);const scopes=Array.isArray(u.write_scopes)?u.write_scopes:writeScopesForRole(u.role);setScopedWrite(Array.isArray(u.write_scopes)?u.write_scopes:null);const first=scopes[0];if(first&&!location.search)setForm(v=>({...v,journal_kind:first==='CABERAWIT'?'CABERAWIT_CLASS':first==='MUDA_MUDI'?'MUDA_MUDI_CLASS':first}))})},[]);
  const[activities,setActivities]=useState<Activity[]>([]);
  const[classes,setClasses]=useState<ClassRow[]>([]);
  const[levels,setLevels]=useState<LevelRow[]>([]),[selectedLevel,setSelectedLevel]=useState('');
  const[targets,setTargets]=useState<TargetRow[]>([]);
  const[events,setEvents]=useState<Array<{id:string;title:string;event_date:string;audience:string;state?:string;level_id?:string;class_id?:string|null;agenda_id?:string|null;activity_type_id?:string|null}>>([]);
  const [eventsError,setEventsError]=useState('');
  const[materials,setMaterials]=useState([{topic:'',page:'',presenter:'',status:'BELUM',note:''}]);
  const[targetFilter,setTargetFilter]=useState('');
  const[study,setStudy]=useState({presenter:'',presenter_id:'',implementation:'',documentation:'',purpose:'',evaluation:'',theme:''});const[people,setPeople]=useState<Array<{id:string;name:string}>>([]);
  const[journalId,setJournalId]=useState('');const[originalState,setOriginalState]=useState('DRAFT');const[revision,setRevision]=useState(0);const[state,setState]=useState('DRAFT');const[history,setHistory]=useState<any[]>([]);const[roster,setRoster]=useState<any[]>([]);const[progress,setProgress]=useState<Array<{member_id:string;target_id:string;progress_value:string;progress_note:string;follow_up:string}>>([]);const[governance,setGovernance]=useState({proposal:'',pic:'',deadline:'',execution:''});const[existingAssessment,setExistingAssessment]=useState<Record<string,unknown>>({});const[meetingMinutes,setMeetingMinutes]=useState(false);const[additionalPresenters,setAdditionalPresenters]=useState('');const[presentersEdited,setPresentersEdited]=useState(false);
  const[saving,setSaving]=useState(false);
  const[error,setError]=useState('');
  const[form,setForm]=useState({
    journal_kind:'KELOMPOK',journal_date:today,title:'',activity_type_id:'',class_id:'',member_id:'',
    person_in_charge:'',started_at:'',ended_at:'',material:'',summary:'',result:'',achievement:'',obstacles:'',improvement_plan:'',decisions:'',follow_up:'',notes:'',
    target_id:'',progress_value:'',progress_note:'',meeting_type:'Kelompok',event_id:'',agenda_id:'',absence:'HADIR',absence_reason:''
  });

  useEffect(()=>{Promise.allSettled([fetch('/api/activity-types').then(r=>r.json()),fetch('/api/classes').then(r=>r.json()),fetch('/api/targets').then(r=>r.json()),fetch('/api/levels').then(r=>r.json())]).then(([a,c,t,l])=>{setActivities(a.status==='fulfilled'&&Array.isArray(a.value)?a.value:[]);setClasses(c.status==='fulfilled'&&Array.isArray(c.value)?c.value:[]);setTargets(t.status==='fulfilled'&&Array.isArray(t.value)?t.value:[]);setLevels(l.status==='fulfilled'&&Array.isArray(l.value)?l.value:[])})},[]);
  async function linkEvent(id:string){if(!id){setRoster([]);setForm(v=>({...v,event_id:''}));return}const r=await fetch('/api/attendance/'+id);const e=await r.json();if(!r.ok)throw new Error(e.error);setRoster(e.attendance_records||[]);setSelectedLevel(e.level_id||classes.find(c=>c.id===e.class_id)?.level_id||'');setForm(v=>({...v,event_id:id,agenda_id:e.agenda_id||'',class_id:e.class_id||'',journal_date:e.event_date,activity_type_id:e.activity_type_id||'',title:v.title||e.title,journal_kind:e.audience==='KELOMPOK'&&v.journal_kind==='PENGKAJIAN'?'PENGKAJIAN':e.audience==='CABERAWIT'?(v.journal_kind.startsWith('CABERAWIT')?v.journal_kind:'CABERAWIT_CLASS'):e.audience==='MUDA_MUDI'?(v.journal_kind.startsWith('MUDA_MUDI')?v.journal_kind:'MUDA_MUDI_CLASS'):e.audience}));}
  useEffect(()=>{const q=new URLSearchParams(window.location.search);const requestedKind=q.get('kind');if(kinds.some(([k])=>k===requestedKind))setForm(v=>({...v,journal_kind:requestedKind!}));const id=q.get('journal_id');if(id){void fetch('/api/journals/'+id).then(async r=>{const j=await r.json();if(!r.ok)throw new Error(j.error);setJournalId(id);setRevision(j.revision??0);setState(j.state||'DRAFT');setOriginalState(j.state||'DRAFT');setHistory(j.journal_revisions||[]);if(j.event_id)await linkEvent(j.event_id);setForm(v=>({...v,...Object.fromEntries(Object.keys(v).map(k=>[k,j[k]??v[k as keyof typeof v]])),journal_date:String(j.journal_date??v.journal_date).slice(0,10),target_id:j.assessment?.class_assessment?.target_id||'',progress_note:j.assessment?.class_assessment?.observation||'',meeting_type:normalizeMeetingType(j.assessment?.meeting_type,j.journal_kind)}));setMaterials(j.assessment?.materials?.length?j.assessment.materials.map((m:any)=>({...m,presenter:m.presenter||'',status:m.status||'BELUM',note:m.note||''})):[{topic:'',page:'',presenter:'',status:'BELUM',note:''}]);setStudy({presenter:j.assessment?.presenter||'',presenter_id:j.assessment?.presenter_id||'',implementation:j.assessment?.implementation||'',documentation:j.assessment?.documentation||'',purpose:j.assessment?.purpose||'',evaluation:j.assessment?.evaluation||'',theme:j.assessment?.theme||''});setGovernance({proposal:j.assessment?.proposal??'',pic:j.assessment?.pic||'',deadline:j.assessment?.deadline||'',execution:j.assessment?.execution||''});setMeetingMinutes(Boolean(j.assessment?.meeting_minutes));setExistingAssessment(j.assessment||{});setAdditionalPresenters(Array.isArray(j.assessment?.presenters)?j.assessment.presenters.map((p:unknown)=>typeof p==='string'?p:JSON.stringify(p)).join('\n'):'');setPresentersEdited(false);setProgress((j.journal_progress||[]).map((p:any)=>({member_id:p.member_id||p.participant_key,target_id:p.target_id||'',progress_value:p.progress_value===null?'':String(p.progress_value),progress_note:p.progress_note||'',follow_up:p.follow_up||''})))}).catch(e=>setError(e.message));return}const event=q.get('event_id');if(event)void linkEvent(event).catch(e=>setError(e.message));const agenda=q.get('agenda_id');if(agenda)void fetch('/api/agenda/'+agenda).then(async r=>{const g=await r.json();if(!r.ok)throw Error(g.error);if(!g.attendance_enabled){setForm(v=>({...v,agenda_id:agenda,event_id:'',journal_date:jakartaDate(new Date(g.starts_at)),title:g.title,activity_type_id:g.activity_type_id||'',class_id:g.class_id||'',journal_kind:g.audience==='KELOMPOK'&&v.journal_kind==='PENGKAJIAN'?'PENGKAJIAN':g.audience==='CABERAWIT'?'CABERAWIT_CLASS':g.audience==='MUDA_MUDI'?'MUDA_MUDI_CLASS':g.audience}));return null}return fetch('/api/attendance',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({agenda_id:agenda})})}).then(async r=>{if(!r)return;const e=await r.json();if(!r.ok)throw new Error(e.error);await linkEvent(e.id)}).catch(e=>setError(e.message))},[]);

  useEffect(()=>{fetch('/api/members').then(r=>r.json()).then(v=>setPeople(Array.isArray(v)?v:[])).catch(()=>{})},[]);
  const isLearningKind=form.journal_kind.startsWith('CABERAWIT')||form.journal_kind.startsWith('MUDA_MUDI');
  const effectiveLevel=selectedLevel||classes.find(c=>c.id===form.class_id)?.level_id||'';
  const cabClasses=useMemo(()=>classes.filter(c=>c.audience===(form.journal_kind.startsWith('MUDA_MUDI')?'MUDA_MUDI':'CABERAWIT')&&(!effectiveLevel||!c.level_id||c.level_id===effectiveLevel)),[classes,form.journal_kind,effectiveLevel]);
  const currentAudience=form.journal_kind==='IBU_IBU'?'IBU_IBU':form.journal_kind==='PENGURUS'?'PENGURUS':form.journal_kind.startsWith('CABERAWIT')?'CABERAWIT':form.journal_kind.startsWith('MUDA_MUDI')?'MUDA_MUDI':'KELOMPOK';
  const currentActivities=activities.filter(a=>a.audience===currentAudience);
  // Date-scoped request also retrieves historical meetings beyond the default 1,000-row REST limit.
  useEffect(()=>{
    const controller=new AbortController();
    setEvents([]);setEventsError('');
    if(!form.journal_date)return()=>controller.abort();
    fetch('/api/attendance?'+new URLSearchParams({from:form.journal_date,to:form.journal_date,audience:currentAudience}),{signal:controller.signal,cache:'no-store'})
      .then(async r=>{const json=await r.json();if(!r.ok)throw Error(json.error||'Presensi gagal dimuat.');return json;})
      .then(json=>{if(!controller.signal.aborted)setEvents(Array.isArray(json)?json:[]);})
      .catch(e=>{if(!controller.signal.aborted)setEventsError(e instanceof Error?e.message:'Presensi belum tersedia.');});
    return()=>controller.abort();
  },[form.journal_date,currentAudience]);
  const journalMatchInput={
    journal_kind:form.journal_kind,journal_date:form.journal_date,
    class_id:form.class_id||null,agenda_id:form.agenda_id||null,activity_type_id:form.activity_type_id||null
  };
  const dayMatches=matchingJournalEvents(journalMatchInput,events);
  const suggestedEventId=uniqueJournalEvent(journalMatchInput,events);
  // Auto-select only when exactly one matching session exists, never when ambiguous.
  useEffect(()=>{
    if(journalId||form.event_id||!suggestedEventId)return;
    setForm(v=>v.event_id?v:{...v,event_id:suggestedEventId});
  },[journalId,form.event_id,suggestedEventId]);
  const isMeetingJournal=form.journal_kind!=='PENGKAJIAN'&&(form.journal_kind==='PENGURUS'||meetingMinutes||/musyawarah|rapat|notulen/i.test([form.title,activities.find(a=>a.id===form.activity_type_id)?.name].filter(Boolean).join(' ')));
  const targetOptions=targets.filter(t=>(!effectiveLevel||!t.level_id||t.level_id===effectiveLevel)&&
    (!form.class_id||!t.class_id||t.class_id===form.class_id)&&
    (!t.target_month||t.target_month.slice(0,7)===form.journal_date.slice(0,7)));
  const targetMatches=(t:TargetRow)=>!targetFilter||[t.title,t.source_metadata?.subject,t.source_metadata?.aspect]
    .some(v=>String(v||'').toLowerCase().includes(targetFilter.toLowerCase()));
  const eligible=roster.filter(r=>r.status==='H');

  async function save(e:FormEvent){
    e.preventDefault();setSaving(true);setError('');
    if(journalId&&(state==='ARCHIVED'||originalState==='ARCHIVED'&&state==='DRAFT')){try{const r=await fetch('/api/journals/'+journalId,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({state_only:true,state,revision})});const j=await r.json();if(!r.ok)throw Error(j.error);location.href=form.journal_kind==='PENGURUS'?'/notulensi?month='+form.journal_date.slice(0,7):'/jurnal'}catch(e){setError(e instanceof Error?e.message:'Perubahan status gagal.');setSaving(false)}return}
    if(isLearningKind&&form.journal_kind.endsWith('_CLASS')&&(!effectiveLevel||!form.class_id)){setError('Pilih jenjang dan kelas terlebih dahulu agar jurnal sesuai dengan peserta dan target.');setSaving(false);return}
    if(form.journal_kind.endsWith('_INDIVIDUAL')&&!form.event_id){setError('Jurnal individu harus terhubung pertemuan presensi agar peserta dan target valid.');setSaving(false);return}
    if(isMeetingJournal&&!governance.proposal.trim()&&!form.summary.trim()&&!form.decisions.trim()&&!form.notes.trim()){setError('Isi usulan, ringkasan, keputusan, atau catatan musyawarah.');setSaving(false);return}
    if(form.journal_kind==='PENGKAJIAN'){try{studyDuration(form.started_at,form.ended_at);if(!study.presenter.trim()||!study.implementation.trim()||!materials.some(m=>m.topic.trim()))throw Error('Pemateri, pelaksanaan, dan materi wajib diisi.')}catch(e){setError(e instanceof Error?e.message:'Data pengkajian tidak valid.');setSaving(false);return}}
    let prepared;try{prepared=prepareJournalPayloadProgress(form.journal_kind,progress,roster)}catch(e){setError(e instanceof Error?e.message:'Penilaian tidak valid.');setSaving(false);return}
    const body={
      journal_kind:form.journal_kind,journal_date:form.journal_date,title:form.title,
      activity_type_id:form.activity_type_id||null,class_id:form.class_id||null,member_id:form.member_id||null,
      person_in_charge:form.person_in_charge||null,started_at:form.started_at||null,ended_at:form.ended_at||null,material:form.material||null,summary:form.summary||null,
      result:form.result||null,achievement:form.achievement||null,obstacles:form.obstacles||null,improvement_plan:form.improvement_plan||null,
      decisions:form.decisions||null,follow_up:form.follow_up||null,notes:form.notes||null,
      event_id:form.event_id||null,agenda_id:form.agenda_id||null,state,revision,
      assessment:{...existingAssessment,...study,...(presentersEdited?{presenters:additionalPresenters.split(/\r?\n/).map(v=>v.trim()).filter(Boolean)}:{}),materials:materials.filter(x=>x.topic||x.page||x.presenter||x.note||x.status&&x.status!=='BELUM'),meeting_minutes:isMeetingJournal,...(form.journal_kind==='PENGURUS'?{meeting_type:form.meeting_type}:{}),...(form.journal_kind.endsWith('_CLASS')?{class_assessment:{...(typeof existingAssessment.class_assessment==='object'&&existingAssessment.class_assessment!==null?existingAssessment.class_assessment:{}),target_id:form.target_id||null,target_title:targetOptions.find(t=>t.id===form.target_id)?.title||null,level_id:effectiveLevel||null,achievement:form.achievement,observation:form.progress_note,obstacles:form.obstacles,improvement_plan:form.improvement_plan,follow_up:form.follow_up}}:{}),...governance},
      progress:prepared.map(p=>({...p,assessment:{materials:materials.filter(x=>x.topic||x.page)}}))

    };
    try{const r=await fetch(journalId?'/api/journals/'+journalId:'/api/journals',{method:journalId?'PATCH':'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    const j=await r.json();
    if(!r.ok){setError(r.status===409?'Konflik revisi: jurnal telah diubah orang lain. Muat ulang sebelum menyimpan.':j.error||'Gagal menyimpan jurnal.');setSaving(false);return}
    if(!journalId&&j?.id){window.location.href='/jurnal/buat?journal_id='+j.id+'&saved=1';return}window.location.href=form.journal_kind==='PENGURUS'?'/notulensi?month='+form.journal_date.slice(0,7)+'&type='+encodeURIComponent(form.meeting_type):'/jurnal';}catch(e){setError(e instanceof Error?e.message:'Gagal menyimpan jurnal.');setSaving(false)}
  }

  const set=(k:string,v:string)=>setForm(x=>({...x,[k]:v}));
  const selectKind=(kind:string)=>{setError('');setSelectedLevel('');setRoster([]);setProgress([]);setForm(v=>({...v,journal_kind:kind,activity_type_id:'',class_id:'',event_id:'',agenda_id:'',member_id:'',target_id:'',progress_note:''}));setMeetingMinutes(false)};
  const isEditable=(scopedWrite??writeScopesForRole(role)).includes(currentAudience as Audience);


  return <>
    <div className="pageHeader journalFormHeader"><div><a className="journalBack" href={form.journal_kind==='PENGURUS'?'/notulensi':journalId?'/jurnal/riwayat':'/jurnal'}>← Kembali</a><h1>{form.journal_kind==='PENGURUS'?'Edit Notulensi':journalId?'Edit Jurnal':'Tambah Jurnal'}</h1></div></div>
    {form.journal_kind!=='PENGURUS'&&<nav className="journalSubnav" aria-label="Navigasi jurnal"><a href="/jurnal">Dashboard</a><a href="/jurnal/tulis">Tulis Jurnal</a><a href="/jurnal/buat" className="journalNavActive">Formulir Lengkap</a><a href="/jurnal/riwayat">Riwayat Jurnal</a></nav>}
    <section className="card journalKindPicker"><div className="journalKindNumber">01</div><div className="journalKindContent"><h2>Jenis jurnal</h2><label>Jenis jurnal<select className="select" aria-label="Pilih jenis jurnal" value={form.journal_kind} onChange={e=>selectKind(e.target.value)} disabled={!!journalId}>{kinds.filter(([v])=>(scopedWrite??writeScopesForRole(role)).includes((v==='PENGKAJIAN'?'KELOMPOK':v.startsWith('CABERAWIT')?'CABERAWIT':v.startsWith('MUDA_MUDI')?'MUDA_MUDI':v) as Audience)).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></div></section>
    <form className="card section journalEntryForm" onSubmit={save}><div className="journalFormStep"><span>02</span><div><h2>Identitas kegiatan</h2><p>Isi sesuai pertemuan yang tercatat.</p></div></div>
      <div className="formGrid">
        <label>Status dokumen<select className="select" value={state} onChange={e=>setState(e.target.value)}><option value="DRAFT">Draf</option><option value="COMPLETED">Selesai</option>{role==='ADMIN'&&<option value="ARCHIVED">Arsip</option>}</select></label><label>Pertemuan terkait {form.journal_kind.endsWith('_INDIVIDUAL')?'(wajib)':'(otomatis jika cocok)'}<select className="select" value={form.event_id} required={form.journal_kind.endsWith('_INDIVIDUAL')} onChange={e=>void linkEvent(e.target.value).catch(e=>setError(e.message))}><option value="">Tanpa pertemuan / pilih presensi</option>{events.filter(e=>e.event_date===form.journal_date&&e.state!=='CANCELLED'&&e.audience===currentAudience&&(scopedWrite??writeScopesForRole(role)).includes(e.audience as Audience)&&(!effectiveLevel||!e.level_id||e.level_id===effectiveLevel)).map(e=><option key={e.id} value={e.id}>{e.event_date} · {e.title}</option>)}</select>
          {form.event_id&&<small>Presensi terhubung untuk rekap dan ekspor Excel.</small>}
          {!form.event_id&&dayMatches.length>1&&<small>Beberapa presensi cocok. Pilih pertemuan secara manual agar tidak tertukar.</small>}
          {eventsError&&<small role="alert">Gagal memuat pilihan presensi: {eventsError}</small>}</label>
        <label>Tanggal<input className="input" type="date" value={form.journal_date} onChange={e=>{setForm(v=>({...v,journal_date:e.target.value,event_id:'',agenda_id:''}));setRoster([]);}} required/></label>
        <label>Judul<input className="input" value={form.title} onChange={e=>set('title',e.target.value)} required/></label>
        <label>Jenis kegiatan<select className="select" value={form.activity_type_id} onChange={e=>{setForm(v=>({...v,activity_type_id:e.target.value,event_id:'',agenda_id:''}));setRoster([]);}}><option value="">Pilih</option>{currentActivities.map(a=><option value={a.id} key={a.id}>{a.name}</option>)}</select></label>

        {isLearningKind&&<><label>Jenjang<select className="select" value={effectiveLevel} required={form.journal_kind.endsWith('_CLASS')} onChange={e=>{setSelectedLevel(e.target.value);setForm(v=>({...v,class_id:'',event_id:'',agenda_id:'',target_id:''}));setRoster([]);setProgress([])}}><option value="">Pilih jenjang</option>{levels.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label><label>Kelas<select className="select" value={form.class_id} required={form.journal_kind.endsWith('_CLASS')} onChange={e=>{setForm(v=>({...v,class_id:e.target.value,event_id:'',agenda_id:'',target_id:''}));setRoster([]);setProgress([])}}><option value="">Pilih kelas</option>{cabClasses.map(c=><option value={c.id} key={c.id}>{c.name}{!c.level_id?' · belum dipetakan jenjang':''}</option>)}</select></label></>}

        <div className="journalSectionHeading span2"><span>03</span><div><h2>Waktu dan petugas</h2><p>Waktu, penanggung jawab, dan pemateri.</p></div></div>
        <label>Jam mulai<input className="input" type="time" value={form.started_at} onChange={e=>set('started_at',e.target.value)}/></label>
        <label>Jam selesai<input className="input" type="time" value={form.ended_at} onChange={e=>set('ended_at',e.target.value)}/></label>

        <label>Penanggung jawab kegiatan<input className="input" value={form.person_in_charge} onChange={e=>set('person_in_charge',e.target.value)}/></label>
        {form.journal_kind!=='PENGKAJIAN'&&<label>Pemateri<input className="input" value={study.presenter} onChange={e=>setStudy(v=>({...v,presenter:e.target.value}))}/></label>}
        <label>Pemateri tambahan<textarea className="textarea" value={additionalPresenters} placeholder="Satu nama per baris" onChange={e=>{setAdditionalPresenters(e.target.value);setPresentersEdited(true)}}/></label>
        <div className="journalSectionHeading span2"><span>04</span><div><h2>Tema dan pelaksanaan</h2><p>Informasi kegiatan yang tercetak di laporan.</p></div></div>
        <label>Tema<input className="input" value={study.theme} onChange={e=>setStudy(v=>({...v,theme:e.target.value}))}/></label>
        <label>Tujuan<textarea className="textarea" value={study.purpose} onChange={e=>setStudy(v=>({...v,purpose:e.target.value}))}/></label>
        {form.journal_kind!=='PENGKAJIAN'&&<><label>Pelaksanaan<textarea className="textarea" value={study.implementation} onChange={e=>setStudy(v=>({...v,implementation:e.target.value}))}/></label><label>Dokumentasi (tautan)<input className="input" inputMode="url" value={study.documentation} onChange={e=>setStudy(v=>({...v,documentation:e.target.value}))}/></label></>}
        <label>Evaluasi<textarea className="textarea" value={study.evaluation} onChange={e=>setStudy(v=>({...v,evaluation:e.target.value}))}/></label>
        {form.journal_kind==='PENGURUS'&&<><label>Jenis musyawarah<select className="select" value={form.meeting_type} onChange={e=>set('meeting_type',e.target.value)}>{meetingTypes.map(t=><option key={t} value={t}>{t}</option>)}</select></label></>}
        {form.journal_kind==='PENGKAJIAN'&&<><label>Durasi<input className="input" readOnly value={(()=>{try{return studyDuration(form.started_at,form.ended_at)+' menit'}catch{return '—'}})()}/></label><label>Pemateri<select className="select" value={study.presenter_id} onChange={e=>setStudy(v=>({...v,presenter_id:e.target.value,presenter:people.find(p=>p.id===e.target.value)?.name||''}))}><option value="">Pemateri eksternal</option>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>{!study.presenter_id&&<label>Nama pemateri<input className="input" required value={study.presenter} onChange={e=>setStudy(v=>({...v,presenter:e.target.value}))}/></label>}<label>Pelaksanaan<input className="input" required value={study.implementation} onChange={e=>setStudy(v=>({...v,implementation:e.target.value}))}/></label><label className="span2">Dokumentasi (tautan)<input className="input" type="url" value={study.documentation} onChange={e=>setStudy(v=>({...v,documentation:e.target.value}))}/></label></>}        <div className="journalSectionHeading span2"><span>05</span><div><h2>Materi, ringkasan dan hasil</h2><p>Isi pokok jurnal dan hasil kegiatan dalam urutan laporan.</p></div></div>
        <label className="span2">Materi<textarea className="textarea" value={form.material} onChange={e=>set('material',e.target.value)}/></label>
        <label className="span2">Ringkasan<textarea className="textarea" value={form.summary} onChange={e=>set('summary',e.target.value)}/></label>
        <label>Hasil<textarea className="textarea" value={form.result} onChange={e=>set('result',e.target.value)}/></label><label>Capaian<textarea className="textarea" value={form.achievement} onChange={e=>set('achievement',e.target.value)}/></label>
        {form.journal_kind.endsWith('_CLASS')&&<><label className="span2">Target pembelajaran<input aria-label="Cari target pembelajaran" className="input" placeholder="Cari materi, pelajaran, atau aspek" value={targetFilter} onChange={e=>setTargetFilter(e.target.value)}/><select className="select" value={form.target_id} onChange={e=>set('target_id',e.target.value)}><option value="">Tanpa target khusus</option>{targetOptions.filter(t=>targetMatches(t)||t.id===form.target_id).map(t=><option key={t.id} value={t.id}>{t.source_metadata?.subject?t.source_metadata.subject+' · ':''}{t.title}{t.levels?.name?' · '+t.levels.name:''}</option>)}</select></label><label className="span2">Hasil observasi pembelajaran<textarea className="textarea" value={form.progress_note} onChange={e=>set('progress_note',e.target.value)} placeholder="Perkembangan belajar, penguasaan materi atau catatan kelas"/></label></>}
        <label>Kendala<textarea className="textarea" value={form.obstacles} onChange={e=>set('obstacles',e.target.value)}/></label>
        <label>Tindak lanjut<textarea className="textarea" value={form.follow_up} onChange={e=>set('follow_up',e.target.value)}/></label><label>Rencana perbaikan<textarea className="textarea" value={form.improvement_plan} onChange={e=>set('improvement_plan',e.target.value)}/></label>{!isMeetingJournal&&<label>Catatan<textarea className="textarea" value={form.notes} onChange={e=>set('notes',e.target.value)}/></label>}
        {isMeetingJournal&&<div className="journalSectionHeading span2"><span>06</span><div><h2>Usulan dan keputusan</h2><p>Hasil musyawarah dan penanggung jawab tindak lanjut.</p></div></div>}
        {isMeetingJournal&&<><label className="span2">Usulan<textarea className="textarea" rows={3} value={governance.proposal} onChange={e=>setGovernance(v=>({...v,proposal:e.target.value}))}/></label><label className="span2">Keputusan<textarea className="textarea" rows={3} value={form.decisions} onChange={e=>set('decisions',e.target.value)}/></label><label className="span2">Catatan<textarea className="textarea" rows={3} value={form.notes} onChange={e=>set('notes',e.target.value)}/></label><label>PIC keputusan<input className="input" value={governance.pic} onChange={e=>setGovernance(v=>({...v,pic:e.target.value}))}/></label><label>Tenggat<input className="input" type="date" value={governance.deadline} onChange={e=>setGovernance(v=>({...v,deadline:e.target.value}))}/></label><label className="span2">Pelaksanaan keputusan<textarea className="textarea" value={governance.execution} onChange={e=>setGovernance(v=>({...v,execution:e.target.value}))}/></label></>}
        {!isMeetingJournal&&<div className="journalSectionHeading span2"><span>06</span><div><h2>Rincian dan penilaian</h2><p>Materi per topik dan perkembangan peserta bila diperlukan.</p></div></div>}
        {!isMeetingJournal&&<div className="span2"><div className="cardHead"><div><h2>Rincian materi</h2></div><button type="button" className="btn secondary" onClick={()=>setMaterials(v=>[...v,{topic:'',page:'',presenter:'',status:'BELUM',note:''}])}>+ Materi</button></div>{materials.map((m,i)=><div className="row materialRow" key={i}><label>Topik<input className="input" placeholder="Nama materi" value={m.topic} onChange={e=>setMaterials(v=>v.map((x,k)=>k===i?{...x,topic:e.target.value}:x))}/></label><label>Halaman<input className="input" placeholder="Halaman terakhir" value={m.page} onChange={e=>setMaterials(v=>v.map((x,k)=>k===i?{...x,page:e.target.value}:x))}/></label><label>Pemateri<input className="input" placeholder="Pemateri" value={m.presenter} onChange={e=>setMaterials(v=>v.map((x,k)=>k===i?{...x,presenter:e.target.value}:x))}/></label><label>Status<select aria-label="Status materi" className="select" value={m.status} onChange={e=>setMaterials(v=>v.map((x,k)=>k===i?{...x,status:e.target.value}:x))}><option value="BELUM">Belum</option><option value="SEBAGIAN">Sebagian</option><option value="TUNTAS">Tuntas</option></select></label><label>Catatan<input aria-label="Catatan materi" className="input" placeholder="Catatan materi" value={m.note} onChange={e=>setMaterials(v=>v.map((x,k)=>k===i?{...x,note:e.target.value}:x))}/></label>{materials.length>1&&<button type="button" className="smallAction" onClick={()=>setMaterials(v=>v.filter((_,k)=>k!==i))}>Hapus</button>}</div>)}</div>}
        {form.journal_kind.endsWith('_INDIVIDUAL')&&<div className="span2"><h2>Penilaian peserta</h2><label>Cari target untuk penilaian<input aria-label="Cari target individu" className="input" placeholder="Misal: hafalan, doa, akhlak, Tilawaty" value={targetFilter} onChange={e=>setTargetFilter(e.target.value)}/></label>{!form.event_id&&<div className="notice">Tautkan pertemuan untuk memuat peserta.</div>}<div className="chips">{eligible.map(r=><button key={r.participant_key||r.member_id} type="button" className="btn ghost" onClick={()=>setProgress(v=>[...v,{member_id:r.participant_key||r.member_id,target_id:'',progress_value:'',progress_note:'',follow_up:''}])}>+ {r.member_name_snapshot}</button>)}</div>{progress.map((p,i)=><div className="card section" key={i}><strong>{roster.find(r=>(r.participant_key||r.member_id)===p.member_id)?.member_name_snapshot||p.member_id}</strong>{!eligible.some(r=>(r.participant_key||r.member_id)===p.member_id)&&<div className="notice error">Peserta tidak Hadir; penilaian ini tidak akan disimpan.</div>}<select className="select" value={p.target_id} onChange={e=>setProgress(v=>v.map((x,k)=>k===i?{...x,target_id:e.target.value}:x))}><option value="">Tanpa target khusus</option>{targetOptions.filter(t=>(!t.level_id||t.level_id===roster.find(r=>(r.participant_key||r.member_id)===p.member_id)?.level_id_snapshot)&&(targetMatches(t)||t.id===p.target_id)).map(t=><option key={t.id} value={t.id}>{t.source_metadata?.subject?t.source_metadata.subject+' · ':''}{t.title}</option>)}</select><input aria-label="Nilai progres" className="input" type="number" min="0" max="100" placeholder="Belum dinilai" value={p.progress_value} onChange={e=>setProgress(v=>v.map((x,k)=>k===i?{...x,progress_value:e.target.value}:x))}/><textarea aria-label="Catatan progres" className="textarea" placeholder="Catatan progres" value={p.progress_note} onChange={e=>setProgress(v=>v.map((x,k)=>k===i?{...x,progress_note:e.target.value}:x))}/><textarea aria-label="Tindak lanjut peserta" className="textarea" placeholder="Tindak lanjut peserta" value={p.follow_up} onChange={e=>setProgress(v=>v.map((x,k)=>k===i?{...x,follow_up:e.target.value}:x))}/><button type="button" onClick={()=>setProgress(v=>v.filter((_,k)=>k!==i))}>Hapus penilaian</button></div>)}</div>}
        
      </div>
      {!!history.length&&<details className="section"><summary>Riwayat revisi</summary>{history.map((h:any)=><div key={h.id}>Revisi {h.snapshot?.revision} · {h.created_at} · {h.actor_name||'Petugas'}</div>)}</details>}
      {error&&<div className="notice error section">{error}</div>}
      {!isEditable&&<div className="notice error section">Role ini tidak memiliki izin menyimpan jurnal jenis ini.</div>}
      <div className="journalSavedActions">{journalId&&<a className="btn ghost" href={'/jurnal/hasil/'+encodeURIComponent(journalId)}>Pratinjau versi tersimpan</a>}{journalId&&(['xlsx','pdf','docx'] as const).map(format=><a key={format} className="btn ghost" href={'/api/journals/'+encodeURIComponent(journalId)+'/export?format='+format}>Unduh versi tersimpan ({format==='xlsx'?'Excel':format==='docx'?'Word':'PDF'})</a>)}</div><div className="formActions journalSaveBar"><a className="btn ghost" href={journalId?'/jurnal/riwayat':'/jurnal'}>Kembali</a><button className="btn" disabled={saving||!isEditable}>{saving?'Menyimpan…':'Simpan Jurnal'}</button></div>
    </form>
    {journalId&&<JournalAttachments journalId={journalId} readOnly={state==='ARCHIVED'}/>} 
    {journalId&&form.journal_kind==='PENGURUS'&&state!=='ARCHIVED'&&<details className="card section"><summary>Tindak lanjut keputusan (opsional)</summary><MeetingDecisions journalId={journalId}/></details>}
  </>;
}
