'use client';
import {CalendarDays,ChevronLeft,ChevronRight,List,ArrowRight} from 'lucide-react';
import {monthCalendar,type CalendarMeeting} from '@/lib/attendance-meeting-navigation';
import {audienceLabels,type Audience} from '@/lib/access';
const dateFormat=new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const monthFormat=new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric',timeZone:'UTC'});
export const meetingDate=(date:string)=>{const d=new Date(String(date).slice(0,10)+'T12:00:00Z');return Number.isNaN(d.getTime())?'Tanggal belum dicatat':dateFormat.format(d)};
export const monthTitle=(month:string)=>{const d=new Date(String(month).slice(0,7)+'-01T00:00:00Z');return Number.isNaN(d.getTime())?'Bulan belum dicatat':monthFormat.format(d)};
export const meetingTime=(v?:string|null)=>v&&/^\d{2}:\d{2}/.test(v)?v.slice(0,5).replace(':','.')+' WIB':'Jam belum dicatat';
export const meetingStatus=(m:CalendarMeeting)=>m.included?'Tercatat':m.scheduled?'Terjadwal':'Belum dicatat';
export default function AttendanceMeetingNavigator({meetings,months,month,setMonth,date,setDate,view,setView,onOpen,loading,error,retry}:{meetings:CalendarMeeting[];months:string[];month:string;setMonth:(s:string)=>void;date:string;setDate:(s:string)=>void;view:'calendar'|'list';setView:(s:'calendar'|'list')=>void;onOpen:(id:string)=>void;loading:boolean;error:string;retry:()=>void}){
 const active=months.includes(month)?month:months.at(-1)||month;
 const days=monthCalendar(active);
 const byDate=new Map<string,CalendarMeeting[]>();
 meetings.forEach(m=>byDate.set(m.date,[...(byDate.get(m.date)||[]),m]));
 const selected=date&&date.startsWith(active)?date:'';
 const shown=view==='list'?meetings:selected?byDate.get(selected)||[]:meetings.filter(m=>m.date.startsWith(active));
 const index=months.indexOf(active);
 function pick(d:string){setDate(d);const events=byDate.get(d)||[];if(events.length===1)onOpen(events[0].id);}
 function move(delta:number){if(months[index+delta]){setMonth(months[index+delta]);setDate('')}}
 return <section className="attendancePanel meetingNavigator" aria-label="Navigasi pertemuan">
   <div className="meetingNavigatorHead"><div><h2>Pertemuan</h2><p>{meetings.filter(m=>m.included).length} masuk rekap · {meetings.filter(m=>!m.included).length} belum masuk rekap</p></div><div className="meetingViewSwitch" aria-label="Tampilan pertemuan"><button type="button" aria-pressed={view==='calendar'} onClick={()=>setView('calendar')}><CalendarDays size={15}/> Kalender</button><button type="button" aria-pressed={view==='list'} onClick={()=>setView('list')}><List size={15}/> Daftar</button></div></div>
   {error&&<div className="notice error" role="alert">{error} <button className="smallAction" onClick={retry}>Coba lagi</button></div>}
   {loading&&<p className="meetingLoading" role="status">Memuat daftar pertemuan…</p>}
   <div className={view==='calendar'?'meetingNavigatorGrid':'meetingNavigatorGrid meetingListOnly'}>
    {view==='calendar'&&<div className="meetingCalendarPane">
      <div className="meetingCalendarHead"><button type="button" aria-label="Bulan kalender sebelumnya" disabled={index<=0} onClick={()=>move(-1)}><ChevronLeft size={19}/></button><strong>{monthTitle(active)}</strong><button type="button" aria-label="Bulan kalender berikutnya" disabled={index<0||index>=months.length-1} onClick={()=>move(1)}><ChevronRight size={19}/></button></div>
      <div className="meetingCalendarGrid">{['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(d=><span key={d} className="meetingWeekday">{d}</span>)}{days.map((d,i)=>{
       if(!d)return <span key={'blank'+i}/>;
       const events=byDate.get(d)||[],recorded=events.some(x=>x.included);
       return <button key={d} type="button" className={'meetingCalendarDay'+(events.length?' hasMeeting':'')+(recorded?' recorded':'')+(selected===d?' selected':'')} aria-label={meetingDate(d)+', '+events.length+' pertemuan'} aria-pressed={selected===d} disabled={!events.length} onClick={()=>pick(d)}><strong>{Number(d.slice(-2))}</strong>{events.length>0&&<small>{events.length}</small>}</button>
      })}</div>
      <div className="meetingCalendarLegend"><span><i/> Tercatat</span><span><i/> Belum dicatat / terjadwal</span><small>Angka kecil = jumlah pertemuan</small></div>
    </div>}
    <div className="meetingListPane">
       <div className="meetingListHead"><div><h3>{view==='list'?'Daftar seluruh periode':selected?meetingDate(selected):'Pertemuan '+monthTitle(active)}</h3><small>{shown.length} pertemuan</small></div>{view==='calendar'&&selected&&<button type="button" className="smallAction" onClick={()=>setDate('')}>Semua tanggal</button>}</div>
       <div className="meetingListRows">{shown.map(m=><button type="button" key={m.id} className="meetingListRow" aria-label={'Buka rekap '+m.title+', '+meetingDate(m.date)} onClick={()=>onOpen(m.id)}>
          <span className="meetingListDate"><strong>{Number(m.date.slice(-2))}</strong><small>{monthTitle(m.date.slice(0,7)).split(' ')[0].slice(0,3)}</small></span><span className="meetingListText"><strong>{m.title}</strong><small>{[audienceLabels[m.audience as Audience]||m.audience,m.class_name,m.level_name].filter(Boolean).join(' · ')}</small>{m.included?<small>{m.total} peserta · {m.summary.H} H · {m.summary.I} I · {m.summary.A} A · {m.summary.pending} belum</small>:<small>{meetingStatus(m)} · belum masuk ringkasan periode</small>}</span><ArrowRight size={16}/>
       </button>)}</div>{!shown.length&&!loading&&<p className="meetingEmpty">Tidak ada pertemuan pada pilihan ini.</p>}
    </div>
   </div>
 </section>;
}
