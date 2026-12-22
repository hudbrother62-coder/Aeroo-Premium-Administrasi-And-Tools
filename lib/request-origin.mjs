export function isSameRequestOrigin(origin, requestOrigin, host, deployed=false){
 if(typeof origin!=='string')return false;
 try{
   const a=new URL(origin),b=new URL(requestOrigin);
   if(a.origin!==origin||!['http:','https:'].includes(a.protocol)||a.username||a.password)return false;
   if(deployed&&a.protocol!=='https:')return false;
   if(a.origin===b.origin)return true;
   return typeof host==='string'&&host.toLowerCase()===a.host.toLowerCase()&&a.protocol===(deployed?'https:':b.protocol);
 }catch{return false;}
}
