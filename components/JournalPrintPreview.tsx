'use client';
import {useEffect,useState} from 'react';
import './journal-print-preview.css';

type Field={label:string;value:unknown};
export default function JournalPrintPreview({journalId}:{journalId:string}){
  const [fields,setFields]=useState<Field[]|null>(null);
  const [error,setError]=useState('');
  const url='/api/journals/'+encodeURIComponent(journalId)+'/export';
  useEffect(()=>{
    const ctrl=new AbortController();
    setFields(null);setError('');
    fetch(url+'?format=json',{cache:'no-store',signal:ctrl.signal}).then(async r=>{
      const j=await r.json();if(!r.ok||!Array.isArray(j.fields))throw Error(j.error||'Pratinjau belum tersedia.');
      setFields(j.fields);
    }).catch(e=>{if(!ctrl.signal.aborted)setError(e instanceof Error?e.message:'Pratinjau belum tersedia.')});
    return()=>ctrl.abort();
  },[url]);
  return <section className="journal-preview-card">
    <div className="journal-preview-actions">
      <h2>Pratinjau cetak jurnal</h2>
      <p>Berisi data jurnal yang sudah disimpan, sama dengan Excel, PDF dan Word. Tanda — berarti belum diisi.</p>
      {fields&&<div className="fj-actions">{(['xlsx','pdf','docx'] as const).map(f=><a key={f} className="fj-secondary" href={url+'?format='+f}>Unduh {f==='xlsx'?'Excel':f==='docx'?'Word':'PDF'}</a>)}
        <button type="button" className="fj-primary" onClick={()=>window.print()}>Cetak pratinjau</button></div>}
    </div>
    {error?<div className="notice error" role="alert">{error}</div>:!fields?<p>Memuat pratinjau…</p>:<div id="journal-print-preview">
      <header><h2>Jurnal Kegiatan</h2><p>SIMPUL · Data tersimpan</p></header>
      <table className="journal-print-table"><thead><tr><th>Kolom laporan</th><th>Isi</th></tr></thead><tbody>
      {fields.map(({label,value},i)=><tr key={label+'-'+i}><th scope="row">{label}</th><td>{String(value??'—')}</td></tr>)}
      </tbody></table>
    </div>}
  </section>;
}
