'use client';

import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {FormEvent,Suspense,useEffect,useMemo,useRef,useState} from 'react';
import {Archive,Download,FileUp,RotateCcw,Trash2,Users} from 'lucide-react';
import {type Role,type Audience,readScopesForRole,writeScopesForRole} from '@/lib/access';
import {useSimpulSession} from '@/components/AppShell';

type Member={member_memberships?:any[];revision?:number;id:string;name:string;gender?:string;phone?:string;section?:string;status:string;class_id?:string;classes?:{name?:string};member_categories?:Array<{category_id:string;categories?:{name?:string;slug?:string}}>};
type ClassRow={id:string;name:string;audience:string};
type Category={id:string;name:string;slug:string};
type LevelRow={id:string;name:string;active?:boolean};
const tabs=[['ALL','Semua'],['KELOMPOK','Kelompok'],['CABERAWIT','Caberawit'],['MUDA_MUDI','Muda-Mudi'],['IBU_IBU','Ibu-Ibu']] as const;

export default function DatabasePage(){return <Suspense fallback={<main><p>Memuat database…</p></main>}><DatabaseContent/></Suspense>}
function DatabaseContent(){
  const requestedCreate=useSearchParams().get('create');
  const session=useSimpulSession();
  const role:Role|null=session?.role??null;
  const readableScopes=(session?.read_scopes??readScopesForRole(role??'VIEWER')) as Audience[];
  const writableScopes=(session?.write_scopes??writeScopesForRole(role??'VIEWER')) as Audience[];
  const[segment,setSegment]=useState(()=>role==='ADMIN'?'ALL':readableScopes.includes('CABERAWIT')?'CABERAWIT':readableScopes.includes('KELOMPOK')?'KELOMPOK':readableScopes[0]||'CABERAWIT'),[q,setQ]=useState(''),[classId,setClassId]=useState(''),[levelId,setLevelId]=useState(''),[statusFilter,setStatusFilter]=useState(()=>typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('archived')==='1'?'INACTIVE':'ACTIVE'),[sort,setSort]=useState('source'),[office,setOffice]=useState('');
  const[data,setData]=useState<Member[]>([]),[classes,setClasses]=useState<ClassRow[]>([]),[categories,setCategories]=useState<Category[]>([]),[levels,setLevels]=useState<LevelRow[]>([]);
  const[page,setPage]=useState(1);
  const[selected,setSelected]=useState<string[]>([]),[bulkCategories,setBulkCategories]=useState<string[]>([]),[bulkClass,setBulkClass]=useState('');
  const[showClass,setShowClass]=useState(false),[className,setClassName]=useState('');
  const[showLevel,setShowLevel]=useState(false),[levelName,setLevelName]=useState('');
  const[classCounts,setClassCounts]=useState<Record<string,number>|null>(null);
  const[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
  const upload=useRef<HTMLInputElement>(null);
  const canWrite=role==='ADMIN'||writableScopes.length>0;
  const canClass=role==='ADMIN'||role==='DEWAN_GURU';
  const archived=statusFilter==='INACTIVE';
  const visibleTabs=tabs.filter(([v])=>role==='ADMIN'||(v!=='ALL'&&readableScopes.includes(v as Audience)));
  const classOptions=useMemo(()=>classes.filter(c=>segment==='ALL'||c.audience===segment),[classes,segment]);
  const allowedCategories=categories.filter(c=>['caberawit','muda-mudi','ibu-ibu','kelompok'].includes(c.slug)&&(role==='ADMIN'||writableScopes.includes((c.slug==='caberawit'?'CABERAWIT':c.slug==='muda-mudi'?'MUDA_MUDI':c.slug==='kelompok'?'KELOMPOK':'IBU_IBU') as Audience)));

  async function loadMembers(fresh=false){
    setLoading(true);setError('');
    const params=new URLSearchParams({segment,status:statusFilter,sort,mode:'list'});
    if(q)params.set('q',q);if(classId)params.set('class_id',classId);if(levelId)params.set('level_id',levelId);if(office)params.set('office',office);
    try{
      const r=await fetch('/api/members?'+params,{cache:fresh?'no-store':'default'});
      const j=await r.json();
      if(!r.ok)throw new Error(j.error||'Database tidak dapat dimuat.');
      setData(j);setPage(1);
    }catch(e){setError(e instanceof Error?e.message:'Gagal memuat database.')}finally{setLoading(false)}
  }
  async function loadMeta(){
    try{
      const [c,g,l]=await Promise.all([fetch('/api/classes'),fetch('/api/categories'),fetch('/api/levels')]);
      if(!c.ok||!g.ok||!l.ok)throw new Error('Filter database tidak dapat dimuat.');
      const [cv,gv,lv]=await Promise.all([c.json(),g.json(),l.json()]);
      setClasses(cv);setCategories(gv);setLevels(Array.isArray(lv)?lv:[]);
    }catch(e){setError(e instanceof Error?e.message:'Gagal memuat filter database.')}
  }
  useEffect(()=>{void loadMeta()},[]);
  useEffect(()=>{if(requestedCreate==='class')setShowClass(true);if(requestedCreate==='level')setShowLevel(true)},[requestedCreate]);
  useEffect(()=>{if(role)void loadMembers()},[role,segment,classId,levelId,statusFilter,sort]);
  useEffect(()=>setSelected([]),[segment,classId,levelId,statusFilter,sort]);
  useEffect(()=>{
    if(!role||archived||!['CABERAWIT','MUDA_MUDI'].includes(segment)){setClassCounts(null);return;}
    const c=new AbortController();
    setClassCounts(null);
    fetch('/api/members?'+new URLSearchParams({segment,status:'ACTIVE',mode:'counts'}),{cache:'no-store',signal:c.signal}).then(async r=>{
      if(!r.ok)throw new Error('Kelas belum dapat dihitung.');
      const next:Record<string,number>=await r.json();
      if(!c.signal.aborted)setClassCounts(next);
    }).catch(()=>{if(!c.signal.aborted)setClassCounts(null)});
    return()=>c.abort();
  },[role,segment,archived,data]);


  async function addLevel(event:FormEvent){
    event.preventDefault();if(role!=='ADMIN'||busy||!levelName.trim())return;
    setBusy(true);setError('');setMessage('');
    try{
      const r=await fetch('/api/levels',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:levelName.trim()})});
      const level=await r.json();if(!r.ok)throw new Error(level.error||'Jenjang gagal disimpan.');
      setLevels(items=>items.some(item=>item.id===level.id)?items:[...items,level]);
      setLevelName('');setShowLevel(false);setMessage('Jenjang tersimpan.');
    }catch(e){setError(e instanceof Error?e.message:'Jenjang gagal disimpan.')}finally{setBusy(false)}
  }

  async function action(id:string,kind:'archive'|'restore'|'delete'){
    if(role!=='ADMIN')return;
    if(!window.confirm(kind==='delete'?'Hapus permanen? Data identitas tidak dapat dipulihkan. Riwayat kegiatan tetap disimpan.':kind==='archive'?'Arsipkan anggota ini?':'Pulihkan anggota ini?'))return;
    setBusy(true);setMessage('');setError('');
    try{
      const r=await fetch('/api/members/'+id+(kind==='delete'?'?permanent=1':''),{
        method:kind==='restore'?'PATCH':'DELETE',
        headers:{'content-type':'application/json'},
        body:kind==='restore'?JSON.stringify({status:'ACTIVE'}):undefined
      });
      const j=await r.json();
      if(!r.ok)throw new Error(j.error||'Tindakan gagal.');
      setSelected(v=>v.filter(x=>x!==id));
      setMessage(kind==='archive'?'Anggota diarsipkan.':kind==='restore'?'Anggota dipulihkan.':'Anggota dihapus permanen.');
      await loadMembers(true);
    }catch(e){setError(e instanceof Error?e.message:'Tindakan gagal.')}
    finally{setBusy(false)}
  }
  async function bulkLifecycle(kind:'archive'|'restore'|'delete'){
    if(role!=='ADMIN'||!selected.length||busy)return;
    const count=selected.length;
    if(kind==='delete'){
      if(window.prompt('Hapus permanen '+count+' anggota? Riwayat tetap ada. Ketik HAPUS untuk konfirmasi.')!=='HAPUS')return;
    }else if(!window.confirm((kind==='archive'?'Arsipkan ':'Pulihkan ')+count+' anggota terpilih?'))return;
    setBusy(true);setError('');setMessage('');
    const failed:string[]=[];let succeeded=0;
    try{
      for(let i=0;i<selected.length;i+=5){
        const batch=selected.slice(i,i+5);
        const results=await Promise.all(batch.map(async id=>{
          try{
            const r=await fetch('/api/members/'+id+(kind==='delete'?'?permanent=1':''),{
              method:kind==='restore'?'PATCH':'DELETE',
              headers:{'content-type':'application/json'},
              body:kind==='restore'?JSON.stringify({status:'ACTIVE'}):undefined
            });
            if(!r.ok){const j=await r.json();return {id,ok:false,reason:j.error||'Gagal'};}
            return {id,ok:true,reason:''};
          }catch(e){return {id,ok:false,reason:e instanceof Error?e.message:'Jaringan bermasalah'};}
        }));
        results.forEach(x=>{if(x.ok)succeeded++;else failed.push(x.id)});
      }
      setSelected(failed);
      if(succeeded)setMessage(succeeded+' anggota '+(kind==='archive'?'diarsipkan':kind==='restore'?'dipulihkan':'dihapus permanen')+'.');
      if(failed.length)setError(failed.length+' anggota gagal diproses. Pilihannya tetap ditandai untuk dicoba lagi.');
      await loadMembers(true);
    }catch(e){setError(e instanceof Error?e.message:'Aksi massal gagal.')}
    finally{setBusy(false)}
  }
  async function addClass(e:FormEvent){
    e.preventDefault();setBusy(true);setError('');
    const r=await fetch('/api/classes',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:className,level_id:null,audience:segment==='MUDA_MUDI'?'MUDA_MUDI':'CABERAWIT'})});
    const j=await r.json();setBusy(false);
    if(!r.ok){setError(j.error||'Kelas gagal dibuat.');return}setClassName('');setShowClass(false);setMessage('Kelas berhasil dibuat.');await loadMeta();await loadMembers(true);
  }
  async function applyBulk(){
    if(!selected.length||(!bulkCategories.length&&!bulkClass))return;
    setBusy(true);setError('');
    const r=await fetch('/api/members/bulk',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({member_ids:selected,category_ids:bulkCategories,class_id:bulkClass||null})});
    const j=await r.json();setBusy(false);
    if(!r.ok){setError(j.error||'Perubahan massal gagal.');return}setSelected([]);setBulkCategories([]);setBulkClass('');setMessage(`${j.updated} anggota diperbarui.`);await loadMembers(true);
  }
  async function importExcel(file:File){
    setBusy(true);setError('');setMessage('Mengimpor data…');
    const form=new FormData();form.set('file',file);
    const r=await fetch('/api/members/spreadsheet',{method:'POST',body:form});const j=await r.json();setBusy(false);
    if(!r.ok){setError((j.error||'Impor gagal.')+(j.errors?.length?' '+j.errors.slice(0,8).join(' '):''));setMessage('');return}
    setMessage(`${j.inserted} anggota ditambah, ${j.updated||0} diperbarui.${j.errors.length?' '+j.errors.slice(0,4).join(' '):''}${j.warnings?.length?' '+j.warnings.slice(0,4).join(' '):''}`);await loadMembers(true);
  }
  async function moveMember(id:string,to:string){
    if(!canWrite)return;setError('');
    try{
      const r=await fetch('/api/members/bulk',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({member_ids:[id],class_id:to})});
      const j=await r.json();if(!r.ok)throw Error(j.error||'Gagal memindah kelas.');setMessage('Kelas anggota diperbarui.');await loadMembers(true);
    }catch(e){setError(e instanceof Error?e.message:'Gagal memindah kelas.')}
  }
  const selectAll=selected.length===data.length&&data.length>0;
  const pageSize=30,pages=Math.max(1,Math.ceil(data.length/pageSize)),currentPage=Math.min(page,pages),offset=(currentPage-1)*pageSize;
  const visibleData=data.slice(offset,offset+pageSize);

  return <div className="databasePage">
    <div className="pageHeader databasePageHeader"><h1>Database</h1>{canWrite&&<Link className="btn" href="/database/tambah">+ Data</Link>}</div>
    <div className="tabBar section databaseTabs" aria-label="Kategori anggota">{visibleTabs.map(([v,l])=><button key={v} className={segment===v?'tab active':'tab'} onClick={()=>{setSegment(v);setClassId('');setLevelId('')}}>{l}</button>)}</div>
    <div className="toolbar card databaseTools"><input className="input" placeholder="Cari nama anggota…" value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>e.key==='Enter'&&void loadMembers()}/><select className="select" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="ACTIVE">Aktif</option><option value="INACTIVE">Tidak aktif</option></select><select className="select" value={sort} onChange={e=>setSort(e.target.value)}><option value="source">Urutan database</option><option value="name_asc">Nama A–Z</option><option value="name_desc">Nama Z–A</option><option value="newest">Terbaru</option><option value="oldest">Terlama</option></select><select className="select" value={classId} onChange={e=>setClassId(e.target.value)}><option value="">Semua kelas</option>{classOptions.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><select className="select" aria-label="Filter jenjang anggota" value={levelId} onChange={e=>setLevelId(e.target.value)}><option value="">Semua jenjang</option>{levels.filter(l=>l.active!==false).map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select><button className="btn secondary" onClick={()=>void loadMembers()}>Cari</button></div>
    <div className="databaseActions section" aria-label="Aksi database"><button className={archived?'btn secondary':'btn ghost'} onClick={()=>setStatusFilter(v=>v==='INACTIVE'?'ACTIVE':'INACTIVE')}><Archive size={16}/>{archived?'Lihat aktif':'Arsip'}</button>{canWrite&&<a className="btn ghost" href="/api/members/spreadsheet?template=1"><Download size={16}/>Template Excel</a>}<a className="btn ghost" href={"/api/members/spreadsheet?status="+statusFilter}><Download size={16}/>Excel {archived?"Arsip":"Aktif"}</a><a className="btn ghost" href={"/api/members/spreadsheet?format=csv&status="+statusFilter}><Download size={16}/>CSV</a>{role==='ADMIN'&&<a className="btn ghost" href="/api/members/spreadsheet?status=ALL"><Download size={16}/>Excel Semua Data</a>}{canWrite&&<><input hidden ref={upload} type="file" accept=".xlsx,.xls" onChange={e=>{const f=e.target.files?.[0];if(f)void importExcel(f);e.target.value=''}}/><button className="btn ghost" onClick={()=>upload.current?.click()} disabled={busy}><FileUp size={16}/>Import Excel</button></>}{canClass&&!archived&&['CABERAWIT','MUDA_MUDI'].includes(segment)&&<button className="btn ghost" onClick={()=>setShowClass(v=>!v)}>{showClass?'Tutup kelas':'+ Kelas'}</button>}</div>
    
    {role==='ADMIN'&&!archived&&<button type="button" className="btn secondary" onClick={()=>setShowLevel(v=>!v)}>{showLevel?'Tutup tambah jenjang':'+ Jenjang'}</button>}
    {role==='ADMIN'&&!archived&&showLevel&&<form className="card section inlineForm compactCreateForm" onSubmit={addLevel}><label>Nama jenjang<input className="input" required maxLength={120} value={levelName} onChange={e=>setLevelName(e.target.value)}/></label><button className="btn" disabled={busy||!levelName.trim()}>Simpan jenjang</button></form>}
    {showClass&&<form className="card section inlineForm compactCreateForm" onSubmit={addClass}><label>Nama kelas<input className="input" required value={className} onChange={e=>setClassName(e.target.value)} placeholder="Contoh: Kelas A"/></label><button className="btn" disabled={busy}>Simpan kelas</button></form>}
    {(segment==='CABERAWIT'||segment==='MUDA_MUDI')&&classOptions.length>0&&!archived&&<section className="classLanes section"><div className="cardHead"><div><h2>Kelas</h2></div></div><div className="classLaneList">{classOptions.map(c=><div className="classLane" key={c.id} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const id=e.dataTransfer.getData('text/member-id');if(id)void moveMember(id,c.id)}}><strong>{c.name}</strong><span>{classCounts?classCounts[c.id]??0:'Belum bisa dihitung'} anggota</span></div>)}</div></section>}
    
    {message&&<div className="notice success section" role="status">{message}</div>}{error&&<div className="notice error section" role="alert">{error}</div>}
    {loading&&data.length>0&&<div className="dataRefreshHint">Memperbarui database…</div>}
    {canWrite&&selected.length>0&&<div className="bulkPanel card section">
      <strong>{selected.length} anggota dipilih</strong>
      {!archived&&<><div className="chips">{allowedCategories.map(c=><label className="chip" key={c.id}><input type="checkbox" checked={bulkCategories.includes(c.id)} onChange={e=>setBulkCategories(v=>e.target.checked?[...v,c.id]:v.filter(x=>x!==c.id))}/>{c.name}</label>)}</div>
        {classOptions.length>0&&<select className="select" value={bulkClass} onChange={e=>setBulkClass(e.target.value)}><option value="">Kelas tidak diubah</option>{classOptions.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select>}
        <button className="btn secondary" disabled={busy||(!bulkClass&&!bulkCategories.length)} onClick={()=>void applyBulk()}>Ubah program/kelas</button></>}
      {role==='ADMIN'&&<div className="row">
        <button className="btn secondary" type="button" disabled={busy} onClick={()=>void bulkLifecycle(archived?'restore':'archive')}><Archive size={16}/>{archived?'Pulihkan':'Arsipkan'}</button>
        {archived&&<button className="btn danger" type="button" disabled={busy} onClick={()=>void bulkLifecycle('delete')}><Trash2 size={16}/>Hapus permanen</button>}
      </div>}
      <button className="btn ghost" type="button" onClick={()=>setSelected([])} disabled={busy}>Batal pilih</button>
    </div>}
    <div className="mobileMemberList section" aria-label="Daftar nama anggota">
      {loading&&!data.length?<div className="card" role="status">Memuat database…</div>:visibleData.map((m,index)=><div className="mobileMemberRow" key={m.id}>
        {(canWrite&&!archived||role==='ADMIN')&&<input className="mobileMemberCheckbox" type="checkbox" aria-label={`Pilih ${m.name}`} checked={selected.includes(m.id)} onChange={e=>setSelected(v=>e.target.checked?[...v,m.id]:v.filter(x=>x!==m.id))}/>}
        <span className="mobileMemberNumber">{offset+index+1}.</span>
        {role==='VIEWER'?<span className="mobileMemberName">{m.name}</span>:<Link prefetch={false} className="mobileMemberName" href={'/database/'+m.id}>{m.name}</Link>}
        {role!=='VIEWER'&&<Link prefetch={false} className="mobileMemberDetail" href={'/database/'+m.id} aria-label={`Lihat detail ${m.name}`}>Detail</Link>}
        {role==='ADMIN'&&<details className="mobileMemberActions">
          <summary aria-label={`Kelola ${m.name}`}>Aksi</summary>
          <div className="mobileMemberActionList">
            {archived?<><button type="button" disabled={busy} onClick={()=>void action(m.id,'restore')}>Pulihkan</button><button type="button" disabled={busy} className="danger" onClick={()=>void action(m.id,'delete')}>Hapus permanen</button></>
            :<button type="button" disabled={busy} onClick={()=>void action(m.id,'archive')}>Arsipkan</button>}
          </div>
        </details>}
      </div>)}
      {!loading&&!data.length&&<div className="card emptyState">{archived?'Arsip kosong.':'Belum ada data pada filter ini.'}</div>}
    </div>
    <div className="tableWrap responsiveWrap section databaseDesktopTable"><table className="table responsiveTable"><thead><tr><th><span style={{display:"inline-flex",alignItems:"center",gap:10}}>{(canWrite&&!archived||role==='ADMIN')&&<input type="checkbox" aria-label="Pilih semua hasil filter" checked={selectAll} onChange={e=>setSelected(e.target.checked?data.map(x=>x.id):[])}/>}<span>No.</span></span></th><th>Nama</th><th>Program</th><th>Jenjang</th><th>Kelas</th><th>Aksi</th></tr></thead><tbody>{loading&&!data.length?<tr><td colSpan={6}>Memuat database…</td></tr>:visibleData.map((m,index)=><tr key={m.id} draggable={canWrite&&!archived} onDragStart={e=>e.dataTransfer.setData('text/member-id',m.id)}><td data-label="No."><span style={{display:"inline-flex",alignItems:"center",gap:10}}>{(canWrite&&!archived||role==='ADMIN')&&<input type="checkbox" aria-label={`Pilih ${m.name}`} checked={selected.includes(m.id)} onChange={e=>setSelected(v=>e.target.checked?[...v,m.id]:v.filter(x=>x!==m.id))}/>}<span style={{fontVariantNumeric:"tabular-nums"}}>{offset+index+1}</span></span></td><td data-label="Nama">{role==='VIEWER'?<strong>{m.name}</strong>:<Link prefetch={false} className="personLink" href={'/database/'+m.id}><strong>{m.name}</strong></Link>}<small className="muted memberPhone">{m.phone||''}</small></td><td data-label="Program">{m.member_memberships?.filter(mm=>mm.effective??mm.active).map(mm=>mm.categories?.name).filter((x:any)=>x&&x!=='Pengurus').join(', ')||'—'}</td><td data-label="Jenjang">{m.member_memberships?.filter(mm=>mm.effective??mm.active).map(mm=>mm.levels?.name).filter(Boolean).filter((v:string,i:number,a:string[])=>a.indexOf(v)===i).join(', ')||'—'}</td><td data-label="Kelas">{m.member_memberships?.filter(mm=>mm.effective??mm.active).map(mm=>mm.classes?.name).filter(Boolean).join(', ')||'—'}</td><td data-label="Aksi"><div className="row">{canWrite&&!archived&&<Link className="smallAction" href={"/database/tambah?id="+m.id}>Edit biodata</Link>}{role==='ADMIN'&&(archived?<><button className="smallAction" disabled={busy} onClick={()=>void action(m.id,'restore')} title="Pulihkan"><RotateCcw size={16}/> Pulihkan</button><button className="smallAction danger" disabled={busy} onClick={()=>void action(m.id,'delete')} title="Hapus permanen"><Trash2 size={16}/> Hapus</button></>:<button className="smallAction" disabled={busy} onClick={()=>void action(m.id,'archive')} title="Arsipkan"><Archive size={16}/> Arsipkan</button>)}</div></td></tr>)}{!loading&&!data.length&&<tr><td colSpan={6}><div className="emptyState"><Users size={24}/><p>{archived?'Arsip kosong.':'Belum ada data pada filter ini.'}</p></div></td></tr>}</tbody></table></div>

    {data.length>0&&<nav className="toolbar section" aria-label="Halaman daftar anggota"><span>Menampilkan {offset+1}–{Math.min(offset+pageSize,data.length)} dari {data.length} anggota</span><button type="button" className="btn ghost" disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}>Sebelumnya</button><button type="button" className="btn ghost" disabled={currentPage===pages} onClick={()=>setPage(currentPage+1)}>Berikutnya</button></nav>}
  </div>;
}
