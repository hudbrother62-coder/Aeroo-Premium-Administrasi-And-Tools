'use client';

import {useEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {BarChart3,CalendarDays,ChevronDown,ChevronLeft,ChevronRight,Download,RefreshCw,Search,Users} from 'lucide-react';
import AttendanceMeetingNavigator,{meetingDate,meetingTime,meetingStatus,monthTitle} from '@/components/AttendanceMeetingNavigator';
import {calendarMeetings,participantCounts,countsMatch,type MeetingMeta} from '@/lib/attendance-meeting-navigation';
import AttendanceTrendChart from '@/components/AttendanceTrendChart';
import {monthsEnding,mergeRecapMonths,attendanceShares,type CombinedRecap} from '@/lib/attendance-trends';
import '@/app/presensi/recap-analytics.css';
import {jakartaDate} from '@/lib/domain';
import {audienceLabels,readScopesForRole,type Audience,type Role} from '@/lib/access';

type ClassRow={id:string;name:string;audience:string;level_id?:string|null};
type Status='H'|'I'|'A'|null;
type Participant={id:string;name:string;class_name:string;level_name:string;status:Status;notes:string};
type Meeting={id:string;title:string;date:string;audience:string;class_name:string;total:number;summary:{H:number;I:number;A:number;pending:number}};
type Recap=CombinedRecap;
const statusLabel=(s:Status)=>s==='H'?'Hadir':s==='I'?'Izin':s==='A'?'Alpa':'Belum dicatat';
const statusClass=(s:Status)=>s==='H'?'hadir':s==='I'?'izin':s==='A'?'alfa':'pending';
const dayLabel=(date:string)=>new Date(date+'T12:00:00').toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'});
const presenceRate=(h:number,i:number,a:number):number|null=>{const wajib=h+i+a;return wajib?Number((100*h/wajib).toFixed(2)):null;};
const formattedRate=(rate:number|null)=>rate===null?'—':rate.toLocaleString('id-ID',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
type Detail='overall'|'meetings'|'individual';

export default function AttendanceRecap({embedded=false,focusEventId='',individualOnly=false}:{embedded?:boolean;focusEventId?:string;individualOnly?:boolean}){
 const [month,setMonth]=useState(jakartaDate().slice(0,7));
 const [span,setSpan]=useState<1|3|6>(1);
 const [audience,setAudience]=useState('');
 const [classId,setClassId]=useState('');
 const [classes,setClasses]=useState<ClassRow[]>([]);
 const [readable,setReadable]=useState<Audience[]>([]);
 const [data,setData]=useState<Recap|null>(null);
 const [error,setError]=useState('');
 const [filterError,setFilterError]=useState('');
 const [reload,setReload]=useState(0);
 const [loading,setLoading]=useState(true);
 const [detail,setDetail]=useState<Detail>(individualOnly?'individual':'overall');
 const [meetingId,setMeetingId]=useState(focusEventId);
 const [search,setSearch]=useState('');
 const [statusFilter,setStatusFilter]=useState('all');
 const [participants,setParticipants]=useState<Participant[]>([]);
 const [participantsLoading,setParticipantsLoading]=useState(false);
 const [participantsError,setParticipantsError]=useState('');
 const [exporting,setExporting]=useState(false);
 const [metadata,setMetadata]=useState<MeetingMeta[]>([]);
 const [metadataLoading,setMetadataLoading]=useState(false);
 const [metadataError,setMetadataError]=useState('');
 const [calendarMonth,setCalendarMonth]=useState(month);
 const [calendarDate,setCalendarDate]=useState('');
 const [meetingView,setMeetingView]=useState<'calendar'|'list'>('calendar');
 const [canEditMeeting,setCanEditMeeting]=useState(false);
 const [participantsReady,setParticipantsReady]=useState(false);
 const detailRef=useRef<HTMLElement|null>(null);
 const [successfulMonths,setSuccessfulMonths]=useState<string[]>([]);
 const activeMonths=useMemo(()=>monthsEnding(month,span),[month,span]);
 const meetings=data?.meetings||[];
 const calendarRows=useMemo(()=>calendarMeetings(data?.meetings||[],metadata,jakartaDate(),successfulMonths),[data,metadata,successfulMonths]);
 const meeting=calendarRows.find(m=>m.id===meetingId)||null;
 const selectionIndex=calendarRows.findIndex(m=>m.id===meetingId);
 const detailCounts=participantCounts(participants);
 const detailMismatch=participantsReady&&!!meeting?.included&&(!countsMatch(detailCounts,meeting.summary)||participants.length!==meeting.total);
 function openMeeting(id:string){if(id===meetingId)return;setParticipantsReady(false);setParticipants([]);setParticipantsLoading(true);setSearch('');setStatusFilter('all');setCanEditMeeting(false);setMeetingId(id)}
 function closeMeeting(){setMeetingId('');setParticipantsReady(false);setSearch('');setStatusFilter('all')}
 function openNavigator(){setDetail('meetings');closeMeeting();requestAnimationFrame(()=>document.querySelector('.meetingNavigator')?.scrollIntoView({block:'start'}))}
 function changeMonth(value:string){setMonth(value);setCalendarMonth(value);setCalendarDate('');closeMeeting()}
 useEffect(()=>{if(!meetingId||detail!=='meetings'||!participantsReady)return;const frame=requestAnimationFrame(()=>detailRef.current?.scrollIntoView({block:'start',behavior:'instant'}));return()=>cancelAnimationFrame(frame)},[meetingId,detail,participantsReady]);


 useEffect(()=>{if(focusEventId){setMeetingId(focusEventId);setDetail('meetings');const q=new URLSearchParams(window.location.search);const selectedMonth=q.get('month');if(selectedMonth&&/^\d{4}-(0[1-9]|1[0-2])$/.test(selectedMonth)){setMonth(selectedMonth);setCalendarMonth(selectedMonth)}const selectedSpan=Number(q.get('span'));if(selectedSpan===1||selectedSpan===3||selectedSpan===6)setSpan(selectedSpan);const selectedAudience=q.get('audience');if(selectedAudience&&selectedAudience in audienceLabels)setAudience(selectedAudience);const cls=q.get('class_id');if(cls)setClassId(cls);}},[focusEventId]);
 useEffect(()=>{let live=true;
  Promise.all([fetch('/api/classes'),fetch('/api/auth/me')]).then(async results=>{
    if(results.some(r=>!r.ok))throw Error('Gagal memuat filter.');
    const [c,u]=await Promise.all(results.map(r=>r.json()));
    if(!live)return;
    setClasses(Array.isArray(c)?c:[]);
    const access=(Array.isArray(u.read_scopes)?u.read_scopes:readScopesForRole((u.role||'VIEWER') as Role)) as Audience[];setReadable(access);if(access.length===1)setAudience(access[0]);
  }).catch(()=>{if(live)setFilterError('Pilihan kelas belum dapat dimuat. Rekap tetap dapat dibuka.');});
  return()=>{live=false};
 },[]);

 useEffect(()=>{
   const controller=new AbortController();let live=true;
   setLoading(true);setError('');setData(null);setParticipants([]);setParticipantsReady(false);setSuccessfulMonths([]);
   const activeMonths=monthsEnding(month,span);
   const fetchMonth=async(m:string)=>{
     const params=new URLSearchParams({month:m});
     if(audience)params.set('audience',audience);
     if(audience==='CABERAWIT'&&classId)params.set('class_id',classId);
     // Only attendance records within the selected month are read.
     const response=await fetch('/api/attendance/recap?'+params.toString(),{signal:controller.signal,cache:'no-store'});
     const json=await response.json();
     if(!response.ok)throw Error(json.error||'Rekap bulan '+m+' gagal dimuat.');
     if(!json||json.month!==m||!json.summary||!Array.isArray(json.meetings)||!Array.isArray(json.individuals))
       throw Error('Format rekap '+m+' tidak valid.');
     return json as Recap;
   };
   // Limit heavy monthly queries to two at a time on the shared database.
   const loadMonths=async()=>{const results:PromiseSettledResult<Recap>[]=[];for(let i=0;i<activeMonths.length&&!controller.signal.aborted;i+=2){results.push(...await Promise.allSettled(activeMonths.slice(i,i+2).map(fetchMonth)));}return results;};
   loadMonths().then(results=>{
     if(!live)return;
     const successful=results.filter((r):r is PromiseFulfilledResult<Recap>=>r.status==='fulfilled').map(r=>r.value);
     if(successful.length){
       setData(mergeRecapMonths(successful));setSuccessfulMonths(successful.map(v=>v.month));
       if(successful.length!==activeMonths.length){
         const failed=results.flatMap((r,i)=>r.status==='rejected'?[activeMonths[i]]:[]);
         setError('Rekap sementara: data '+failed.join(', ')+' belum berhasil dimuat. Tekan Muat ulang untuk melengkapi periode.');
       }
     }else{
       const failure=results.find((r):r is PromiseRejectedResult=>r.status==='rejected');
       setError(failure?.reason instanceof Error?failure.reason.message:'Rekap tidak dapat dimuat. Coba lagi.');
       setData(null);
     }
   })
     .catch(e=>{if(live){setError(e instanceof Error?e.message:'Rekap gagal dimuat.');setData(null)}})
     .finally(()=>{if(live)setLoading(false)});
   return()=>{live=false;controller.abort()};
 },[month,span,audience,classId,reload]);
 useEffect(()=>{
   if(detail!=='meetings'||!data){setMetadata([]);setMetadataError('');setMetadataLoading(false);return;}
   let live=true;const controller=new AbortController();setMetadata([]);setMetadataError('');setMetadataLoading(true);
   const q=new URLSearchParams({from:activeMonths[0],to:activeMonths.at(-1)!});
   if(audience)q.set('audience',audience);if(audience==='CABERAWIT'&&classId)q.set('class_id',classId);
   fetch('/api/attendance/recap/meetings?'+q,{signal:controller.signal,cache:'no-store'}).then(async r=>{const j=await r.json();if(!r.ok||!Array.isArray(j))throw Error(j.error||'Daftar pertemuan belum lengkap.');return j})
    .then(j=>{if(live)setMetadata(j)}).catch(e=>{if(live)setMetadataError(e.message)}).finally(()=>{if(live)setMetadataLoading(false)});
   return()=>{live=false;controller.abort()};
 },[detail,data,activeMonths,audience,classId,reload]);
 useEffect(()=>{
   if(detail!=='meetings'||!meetingId||!meeting){setParticipants([]);setParticipantsReady(false);setParticipantsError('');setParticipantsLoading(false);setCanEditMeeting(false);return;}
   let live=true;const controller=new AbortController();
   setParticipants([]);setParticipantsReady(false);setParticipantsError('');setParticipantsLoading(true);setCanEditMeeting(false);
   const params=new URLSearchParams({month:meeting.date.slice(0,7),event_id:meetingId});
   if(audience)params.set('audience',audience);if(audience==='CABERAWIT'&&classId)params.set('class_id',classId);
   fetch('/api/attendance/recap?'+params.toString(),{signal:controller.signal,cache:'no-store'})
     .then(async r=>{const j=await r.json();if(!r.ok||!Array.isArray(j.participants))throw Error(j.error||'Rincian peserta gagal dimuat.');return j;})
     .then(j=>{if(live){setParticipants(j.participants);setParticipantsReady(true);setCanEditMeeting(j.can_edit===true)}})
     .catch(e=>{if(live)setParticipantsError(e.message);})
     .finally(()=>{if(live)setParticipantsLoading(false);});
   return()=>{live=false;controller.abort()};
 },[detail,meetingId,meeting?.date,audience,classId,data,reload]);
 const availableClasses=classes.filter(c=>c.audience==='CABERAWIT');
 const people=useMemo(()=>(data?.individuals||[]).filter(p=>p.name.toLocaleLowerCase('id-ID').includes(search.toLocaleLowerCase('id-ID'))||p.class_name.toLocaleLowerCase('id-ID').includes(search.toLocaleLowerCase('id-ID'))),[data,search]);
 const visibleParticipants=participants.filter(p=>(statusFilter==='all'||(p.status||'pending')===statusFilter)&&p.name.toLocaleLowerCase('id-ID').includes(search.toLocaleLowerCase('id-ID')));
 const totalMarked=(data?.summary.H||0)+(data?.summary.I||0)+(data?.summary.A||0);
 const overallRate=presenceRate(data?.summary.H||0,data?.summary.I||0,data?.summary.A||0);
 const shares=attendanceShares(data?.summary.H||0,data?.summary.I||0,data?.summary.A||0);
 const statuses=[{id:'H',label:'Hadir',value:data?.summary.H||0,percentage:shares?.[0]},{id:'I',label:'Izin',value:data?.summary.I||0,percentage:shares?.[1]},{id:'A',label:'Alpa',value:data?.summary.A||0,percentage:shares?.[2]},{id:'pending',label:'Belum dicatat',value:data?.summary.pending||0,percentage:null}];
 async function exportExcel(){
   if(detail==='individual'){
     setExporting(true);
     try{
       const params=new URLSearchParams({month,span:String(span)});
       if(audience)params.set('audience',audience);
       if(audience==='CABERAWIT'&&classId)params.set('class_id',classId);
       const res=await fetch('/api/attendance/recap/export?'+params.toString(),{cache:'no-store'});
       if(!res.ok){const result=await res.json();throw Error(result.error||'Ekspor gagal.');}
       const url=URL.createObjectURL(await res.blob());
       const a=document.createElement('a');
       a.href=url;a.download='simpul-rekap-individu-'+month+'-'+span+'bulan.xlsx';
       document.body.appendChild(a);a.click();a.remove();
       setTimeout(()=>URL.revokeObjectURL(url),1000);
     }catch(e){setError(e instanceof Error?e.message:'Ekspor gagal.');}
     finally{setExporting(false);}
     return;
   }
   setExporting(true);
   try{
   const XLSX=await import('xlsx');
   const {downloadStyledTable}=await import('@/lib/styled-table-workbook');
   const scoped=detail==='meetings'&&meeting?detailCounts:data?.summary;
   const h=scoped?.H||0,i=scoped?.I||0,a=scoped?.A||0,pending=scoped?.pending||0;
   const rows=detail==='meetings'&&meeting
     ?participants.map(p=>({Tanggal:meeting.date,Pertemuan:meeting.title,Nama:p.name,Kelas:p.class_name,Status:statusLabel(p.status),Keterangan:p.notes}))
     :meetings.map(m=>({Tanggal:m.date,Pertemuan:m.title,Lingkup:audienceLabels[m.audience as Audience]||m.audience,Kelas:m.class_name,Peserta:m.total,Hadir:m.summary.H,Izin:m.summary.I,Alpa:m.summary.A,'Belum dicatat':m.summary.pending,'Wajib hadir':m.summary.H+m.summary.I+m.summary.A,'Kehadiran (%)':presenceRate(m.summary.H,m.summary.I,m.summary.A)??'—'}));
   const wb=XLSX.utils.book_new();
   const summary=XLSX.utils.aoa_to_sheet([
     ['Indikator','Nilai'],
     ['Laporan','SIMPUL — RINGKASAN PRESENSI'],
     ['Periode',month],['Rentang',span+' bulan'],...(detail==='meetings'&&meeting?[['Pertemuan',meeting.title],['Tanggal',meeting.date],['Jumlah peserta',participants.length],['Masuk rekap periode',meeting.included?'Ya':'Tidak']]:[]),
     ['Kategori',audience?audienceLabels[audience as Audience]||audience:'Keseluruhan'],
     ['Hadir',h],['Izin',i],['Alpa',a],['Belum dicatat',pending],
     ['Wajib hadir (H+I+A)',h+i+a],
     ['Persentase kehadiran (%)',presenceRate(h,i,a)??'—'],
     ['Catatan','Status mengikuti rekap SIMPUL. Sesi historis Kelompok yang sudah dicatat menggunakan aturan Alpa efektif.']
   ]);
   summary['!cols']=[{wch:34},{wch:76}];
   XLSX.utils.book_append_sheet(wb,summary,'Ringkasan');
   const ws=XLSX.utils.json_to_sheet(rows.length?rows:[{Keterangan:'Tidak ada data untuk filter ini'}]);
   if(!(detail==='meetings'&&meeting)&&rows.length){
     XLSX.utils.sheet_add_aoa(ws,[['TOTAL','','','',h+i+a+pending,h,i,a,pending,h+i+a,presenceRate(h,i,a)??'—']],{origin:-1});
   }
   XLSX.utils.book_append_sheet(wb,ws,'Rekap Presensi');
   await downloadStyledTable(wb,'rekap-presensi-'+month+'-'+span+'bulan.xlsx');
   }catch(e){setError(e instanceof Error?e.message:'Ekspor gagal.');}finally{setExporting(false);}
 }
 return <div className="attendanceRecap">
   {!embedded&&<div className="pageHeader"><h1>Rekap Presensi</h1></div>}
   <div className="attendancePanelHead attendanceRecapHead"><div><h2>Analisis Presensi</h2></div><div className="row"><button type="button" className="btn ghost" onClick={()=>setReload(v=>v+1)} disabled={loading}><RefreshCw size={16}/> Muat ulang</button><button type="button" className="btn ghost" onClick={()=>void exportExcel()} disabled={!data||loading||exporting||(detail==='meetings'&&!!meeting&& (!participantsReady||participantsLoading||!!participantsError||detailMismatch))}><Download size={16}/> {exporting?'Mengekspor…':'Ekspor Excel'}</button></div></div>
   <section className="attendanceFilters attendanceRecapFilters attendancePeriodFilters">
    <label>Bulan<select className="select" aria-label="Bulan rekap" value={month} onChange={e=>changeMonth(e.target.value)}>{Array.from(new Set([month,...Array.from({length:192},(_,i)=>{const now=jakartaDate().slice(0,7);return new Date(Date.UTC(Number(now.slice(0,4)),Number(now.slice(5))-1-i+12,1)).toISOString().slice(0,7)})])).sort().reverse().map(m=><option key={m} value={m}>{monthTitle(m)}</option>)}</select></label>
    <label>Rentang<select className="select" aria-label="Rentang rekap" value={span} onChange={e=>{setSpan(Number(e.target.value) as 1|3|6);setCalendarMonth(month);setCalendarDate('');closeMeeting();}}>
      <option value={1}>1 bulan</option><option value={3}>3 bulan</option><option value={6}>6 bulan</option>
    </select></label>
    <label>Kategori<select className="select" value={audience} onChange={e=>{setAudience(e.target.value);setClassId('');setCalendarDate('');closeMeeting();}}>
      <option value="">Keseluruhan</option>{readable.map(a=><option key={a} value={a}>{audienceLabels[a]}</option>)}
    </select></label>
    {audience==='CABERAWIT'&&<label>Kelas<select className="select" value={classId} onChange={e=>{setClassId(e.target.value);setCalendarDate('');closeMeeting();}}>
      <option value="">Semua kelas</option>{availableClasses.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
    </select></label>}
   </section>
   {filterError&&<div className="notice" role="status">{filterError}</div>}
   {error&&<div className="notice error" role="alert">{error} <button className="smallAction" type="button" disabled={loading} onClick={()=>setReload(v=>v+1)}>Coba lagi</button></div>}
   {loading?<div className="card"><div className="skeleton" style={{height:160}}/></div>:!data?<div className="attendanceEmpty card" role="status"><strong>Rekap belum berhasil dimuat</strong><span>Data presensi aman. Periksa koneksi atau coba bulan lain.</span><button type="button" className="btn secondary" onClick={()=>setReload(v=>v+1)}>Muat ulang rekap</button></div>:<>
   {!individualOnly&&<nav className="attendanceDetailTabs" aria-label="Tingkat detail rekap">
    <button type="button" className={detail==='overall'?'active':''} onClick={()=>setDetail('overall')}><BarChart3 size={16}/> Keseluruhan</button>
    <button type="button" className={detail==='meetings'?'active':''} onClick={openNavigator}><CalendarDays size={16}/> Per pertemuan</button>
    <button type="button" className={detail==='individual'?'active':''} onClick={()=>setDetail('individual')}><Users size={16}/> Per peserta</button>
   </nav>}
   {!individualOnly&&detail==='overall'&&<div className="attendanceKpiGrid">
     <div className="attendanceKpi"><span>Total pertemuan</span><strong>{data?.summary.meetings||0}</strong><small>Dalam filter yang dipilih</small></div>
     <div className="attendanceKpi"><span>Wajib hadir (H+I+A)</span><strong>{totalMarked}</strong><small>Hadir + Izin + Alpa</small></div>
     <div className="attendanceKpi"><span>Persentase hadir</span><strong>{formattedRate(overallRate)}</strong><small>Hadir ÷ wajib hadir × 100%</small></div>
     <div className="attendanceKpi"><span>Jumlah hadir</span><strong>{data?.summary.H||0}</strong><small>Akumulasi seluruh pertemuan</small></div>
     <div className="attendanceKpi"><span>Belum diisi</span><strong>{data?.summary.pending||0}</strong><small>Tidak otomatis dianggap Alpa</small></div>
   </div>}
   {detail==='overall'&&!individualOnly&&<div className="attendanceOverviewGrid">
     <section className="attendancePanel"><div className="attendancePanelHead"><div><h2>Komposisi Presensi</h2><p>Perbandingan status pada seluruh pertemuan terpilih.</p></div></div>
       <div className="attendanceStackedTrack" aria-label="Komposisi status absensi">{statuses.map(s=><div key={s.id} className={'attendanceStack '+s.id} style={{width:s.id==='pending'?'0%':String(s.percentage??0)+'%'}} title={s.label+': '+s.value}/>)}</div>
       <div className="attendanceStatusBars">{statuses.map(s=><div className="attendanceStatusBar" key={s.id}><span><i className={'attendanceStatusDot '+s.id}/>{s.label}</span><div className="attendanceBarTrack"><div className={'attendanceBarFill '+s.id} style={{width:s.id==='pending'?String(s.value/Math.max(totalMarked+s.value,1)*100)+'%':String(s.percentage??0)+'%'}}/></div><strong>{s.value} {s.percentage!=null?<small className="attendanceStatusPercent">({s.percentage.toFixed(1)}%)</small>:null}</strong></div>)}</div>
     </section>
     <section className="attendancePanel"><div className="attendancePanelHead"><div><h2>Ringkasan periode</h2><p>Indikator untuk membaca kelengkapan pencatatan.</p></div></div><div className="attendanceOverviewNumbers"><div><span>Peserta tercatat</span><strong>{data?.individuals.length||0}</strong></div><div><span>Catatan terisi</span><strong>{totalMarked}</strong></div><div><span>Total catatan</span><strong>{totalMarked+(data?.summary.pending||0)}</strong></div></div><button className="btn secondary attendanceFullButton" type="button" onClick={openNavigator}>Lihat pertemuan <ChevronDown size={15}/></button></section>
   </div>}
   {span>1&&detail==='overall'&&!individualOnly&&<AttendanceTrendChart points={data.trend} title="Tren kehadiran per bulan"/>}
   {detail==='meetings'&&!individualOnly&&(!meetingId||!meeting?<AttendanceMeetingNavigator meetings={calendarRows} months={activeMonths} month={calendarMonth} setMonth={setCalendarMonth} date={calendarDate} setDate={setCalendarDate} view={meetingView} setView={setMeetingView} onOpen={openMeeting} loading={metadataLoading} error={metadataError||(meetingId&&!metadataLoading?'Pertemuan tidak tersedia pada filter ini.':'')} retry={()=>setReload(v=>v+1)}/>:<section className="attendancePanel meetingDetail" ref={detailRef} aria-label="Detail rekap pertemuan">
     <div className="meetingDetailNav"><button type="button" className="btn ghost" onClick={()=>{closeMeeting();requestAnimationFrame(()=>document.querySelector('.meetingNavigator')?.scrollIntoView({block:'start'}))}}><ChevronLeft size={16}/> Kembali ke {meetingView==='calendar'?'kalender':'daftar'}</button><div><button type="button" aria-label="Pertemuan lebih baru" title="Pertemuan lebih baru" disabled={selectionIndex<=0} onClick={()=>openMeeting(calendarRows[selectionIndex-1].id)}><ChevronLeft size={19}/></button><span>{selectionIndex+1}/{calendarRows.length}</span><button type="button" aria-label="Pertemuan lebih lama" title="Pertemuan lebih lama" disabled={selectionIndex<0||selectionIndex>=calendarRows.length-1} onClick={()=>openMeeting(calendarRows[selectionIndex+1].id)}><ChevronRight size={19}/></button></div></div>
     <header className="meetingDetailHeader"><div><span className="attendanceEyebrow">{meetingDate(meeting.date)} · {meetingTime(meeting.time)}</span><h2>{meeting.title}</h2><p>{[audienceLabels[meeting.audience as Audience]||meeting.audience,meeting.class_name,meeting.level_name].filter(Boolean).join(' · ')}</p></div>{canEditMeeting&&meeting.state!=='CANCELLED'&&<Link className="btn secondary" href={'/presensi/buat?event_id='+encodeURIComponent(meeting.id)}>Edit presensi</Link>}</header>
     {!meeting.included&&<p className="meetingNote">{meetingStatus(meeting)} · Pertemuan ini tidak dihitung dalam ringkasan berjalan periode ini.</p>}
     {participantsReady&&<><div className="meetingDetailMetrics" aria-label="Hitungan pertemuan">{[{label:'Peserta',value:participants.length},{label:'Hadir',value:detailCounts.H,tone:'hadir'},{label:'Izin',value:detailCounts.I,tone:'izin'},{label:'Alpa',value:detailCounts.A,tone:'alfa'},{label:'Belum dicatat',value:detailCounts.pending,tone:'pending'},{label:'Kehadiran',value:formattedRate(presenceRate(detailCounts.H,detailCounts.I,detailCounts.A))}].map(x=><div key={x.label} data-stat={x.label}><span>{x.label}</span><strong className={x.tone||''}>{x.value}</strong></div>)}</div>{!participants.length&&<p className="meetingNote">Daftar peserta belum dicatat. Persentase belum tersedia.</p>}{detailMismatch&&<p role="alert" className="notice error">Rincian berubah sejak ringkasan dimuat. Muat ulang agar jumlah kembali cocok sebelum mengekspor.</p>}<p className="meetingMethod">Persentase H ÷ (H + I + A). {meeting.audience==='KELOMPOK'&&'Rekap historis Kelompok mengikuti aturan Alpa efektif yang sudah berlaku; data asli tidak diubah.'}</p></>}
     <div className="attendanceDetailFilters meetingParticipantFilters"><label className="attendanceSearch"><Search size={16}/><input className="input" type="search" aria-label="Cari peserta pertemuan" placeholder="Cari nama peserta" value={search} onChange={e=>setSearch(e.target.value)}/></label><select className="select" aria-label="Filter status" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">Semua status</option><option value="H">Hadir</option><option value="I">Izin</option><option value="A">Alpa</option><option value="pending">Belum dicatat</option></select></div>
     {participantsLoading&&<p role="status" className="meetingLoading">Memuat peserta…</p>}{participantsError&&<div className="notice error" role="alert">{participantsError}</div>}
     {participantsReady&&!participantsError&&<><p className="meetingParticipantCount">{visibleParticipants.length} dari {participants.length} peserta</p><div className="meetingParticipantTableWrap"><table className="table meetingParticipantTable"><thead><tr><th>Nama / kelas</th><th>Status</th><th>Keterangan</th></tr></thead><tbody>{visibleParticipants.map(p=><tr key={p.id}><td><strong>{p.name}</strong>{(p.class_name||p.level_name)&&<small>{[p.class_name,p.level_name].filter(Boolean).join(' · ')}</small>}</td><td><span className={'attendanceStatusChip '+statusClass(p.status)}>{statusLabel(p.status)}</span></td><td data-empty={!p.notes}>{p.notes||'—'}</td></tr>)}{!visibleParticipants.length&&<tr><td colSpan={3}>Tidak ada peserta sesuai filter.</td></tr>}</tbody></table></div></>}
   </section>)}
   {(detail==='individual'||individualOnly)&&<section className="attendancePanel">
    <div className="attendancePanelHead"><div><h2>Daftar Rekap Individu</h2>
      <p>Setiap orang tampil satu kali. Pilih Lihat Detail untuk seluruh kewajiban pertemuan, status, catatan, dan grafik bulanan.</p>
    </div></div>
    <label className="attendanceSearch attendancePeopleSearch"><Search size={16}/>
      <input type="search" className="input" placeholder="Cari nama atau kelas" value={search} onChange={e=>setSearch(e.target.value)}/>
    </label>
    <div className="tableWrap"><table className="table attendanceIndividualsTable meetingResponsiveTable">
      <thead><tr><th>Nama peserta</th><th>Kelas</th><th>Hadir</th><th>Izin</th><th>Alpa</th><th>Belum</th><th>Kehadiran</th><th>Detail</th></tr></thead>
      <tbody>{people.map(p=>{
        const params=new URLSearchParams({month,span:String(span)});
        if(audience)params.set('audience',audience);
        if(audience==='CABERAWIT'&&classId)params.set('class_id',classId);
        return <tr key={p.id}><td data-label="Nama"><strong>{p.name}</strong></td><td data-label="Kelas">{p.class_name||'—'}</td>
          <td data-label="Hadir">{p.H}</td><td data-label="Izin">{p.I}</td><td data-label="Alpa">{p.A}</td><td data-label="Belum">{p.pending}</td>
          <td data-label="Kehadiran">{p.percentage===null?'Belum dicatat':p.percentage+'%'}</td>
          <td data-label="Detail"><Link className="btn ghost attendancePersonDetailLink"
            href={'/presensi/individu/'+encodeURIComponent(p.id)+'?'+params.toString()}>
            Lihat Detail <ChevronDown size={15}/></Link></td>
        </tr>;
      })}
      {!people.length&&<tr><td colSpan={8}>Belum ada peserta dalam filter ini.</td></tr>}
      </tbody>
    </table></div>
   </section>}
   </>}
 </div>;
}
