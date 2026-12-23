'use client';

import Link from 'next/link';
import Image from 'next/image';
import {useEffect,useState,type ReactNode} from 'react';
import {Activity,ArrowRight,BarChart3,BookOpen,CalendarDays,CheckCircle2,ChevronRight,ClipboardCheck,Clock3,Download,FileText,Eye,GraduationCap,LogIn,RefreshCw,Target,Users,AlertCircle} from 'lucide-react';
import {dashboardAttendanceRates,type DashboardAnalytics,type DashboardBucket,type DashboardGroup} from '@/lib/dashboard-analytics';
import './dashboard.css';
import {useSimpulSession} from '@/components/AppShell';

type Task={id:string;title:string;journal_id?:string};
type TaskFeed={todayEvents:Task[];unfinishedAttendance:Task[];draftJournals:Task[];overdueDecisions:Task[]};
type Dashboard=DashboardAnalytics&{
  role?:string;todayEvents?:Task[];unfinishedAttendance?:Task[];draftJournals?:Task[];
  overdueDecisions?:Task[];completeness?:{members:number;attendance:number;journals:number;followups:number;imports:number};
};
const number=new Intl.NumberFormat('id-ID');
function pct(value:number|null|undefined){return value==null?'—':number.format(value)+'%';}
function chartLine(bucket:DashboardBucket[],color='var(--sim-blue)'){
  const left=50,right=640,top=20,bottom=170;
  const point=(index:number,value:number)=>({x:left+(bucket.length===1?0:index/(bucket.length-1))*(right-left),y:bottom-(value/100)*(bottom-top)});
  const segments:string[]=[];let segment='';
  bucket.forEach((item,index)=>{
    if(item.percentage===null){if(segment)segments.push(segment);segment='';return;}
    const pos=point(index,item.percentage);
    segment+=(segment?' L ':'M ')+pos.x.toFixed(1)+' '+pos.y.toFixed(1);
  });
  if(segment)segments.push(segment);
  return <div className="simLineWrap">
    <svg className="simLine" viewBox="0 0 690 230" role="img" aria-label="Grafik tren persentase kehadiran berdasarkan periode">
      {[0,25,50,75,100].map(t=>{
        const y=bottom-t/100*(bottom-top);
        return <g key={t}><line x1={left} x2={right+7} y1={y} y2={y} stroke="currentColor" opacity=".12" strokeDasharray={t===0?'0':'4 6'}/><text x={left-10} y={y+4} textAnchor="end" className="simAxisText">{t}%</text></g>;
      })}
      {segments.map((path,i)=><path key={i} d={path} fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>)}
      {bucket.map((item,i)=>item.percentage===null?null:<circle key={i} cx={point(i,item.percentage).x} cy={point(i,item.percentage).y} r="5.5" stroke="var(--sim-panel)" strokeWidth="3" fill={color}><title>{item.label}: {pct(item.percentage)} ({item.present} hadir dari {item.total} tercatat)</title></circle>)}
      {bucket.map((item,i)=><text key={i} x={point(i,0).x} y="204" textAnchor="middle" className="simAxisText">{item.label}</text>)}
    </svg>
    {!bucket.some(b=>b.percentage!==null)&&<div className="simChartEmpty">Belum ada hasil presensi pada periode ini.</div>}
  </div>;
}
function HorizontalStats({items,mode}:{items:DashboardGroup[];mode:'attendance'|'count'|'progress'}){
  const list=items,max=Math.max(1,...list.map(x=>x.count));
  if(!list.length)return <p className="simMuted simEmptyMini">Belum ada data untuk ditampilkan.</p>;
  return <div className="simHorizontal">{list.map((x,i)=><div className="simHorizontalItem" key={x.id}>
    <div className="simHorizontalHead"><strong title={x.name}>{x.name}</strong><b>{mode==='count'?number.format(x.count):pct(x.percentage)}</b></div>
    <div className="simTrack"><span style={{width:(mode==='count'?(x.count/max*100):(x.percentage??0))+'%',background:['var(--sim-blue)','var(--sim-purple)','var(--sim-green)','var(--sim-amber)','var(--sim-sky)'][i%5]}}/></div>
    <small>{mode==='attendance'?(x.total?number.format(x.present)+' hadir dari '+number.format(x.total)+' tercatat':'Belum ada presensi'):(x.count===1?'1 anggota':number.format(x.count)+' anggota')}</small>
  </div>)}</div>;
}
function VerticalStats({items,format}:{items:Array<{label:string;value:number}>;format?:string}){
  const max=Math.max(1,...items.map(x=>x.value));
  if(!items.length)return <p className="simMuted simEmptyMini">Belum ada data.</p>;
  return <div className="simVerticalChart">{items.map((x,i)=><div className="simVerticalItem" key={i}>
    <div className="simVerticalValue">{number.format(x.value)}{format||''}</div>
    <div className="simVerticalTrack"><div className="simVerticalFill" style={{height:(x.value?Math.max(4,x.value/max*100):0)+'%'}}/></div>
    <span title={x.label}>{x.label}</span>
  </div>)}</div>;
}
function StatCard({href,icon,label,value,detail,tone}:{href:string;icon:ReactNode;label:string;value:string;detail:string;tone:string}){
  return <Link className={'simStat simStat-'+tone} href={href}><div className="simStatTop"><span className="simStatIcon">{icon}</span><ArrowRight size={17}/></div><span className="simStatLabel">{label}</span><strong className="simStatValue">{value}</strong><small>{detail}</small></Link>;
}
function ChartCard({title,subtitle,children,action}:{title:string;subtitle?:string;children:ReactNode;action?:ReactNode}){
  return <section className="simPanel"><div className="simPanelTitle"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{action}</div>{children}</section>;
}
function monthLabel(month:string){
  try{return new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-01T00:00:00Z'));}
  catch{return month;}
}
function periodName(month:string,span:number){
 if(span===1)return monthLabel(month);
 const y=Number(month.slice(0,4)),m=Number(month.slice(5,7));
 const first=new Date(Date.UTC(y,m-span,1)).toISOString().slice(0,7);
 return monthLabel(first)+' – '+monthLabel(month);
}
function MonthPicker({month,onChange}:{month:string;onChange:(value:string)=>void}){
  const year=Number(month.slice(0,4)),selected=Number(month.slice(5,7));
  const current=Number(new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'}).slice(0,4));
  const years=Array.from({length:Math.max(current,year)+1-Math.min(current-15,year)+1},(_,i)=>Math.max(current,year)+1-i);
  const set=(y:number,m:number)=>onChange(String(y)+'-'+String(m).padStart(2,'0'));
  return <div className="simMonthPicker"><label><span>Bulan</span><select className="simSelect" value={selected} onChange={e=>set(year,Number(e.target.value))} aria-label="Pilih bulan">{Array.from({length:12},(_,i)=><option key={i} value={i+1}>{new Intl.DateTimeFormat('id-ID',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2020,i,1)))}</option>)}</select></label><label><span>Tahun</span><select className="simSelect" value={year} onChange={e=>set(Number(e.target.value),selected)} aria-label="Pilih tahun">{years.map(y=><option key={y} value={y}>{y}</option>)}</select></label></div>;
}
function PublicSummary({totals,period}:{totals:Record<string,number>;period:string}){
  const known=totals.hadir+totals.izin+totals.alpa;
  const total=known+totals.belum;
  const percent=(value:number,denominator:number)=>denominator?new Intl.NumberFormat('id-ID',{maximumFractionDigits:1}).format(value/denominator*100)+'%':'—';
  const statuses=[{key:'hadir',label:'Hadir',tone:'green'},{key:'izin',label:'Izin',tone:'amber'},{key:'alpa',label:'Alpa',tone:'red'},{key:'belum',label:'Belum dicatat',tone:'neutral'}];
  return <>
    <section aria-label="Statistik presensi" className="publicStatGrid">
      <article className="publicStat publicStatMeeting"><span>Pertemuan</span><strong>{number.format(totals.pertemuan)}</strong><small>Kegiatan hingga hari ini (WIB)</small></article>
      {statuses.map(x=><article key={x.key} className={'publicStat publicStat-'+x.tone}><span><i/>{x.label}</span><strong>{number.format(totals[x.key])}</strong><small>{percent(totals[x.key],total)} dari catatan</small></article>)}
    </section>
    <div className="publicAnalysis">
      <section className="simPanel publicComposition"><div className="simPanelTitle"><div><h2>Komposisi presensi</h2><p>{period} · {number.format(total)} catatan peserta</p></div></div>
      {total>0?<><div className="publicStack" role="img" aria-label={statuses.map(x=>x.label+' '+percent(totals[x.key],total)).join(', ')}>{statuses.filter(x=>totals[x.key]>0).map(x=><span key={x.key} className={'publicSegment publicStat-'+x.tone} style={{width:totals[x.key]/total*100+'%'}}/>)}</div><dl className="publicLegend">{statuses.map(x=><div className={'publicStat-'+x.tone} key={x.key}><dt><i/>{x.label}</dt><dd>{number.format(totals[x.key])}</dd><dd>{percent(totals[x.key],total)}</dd></div>)}</dl></>:<p className="simMuted">Belum ada catatan pada periode ini.</p>}
      </section>
      <section className="simPanel publicCoverage"><div className="simPanelTitle"><div><h2>Tingkat kehadiran</h2><p>Dari status yang sudah dicatat</p></div></div><strong className="publicBigRate">{percent(totals.hadir,known)}</strong><div className="publicRateTrack"><span style={{width:(known?totals.hadir/known*100:0)+'%'}}/></div><p>{number.format(totals.hadir)} hadir dari {number.format(known)} status terisi.</p><div className="publicCoverageDivider"/><h3>Kelengkapan pencatatan</h3><strong>{percent(known,total)}</strong><p>{number.format(totals.belum)} catatan belum diisi; tidak dihitung sebagai Alpa.</p></section>
    </div>
    <p className="publicMethod">Kegiatan setelah hari ini (WIB) belum masuk ringkasan berjalan. Angka dihitung per catatan presensi, bukan jumlah orang unik. Persentase kehadiran = Hadir ÷ (Hadir + Izin + Alpa).</p>
  </>;
}
export default function Home(){
  const [data,setData]=useState<Dashboard|null>(null);
  const session=useSimpulSession();
  const loggedIn=Boolean(session&&session.role!=='VIEWER');
  const canOperate=loggedIn&&Boolean(session?.write_scopes?.length);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const [tasks,setTasks]=useState<TaskFeed|null>(null);
  const [tasksLoading,setTasksLoading]=useState(false);
  const [tasksError,setTasksError]=useState(false);
  const [level,setLevel]=useState('');
  const [month,setMonth]=useState(()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'}).slice(0,7));
  const [span,setSpan]=useState<1|3|6>(1);
  const [reload,setReload]=useState(0);
  const [publicTotals,setPublicTotals]=useState<Record<string,number>|null>(null);
  useEffect(()=>{
    let alive=true;
    const controller=new AbortController();
    async function load(){
      setLoading(true);setError('');setData(null);setPublicTotals(null);
      try{
        const signed=loggedIn;
        const q=new URLSearchParams({month,span:String(span)});
        if(signed&&level)q.set('level_id',level);
        const response=await fetch((signed?'/api/dashboard':'/api/public/recap')+'?'+q.toString(),{cache:'no-store',signal:controller.signal});
        const result=await response.json();
        if(!response.ok)throw new Error(result.error||'Ringkasan belum dapat dimuat.');
        if(!alive)return;
        if(signed)setData(result);else setPublicTotals(result);
      }catch(e){
        if(!alive)return;
        // Keep the last successful charts visible if a refresh times out.
        setError(e instanceof Error?e.message:'Gagal memuat ringkasan.');
      }finally{if(alive)setLoading(false);}
    }
    void load();
    return ()=>{alive=false;controller.abort();};
  },[month,span,level,reload,loggedIn]);
  useEffect(()=>{
    if(!loggedIn){setTasks(null);setTasksError(false);return;}
    let alive=true;
    const controller=new AbortController();
    setTasks(null);setTasksLoading(true);setTasksError(false);
    const q=level?'?level_id='+encodeURIComponent(level):'';
    void (async()=>{
      try{
        const response=await fetch('/api/dashboard/tasks'+q,{cache:'no-store',signal:controller.signal});
        if(!response.ok)throw new Error('Tindak lanjut sementara tidak tersedia.');
        const result=await response.json();
        if(alive)setTasks(result as TaskFeed);
      }catch{
        if(alive)setTasksError(true);
      }finally{if(alive)setTasksLoading(false);}
    })();
    return ()=>{alive=false;controller.abort();};
  },[loggedIn,level,reload]);
  const attendance=data?.attendance;
  const rates=attendance?dashboardAttendanceRates(attendance):null;
  const levelName=level?data?.levels?.find(x=>x.id===level)?.name||'Jenjang':'Semua Jenjang';
  const trend=data?.trend||[];
  const checklist=0;
  const hasActions=Boolean(tasks?.unfinishedAttendance?.length||tasks?.draftJournals?.length||tasks?.overdueDecisions?.length);
  const period=periodName(month,span);
  if(!loggedIn)return <div className="simDashboard publicDashboard">
    <header className="simHero"><div><span className="simEyebrow">SIMPUL · RINGKASAN PUBLIK</span><h1>Ringkasan presensi</h1><p>Pantau pelaksanaan kegiatan dan kehadiran secara keseluruhan.</p></div><div className="publicHeroPeriod"><CalendarDays size={19}/><span>Periode laporan<strong>{period}</strong></span></div></header>
    <div className="simControls publicControls">
      <div className="simFilterGroup"><MonthPicker month={month} onChange={setMonth}/><label><span>Periode</span><select className="simSelect" value={span} onChange={e=>setSpan(Number(e.target.value) as 1|3|6)}><option value="1">1 bulan</option><option value="3">3 bulan</option><option value="6">6 bulan</option></select></label></div>
      <button className="simRefresh" onClick={()=>setReload(x=>x+1)} disabled={loading}><RefreshCw size={17} className={loading?'simSpin':''}/> Segarkan</button>
    </div>
    {loading?<div className="publicLoading" role="status"><p>Memuat ringkasan…</p><div className="publicStatGrid">{Array.from({length:5},(_,i)=><div className="simSkeleton" key={i}/>)}</div></div>:error?<div className="simOfflineState" role="alert"><strong>Ringkasan belum dapat dimuat</strong><p>{error}</p><button className="simRetryMini" onClick={()=>setReload(x=>x+1)}>Coba lagi</button></div>:publicTotals?<PublicSummary totals={publicTotals} period={period}/>:null}
    <footer className="publicPrivacy"><Eye size={18}/><div><strong>Ringkasan pengunjung</strong><p>Hanya angka agregat ditampilkan. Identitas anggota dan laporan terperinci tersedia bagi petugas berizin.</p></div></footer>
  </div>;
  return <div className="simDashboard">
    <div className="simHero">
      <div><span className="simEyebrow"><Activity size={14}/> PUSAT ANALISIS SIMPUL</span><h1>Ringkasan Organisasi</h1><p>Ringkasan bulanan yang mudah dibaca oleh seluruh pengurus.</p></div>
      <div className="simHeroLogo"><Image src="/simpul-logo.webp" alt="Simpul" width={64} height={64} priority/></div>
    </div>
    <div className="simControls">
      <div className="simFilterGroup">
        <label><span><GraduationCap size={15}/> Jenjang</span><select className="simSelect" aria-label="Pilih jenjang dashboard" value={level} onChange={e=>setLevel(e.target.value)}><option value="">Semua Jenjang</option>{(data?.levels||[]).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <MonthPicker month={month} onChange={setMonth}/>
        <label><span><Clock3 size={15}/> Periode</span><select className="simSelect" aria-label="Pilih periode grafik" value={span} onChange={e=>setSpan(Number(e.target.value) as 1|3|6)}><option value="1">Bulan terpilih</option><option value="3">3 bulan</option><option value="6">6 bulan</option></select></label>
      </div>
      <div className="simControlActions"><button className="simIconButton" aria-label="Segarkan grafik" title="Segarkan dari database" onClick={()=>setReload(x=>x+1)} disabled={loading}><RefreshCw size={18} className={loading?'simSpin':''}/></button><Link className="simReportLink" href={loggedIn?"/laporan":"/rekap"}><Download size={16}/>{loggedIn?"Laporan":"Rekap"}</Link></div>
    </div>
    <div className="simScope"><span className="simDot"/> Menampilkan <strong>{levelName}</strong> · {period}{loading&&<span className="simLoadingNote"> · Memuat data…</span>}</div>
    {error&&<div className="notice error simError"><AlertCircle size={17}/>{error}<button onClick={()=>setReload(x=>x+1)}>Coba lagi</button></div>}
    {!loggedIn&&!loading&&data&&<div className="simViewerHint"><Eye size={17}/><span>Mode viewer: grafik menggunakan data publik dan hanya bisa dibaca.</span><Link href="/login"><LogIn size={15}/> Masuk</Link></div>}
    {canOperate&&<div className="simQuickActions"><Link href="/agenda?create=1"><CalendarDays size={16}/> Buat Agenda</Link><Link href="/presensi/buat"><ClipboardCheck size={16}/> Presensi</Link><Link href="/jurnal/tulis"><BookOpen size={16}/> Tulis Jurnal</Link><Link href="/notulensi"><FileText size={16}/> Notulensi</Link></div>}
    {loading&&!data?<div className="simLoadingGrid" role="status" aria-label="Memuat ringkasan"><div className="simSkeleton"/><div className="simSkeleton"/><div className="simSkeleton"/><div className="simSkeleton"/></div>:data?<>
      <div className="simStats">
        <StatCard href={loggedIn?"/presensi/rekap":"/rekap?tab=presensi"} icon={<CheckCircle2 size={22}/>} tone="blue" label="Rata-rata Kehadiran" value={pct(attendance?.percentage)} detail={attendance?.total?number.format(attendance.total)+' status telah diisi':'Belum ada presensi terisi'}/>
        <StatCard href="/database" icon={<Users size={22}/>} tone="purple" label="Anggota Aktif" value={number.format(data.members)} detail="Jumlah orang aktif, bukan jumlah presensi"/>
        <StatCard href="/agenda" icon={<CalendarDays size={22}/>} tone="cyan" label="Sesi Pertemuan" value={number.format(attendance?.meetings||0)} detail="Jumlah sesi hingga hari ini (WIB)"/>
        <StatCard href="/jurnal" icon={<BookOpen size={22}/>} tone="green" label="Catatan Selesai" value={number.format(data.journals)} detail="Jurnal dan notulensi selesai"/>
      </div>
      <section className="simRates" aria-label="Komposisi hasil presensi">
        <div className="simRatesHead"><div><h2>Komposisi Kehadiran</h2><p>Persentase status yang sudah diisi selama {period}.</p></div><Link href={loggedIn?"/presensi/rekap":"/rekap?tab=presensi"} className="simTextLink">Buka rekap <ArrowRight size={15}/></Link></div>
        <div className="simRateGrid">
          {([{name:'Hadir',value:rates?.present,count:attendance?.present??0,tone:'green'},
             {name:'Izin',value:rates?.excused,count:attendance?.excused??0,tone:'amber'},
             {name:'Alpa',value:rates?.absent,count:attendance?.absent??0,tone:'red'}] as const).map(item=>
             <div key={item.name} className={'simRateCard simRate-'+item.tone}>
               <span>{item.name}</span><strong>{pct(item.value)}</strong>
               <div className="simRateTrack"><i style={{width:(item.value??0)+'%'}}/></div>
               <small>{number.format(item.count)} dari {number.format(attendance?.total??0)} status terisi</small>
             </div>)}
        </div>
        <p className="simRateNote">Rumus: Hadir ÷ (Hadir + Izin + Alpa) × 100%. Sebanyak <strong>{number.format(attendance?.pending??0)}</strong> status belum diisi tidak dihitung sebagai alpa. Kehadiran dihitung per pertemuan, bukan orang unik.</p>
      </section>
      <div className="simMajor">
        <ChartCard title="Tren Kehadiran" subtitle={'Persentase hadir dari status terisi · '+period} action={<Link href={loggedIn?"/presensi/rekap":"/rekap?tab=presensi"} className="simTextLink">Detail <ArrowRight size={15}/></Link>}>
          {chartLine(trend)}
          <div className="simLegend"><span><i className="simBlueLegend"/> Kehadiran aktual</span><span>Pending tidak dihitung dalam persentase</span></div>{(data.levelMapping?.inferred>0||(!level&&data.levelMapping?.unmapped>0))&&<div className="simLegacyNotice">{data.levelMapping.inferred>0&&<p>{number.format(data.levelMapping.inferred)} baris tanpa snapshot jenjang dipetakan untuk periode dan filter ini dari kelas atau keanggotaan yang tersedia.</p>}{!level&&data.levelMapping.unmapped>0&&<p>{number.format(data.levelMapping.unmapped)} baris periode ini belum bisa dipetakan ke jenjang. Baris tersebut tetap masuk total semua jenjang, tetapi tidak muncul di grafik per jenjang.</p>}<span>Ini hitungan baris presensi, bukan orang unik. Data asli tidak diubah.</span></div>}
        </ChartCard>
        <ChartCard title={level?'Kehadiran per Kelas':'Kehadiran per Jenjang'} subtitle="Perbandingan persentase kehadiran tercatat">
          <HorizontalStats items={data.comparison} mode="attendance"/>
          <div className="simCardFoot"><ClipboardCheck size={15}/> {number.format(attendance?.pending||0)} status presensi belum diisi</div>
        </ChartCard>
      </div>
      <details className="simMoreAnalytics">
        <summary><span><strong>Lihat analisis tambahan</strong><small>Target, sebaran anggota, aktivitas dan tindak lanjut</small></span><ChevronRight size={20}/></summary>
        <div className="simMoreBody">
      <div className="simTriple">
        <ChartCard title="Progres Pembelajaran" subtitle="Nilai progres terbaru dari jurnal yang dinilai">
          {data.targets.assessed?<HorizontalStats mode="progress" items={data.targetByLevel.filter(x=>x.assessed>0).map(x=>({id:x.id,name:x.name,count:x.assessed,present:0,total:0,percentage:x.percentage}))}/>:<div className="simSpecialEmpty"><Target size={24}/><strong>Belum ada progres dinilai</strong><p>Grafik akan muncul setelah target dan penilaian jurnal tercatat.</p></div>}
          <Link href="/target" className="simTextLink simBottomLink">Lihat Target & Progres <ChevronRight size={15}/></Link>
        </ChartCard>
        <ChartCard title={span===1?'Pertemuan per Pekan':'Pertemuan per Bulan'} subtitle="Jumlah sesi presensi yang terdaftar">
          <VerticalStats items={trend.map(b=>({label:b.label,value:b.meetings}))}/>
        </ChartCard>
        <ChartCard title={level?'Sebaran Anggota per Kelas':'Sebaran Anggota per Jenjang'} subtitle={level?"Berdasarkan keanggotaan aktif pada jenjang terpilih":"Anggota bisa masuk lebih dari satu jenjang; total unik tidak dijumlah dari batang grafik"}>
          <VerticalStats items={data.distribution.map(x=>({label:x.name,value:x.count}))}/>
        </ChartCard>
      </div>
      <div className="simBottomGrid">
        <ChartCard title="Komposisi Presensi" subtitle={'Proporsi status presensi yang sudah diisi · '+period}>
          {attendance?.total||attendance?.pending?<div className="simAttendanceBreakdown">
            <div className="simDonut" style={{background:'conic-gradient(var(--sim-green) 0 '+((attendance.present/Math.max(1,attendance.total))*100)+'%, var(--sim-amber) '+((attendance.present/Math.max(1,attendance.total))*100)+'% '+(((attendance.present+attendance.excused)/Math.max(1,attendance.total))*100)+'%, var(--sim-red) '+(((attendance.present+attendance.excused)/Math.max(1,attendance.total))*100)+'% '+((attendance.total/Math.max(1,attendance.total))*100)+'%, var(--sim-subtle) '+((attendance.total/Math.max(1,attendance.total))*100)+'% 100%)'}}><div><b>{pct(attendance.percentage)}</b><small>Hadir</small></div></div>
            <div className="simBreakdownLegend"><div><i style={{background:'var(--sim-green)'}}/>Hadir <strong>{number.format(attendance.present)}</strong></div><div><i style={{background:'var(--sim-amber)'}}/>Izin <strong>{number.format(attendance.excused)}</strong></div><div><i style={{background:'var(--sim-red)'}}/>Alpa <strong>{number.format(attendance.absent)}</strong></div><div><i style={{background:'var(--sim-subtle)'}}/>Belum diisi <strong>{number.format(attendance.pending)}</strong></div></div>
          </div>:<div className="simSpecialEmpty"><ClipboardCheck size={25}/><p>Belum ada presensi pada periode ini.</p></div>}
        </ChartCard>
        <ChartCard title="Perlu Ditindaklanjuti" subtitle="Prioritas administrasi yang perlu diperiksa" action={loggedIn?<Link className="simTextLink" href="/kelengkapan">Lihat semua <ArrowRight size={15}/></Link>:undefined}>
          {loggedIn&&tasksLoading?<div className="simSpecialEmpty" role="status"><RefreshCw className="simSpin" size={22}/><p>Memuat tindak lanjut…</p></div>:
          loggedIn&&tasksError?<div className="simSpecialEmpty"><AlertCircle size={23}/><strong>Tindak lanjut belum dapat dimuat</strong><p>Grafik tetap tersedia. Segarkan untuk mencoba lagi.</p><button className="simRetryMini" onClick={()=>setReload(x=>x+1)}>Coba lagi</button></div>:
          loggedIn&&hasActions?<div className="simTaskList">
            {(tasks?.unfinishedAttendance||[]).slice(0,2).map(x=><Link key={x.id} href={'/presensi/buat?event_id='+encodeURIComponent(x.id)}><span className="simTaskIcon simTaskAmber"><ClipboardCheck size={18}/></span><span><strong>Presensi belum lengkap</strong><small>{x.title}</small></span><ArrowRight size={16}/></Link>)}
            {(tasks?.draftJournals||[]).slice(0,2).map(x=><Link key={x.id} href={'/jurnal/buat?journal_id='+encodeURIComponent(x.id)}><span className="simTaskIcon"><BookOpen size={18}/></span><span><strong>Jurnal belum diselesaikan</strong><small>{x.title}</small></span><ArrowRight size={16}/></Link>)}
            {(tasks?.overdueDecisions||[]).slice(0,2).map(x=><Link key={x.id} href={'/jurnal/buat?journal_id='+encodeURIComponent(x.journal_id||'')}><span className="simTaskIcon simTaskRed"><AlertCircle size={18}/></span><span><strong>Tindak lanjut terlambat</strong><small>{x.title}</small></span><ArrowRight size={16}/></Link>)}
            {checklist>0&&<Link href="/kelengkapan"><span className="simTaskIcon simTaskAmber"><BarChart3 size={18}/></span><span><strong>{number.format(checklist)} item perlu diperiksa</strong><small>Lihat kelengkapan data organisasi</small></span><ArrowRight size={16}/></Link>}
          </div>:<div className="simSuccessEmpty"><CheckCircle2 size={24}/><strong>{loggedIn?'Tidak ada tindak lanjut mendesak':'Ringkasan hanya-baca'}</strong><p>{loggedIn?'Tidak ditemukan pekerjaan tertunda pada cakupan ini.':'Masuk untuk melihat pekerjaan internal.'}</p></div>}
        </ChartCard>
        <ChartCard title="Kegiatan Hari Ini" subtitle={'Jurnal selesai: '+number.format(data.journals)+' · '+period} action={<Link href="/agenda" className="simTextLink">Agenda <ArrowRight size={15}/></Link>}>
          {loggedIn&&tasksLoading?<div className="simSpecialEmpty"><RefreshCw className="simSpin" size={21}/><p>Memuat agenda hari ini…</p></div>:loggedIn&&tasksError?<div className="simSpecialEmpty"><AlertCircle size={21}/><p>Agenda hari ini belum bisa dimuat. Grafik lainnya tetap tersedia.</p></div>:tasks?.todayEvents?.length?<div className="simTaskList">{tasks.todayEvents.slice(0,4).map(x=><Link key={x.id} href={'/agenda'}><span className="simTaskIcon"><CalendarDays size={18}/></span><span><strong>{x.title}</strong><small>Kegiatan hari ini</small></span><ChevronRight size={15}/></Link>)}</div>:<div className="simSpecialEmpty"><CalendarDays size={24}/><strong>Belum ada pertemuan hari ini</strong><p>Lihat kalender untuk jadwal kegiatan berikutnya.</p></div>}
        </ChartCard>
      </div>
        </div>
      </details>

    </>:!loading&&<div className="simOfflineState"><AlertCircle size={20}/><strong>Grafik belum bisa dimuat.</strong><p>Data dari database sedang tidak tersedia. Silakan coba lagi, data yang tersimpan tidak berubah.</p><button className="simRetryMini" onClick={()=>setReload(x=>x+1)}>Coba muat lagi</button></div>}
  </div>;
}
