import {NextResponse} from 'next/server';
import {db} from './supabase-server';
import {normalizeNewName,normalizeChangedPhone} from './member-input.mjs';
import {normalizeMemberships} from './member-payload';
export async function saveMember(body:any,id:string|null){
 const s=await db(); let memberships=body.memberships;
 const invalid=(error:string,status=400)=>NextResponse.json({error},{status,headers:{'Cache-Control':'private, no-store'}});
 if(!body||typeof body!=='object'||Array.isArray(body))return invalid('Data anggota tidak valid.');
 const previous=id?await s.from('members').select('name,phone,guardian_phone').eq('id',id).maybeSingle():null;
 if(previous?.error)return invalid('Data lama belum dapat diperiksa.',503);
 if(id&&!previous?.data)return invalid('Anggota tidak ditemukan.',404);
 const before=previous?.data;
 const person={...body};
 if(!id||body.name!==before?.name){const name=normalizeNewName(body.name);if(!name)return invalid('Nama harus 2–160 karakter.');person.name=name;}
 for(const key of ['phone','guardian_phone'] as const){
  if(body[key]===undefined||body[key]===before?.[key])continue;
  const phone=normalizeChangedPhone(body[key]);if(phone===null)return invalid('Nomor HP harus 8–15 digit tanpa huruf.');person[key]=phone||null;
 }
 const warnings:string[]=[];
 if(person.phone&&person.phone!==before?.phone){
   const digits=String(person.phone).replace(/\D/g,'');
   const local=digits.startsWith('62')?'0'+digits.slice(2):digits;
   const pair=[person.phone,digits,local];
   let duplicates=s.from('members').select('id',{count:'exact',head:true}).in('phone',pair);
   if(id)duplicates=duplicates.neq('id',id);
   const duplicate=await duplicates;
   if((duplicate.count??0)>0)warnings.push('Nomor HP sudah digunakan anggota lain di lingkup akses ini. Periksa apakah nomor keluarga memang dipakai bersama.');
 }

 if(!Array.isArray(memberships)){
  const {data:cats}=await s.from('categories').select('id,slug');
  memberships=(body.category_ids||[]).map((category_id:string)=>{const slug=cats?.find(c=>c.id===category_id)?.slug;return {category_id,...(['caberawit','muda-mudi'].includes(slug||'')?{class_id:body.class_id,level_id:body.level_id}:slug==='pengurus'?{section:body.section}:{})}});
 }
 const {data,error}=await s.rpc('save_member',{p_id:id,p_revision:body.revision??0,p_person:person,p_memberships:normalizeMemberships(memberships)});
 return error?NextResponse.json({error:error.message},{status:error.message.includes('CONFLICT')?409:400}):NextResponse.json(warnings.length?{...data,warnings}:data,{status:id?200:201,headers:{'Cache-Control':'private, no-store'}});
}
