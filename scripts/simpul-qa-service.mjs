import http from 'node:http';
const roles={owner:'ADMIN',operator:'KELOMPOK',teacher:'DEWAN_GURU',viewer:'VIEWER'};
const id='00000000-0000-4000-8000-000000000021';
const active=new Set(Object.keys(roles));
const headers={'content-type':'application/json'};
const server=http.createServer(async(req,res)=>{
 const token=req.headers['x-aeroo-session'],role=active.has(token)?roles[token]:null;
 const url=new URL(req.url,'http://localhost');
 const chunks=[];for await(const part of req)chunks.push(part);
 let body={};try{body=JSON.parse(Buffer.concat(chunks).toString())}catch{}
 const send=(status,obj)=>{res.writeHead(status,headers);res.end(JSON.stringify(obj));};
 switch(url.pathname){
   case '/rest/v1/rpc/current_app_role': return send(200,role);
   case '/rest/v1/rpc/simpul_public_totals_v2':return send(200,{hadir:1,izin:0,alpa:0,belum:1,pertemuan:1,unexpected_secret:'must-not-expose'});
   case '/rest/v1/rpc/get_current_app_user':return send(200,role?[{id,role,active:true,username:'qa',display_name:'QA Fiktif'}]:[]);
   case '/rest/v1/user_audience_scopes':case '/rest/v1/user_permissions':case '/rest/v1/user_class_scopes':return send(200,[]);
   case '/rest/v1/rpc/login_app_audited':{
     if(body.p_username!=='qa-fiktif'||body.p_password!=='qa-fixture-only')return send(200,[]);
     active.add('owner');return send(200,[{user_id:id,username:'qa',display_name:'QA Fiktif',role:'ADMIN',token:'owner'}]);
   }
   case '/rest/v1/rpc/logout_app':if(!role)return send(200,false);active.delete(token);return send(200,true);
   case '/rest/v1/levels':if(req.method==='POST')return role==='ADMIN'?send(201,{id,name:body.name,sort_order:body.sort_order,active:true}):send(403,{message:'forbidden'});return send(200,[]);
   default:return send(404,{message:'Unsupported test fixture route'});
 }
});
server.listen(Number(process.env.SIMPUL_QA_DB_PORT??55442),'127.0.0.1');
