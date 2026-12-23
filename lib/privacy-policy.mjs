const publicReads=new Set(['/','/login','/api/auth/me','/api/public/recap','/manifest.webmanifest','/robots.txt','/simpul-logo.webp']);
export const isPublic=(method,path)=> (['GET','HEAD'].includes(method)&&publicReads.has(path))||(method==='POST'&&['/api/auth/login','/api/auth/logout'].includes(path));
export const isStaff=(r)=>['ADMIN','DEWAN_GURU','KELOMPOK'].includes(r);

