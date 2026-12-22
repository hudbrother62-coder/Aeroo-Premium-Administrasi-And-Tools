import {studyDuration} from './rebuild';
type Row=Record<string, any>;
const obj=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
const relation=(v:unknown)=>obj(Array.isArray(v)?v[0]:v);
export function journalReportFields(j:Row):[string,unknown][] {
  const a=obj(j.assessment),c=obj(a.class_assessment);
  const membership=relation(j.classes), event=relation(j.attendance_events), kind=String(j.journal_kind||'');
  const meeting=kind==='PENGURUS'||a.meeting_minutes===true, study=kind==='PENGKAJIAN', learning=/^(CABERAWIT|MUDA_MUDI)/.test(kind), classReport=kind.endsWith('_CLASS');
  const has=(v:unknown)=>v!=null&&(typeof v!=='string'||v.trim()!=='');
  const explicit=a.duration??a.duration_minutes;
  let duration:unknown=typeof explicit==='object'&&explicit!==null?(obj(explicit).minutes??obj(explicit).value??JSON.stringify(explicit)):explicit;
  if(typeof duration==='number')duration=duration+' menit';
  if(duration==null&&study)try{duration=studyDuration(j.started_at,j.ended_at)+' menit';}catch{}
  const relevant:Record<string,boolean>={
    'Jenis musyawarah':meeting,'Usulan':meeting,'PIC keputusan':meeting,'Tenggat':meeting,'Pelaksanaan keputusan':meeting,
    'Durasi':study,'Pemateri':!meeting,'Penanggung jawab kegiatan':true,
    'Tema':true,'Tujuan':true,'Jenjang':learning,'Kelas':learning,
    'Individu':kind.endsWith('_INDIVIDUAL'),'Target pembelajaran':classReport,'Hasil observasi pembelajaran':classReport,
    'Pelaksanaan':true,'Evaluasi':true,'Dokumentasi (tautan)':true,'Materi':true,
  };
  const fields:[string,unknown][]=[
    ['Jenis jurnal',j.journal_kind],['Status dokumen',j.state],['Pertemuan terkait',relation(j.attendance_events).title||j.event_id],
    ['Agenda terkait',relation(j.agenda).title||j.agenda_id],['Tanggal',j.journal_date],['Judul',j.title],
    ['Jenis kegiatan',relation(j.activity_types).name||j.activity_type_id],['Jenjang',c.level_name||relation(event.levels).name||relation(membership.levels).name||c.level_id],
    ['Kelas',membership.name||j.class_id],['Individu',relation(j.members).name||j.member_id],
    ['Jam mulai',j.started_at?.slice(0,5)],['Jam selesai',j.ended_at?.slice(0,5)],
    ['Penanggung jawab kegiatan',j.person_in_charge],['Pemateri',a.presenter],['Pemateri tambahan',Array.isArray(a.presenters)?a.presenters.join('\n'):null],
    ['Tema',a.theme],['Tujuan',a.purpose],['Pelaksanaan',a.implementation],['Evaluasi',a.evaluation],
    ['Dokumentasi (tautan)',a.documentation],['Jenis musyawarah',a.meeting_type],['Durasi',duration],
    ['Materi',j.material],['Ringkasan',j.summary],['Hasil',j.result],['Capaian',j.achievement??c.achievement],
    ['Target pembelajaran',c.target_title||c.target_id],['Hasil observasi pembelajaran',c.observation],
    ['Kendala',j.obstacles??c.obstacles],['Tindak lanjut',j.follow_up??c.follow_up],['Rencana perbaikan',j.improvement_plan??c.improvement_plan],
    ['Usulan',a.proposal],['PIC keputusan',a.pic],['Tenggat',a.deadline],['Pelaksanaan keputusan',a.execution],
    ['Keputusan',j.decisions],['Catatan',j.notes],
  ];
  for(const [i,x] of (Array.isArray(a.materials)?a.materials:[]).entries()){
    const m=obj(x),n=i+1;
    fields.push(['Materi '+n+' — Topik',m.topic],['Materi '+n+' — Halaman',m.page],['Materi '+n+' — Pemateri',m.presenter],['Materi '+n+' — Status',m.status],['Materi '+n+' — Catatan',m.note]);
  }
  for(const [i,x] of (Array.isArray(j.journal_progress)?j.journal_progress:[]).entries()){
    const p=obj(x),n=i+1;
    fields.push(['Penilaian '+n+' — Peserta',p.member_name_snapshot||relation(p.members).name||p.member_id||p.participant_key],
      ['Penilaian '+n+' — Target',relation(p.learning_targets).title||p.target_id],['Penilaian '+n+' — Nilai',p.progress_value],
      ['Penilaian '+n+' — Catatan',p.progress_note],['Penilaian '+n+' — Tindak lanjut',p.follow_up]);
  }
  if(has(a.source_original_date))fields.push(['Tanggal sumber arsip (otomatis)',a.source_original_date]);
  if(has(a.source_text))fields.push(['Transkripsi arsip asli (otomatis)',a.source_text]);
  if(typeof a.source_url==='string'&&a.source_url.startsWith('https://docs.google.com/document/'))fields.push(['Referensi sumber arsip (otomatis)',a.source_url]);
  return fields.filter(([k,v])=>relevant[k]!==false||has(v)).map(([k,v]):[string,unknown]=>[k,has(v)?v:'—']);
}
export const journalReportSelect='id,event_id,agenda_id,class_id,member_id,activity_type_id,title,journal_date,journal_kind,state,started_at,ended_at,person_in_charge,material,summary,result,achievement,improvement_plan,decisions,notes,obstacles,follow_up,assessment,attendance_events(title,levels(name)),agenda(title),classes(name,levels(name)),activity_types(name),members(name),journal_progress(participant_key,member_id,member_name_snapshot,target_id,progress_value,progress_note,follow_up,learning_targets(title))';
