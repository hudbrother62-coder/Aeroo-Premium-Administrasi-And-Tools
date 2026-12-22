'use strict';
const hasScope=(m,{slug,classId,levelId})=>Boolean((m.effective??m.active)&&m.categories?.slug===slug&&(!classId||m.class_id===classId)&&(!levelId||m.level_id===levelId));
function agendaOptions({audience,slug,levelId,classId,activities,classes,levels,people}){
  const scopedClasses=classes.filter(k=>k.audience===audience&&k.active!==false);
  const levelIds=new Set(scopedClasses.map(k=>k.level_id).filter(Boolean));
  for(const p of people)for(const m of p.member_memberships??[])if(hasScope(m,{slug})&&m.level_id)levelIds.add(m.level_id);
  return {
   activities:activities.filter(a=>a.audience===audience&&a.active!==false),
   levels:levels.filter(l=>l.active!==false&&levelIds.has(l.id)),
   classes:scopedClasses.filter(k=>!levelId||k.level_id===levelId),
   people:people.filter(p=>p.status!=='INACTIVE'&&p.member_memberships?.some(m=>hasScope(m,{slug,classId,levelId}))),
  };
}
module.exports={agendaOptions};
