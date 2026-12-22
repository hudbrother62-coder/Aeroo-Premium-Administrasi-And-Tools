'use client';

import Image from 'next/image';
import Link from 'next/link';
import {FormEvent,useEffect,useState} from 'react';
import {ArrowLeft,ArrowRight,CheckCircle2,Eye,EyeOff,Link2,NotebookTabs,ShieldCheck} from 'lucide-react';

export default function LoginPage(){
  const[username,setUsername]=useState('');
  const[password,setPassword]=useState('');
  const[loading,setLoading]=useState(false);
  const[error,setError]=useState('');
  const[showPassword,setShowPassword]=useState(false);

  useEffect(()=>{
    let mounted=true;
    fetch('/api/auth/me').then(async r=>{
      if(!r.ok)return;
      const me=await r.json();
      if(mounted&&me.id&&me.active&&!me.public)window.location.href='/';
    }).catch(()=>{});
    return()=>{mounted=false};
  },[]);

  async function submit(e:FormEvent){
    e.preventDefault();setLoading(true);setError('');
    try{
      const r=await fetch('/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username,password})});
      const j=await r.json();
      if(!r.ok)throw new Error(j.error||'Login gagal');
      window.location.href='/';
    }catch(e){setError(e instanceof Error?e.message:'Login gagal')}
    finally{setLoading(false)}
  }

  return <main className="loginPage">
    <section className="loginBrandPanel">


      <div className="loginBrandContent">
        <div className="loginLogo"><Image src="/simpul-logo.webp" alt="" width={92} height={92} priority/><span><strong>Simpul</strong><small>Kelompok Pengorgan</small></span></div>
        <h2>Administrasi<br/>lebih tertata.</h2>
        <p className="loginBrandDescription">Satu tempat untuk mengelola kegiatan, presensi, dan laporan Kelompok Pengorgan.</p>
      </div>
    </section>
    <section className="loginPanel">
      <form className="loginCard" onSubmit={submit}>
        <div className="loginCardBrand"><Image src="/simpul-logo.webp" alt="" width={54} height={54}/><div><strong>Simpul</strong><span>Akses petugas</span></div></div>
        <div className="loginWelcome"><span className="loginSecurity"><ShieldCheck size={14}/>Akses administrasi terlindungi</span><h1>Masuk ke Simpul</h1><p>Gunakan akun petugas yang telah terdaftar.</p></div>
        <label>Nama pengguna<input className="input" name="username" value={username} autoComplete="username" onChange={e=>setUsername(e.target.value)} autoFocus placeholder="Nama pengguna"/></label>
        <label>Kata sandi<div className="passwordField"><input className="input" name="password" type={showPassword?'text':'password'} value={password} autoComplete="current-password" onChange={e=>setPassword(e.target.value)} placeholder="Kata sandi"/><button type="button" className="passwordToggle" aria-label={showPassword?'Sembunyikan kata sandi':'Lihat kata sandi'} onClick={()=>setShowPassword(v=>!v)}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label>
        {error&&<div className="notice error">{error}</div>}
        <button className="btn loginSubmit" disabled={loading||!username.trim()||!password}>{loading?'Memeriksa…':<>Masuk ke Simpul <ArrowRight size={17}/></>}</button>
        <Link className="viewerBackLink" href="/"><ArrowLeft size={15}/>Kembali ke ringkasan publik</Link>
      </form>
    </section>
  </main>;
}
