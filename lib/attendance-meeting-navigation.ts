import type {RecapMeeting} from './attendance-trends';
export type MeetingMeta={id:string;title:string;date:string;time?:string|null;audience:string;class_name:string;level_name:string;state:string};
export type CalendarMeeting=RecapMeeting & {time?:string|null;level_name?:string;state?:string;included:boolean;scheduled:boolean};
export type Counts={H:number;I:number;A:number;pending:number};
export function monthCalendar(month:string):(string|null)[]{
 const [year,m]=month.split('-').map(Number);
 if(!Number.isInteger(year)||m<1||m>12)return [];
 const first=new Date(Date.UTC(year,m-1,1)),last=new Date(Date.UTC(year,m,0)).getUTCDate();
 return [...Array((first.getUTCDay()+6)%7).fill(null),...Array.from({length:last},(_,i)=>month+'-'+String(i+1).padStart(2,'0'))];
}
export function participantCounts(rows:{status:'H'|'I'|'A'|null}[]):Counts{
 return rows.reduce<Counts>((out,r)=>{out[r.status==='H'||r.status==='I'||r.status==='A'?r.status:'pending']++;return out},{H:0,I:0,A:0,pending:0});
}
export function countsMatch(a:Counts,b:Counts){return a.H===b.H&&a.I===b.I&&a.A===b.A&&a.pending===b.pending}
export function calendarMeetings(recorded:RecapMeeting[],metadata:MeetingMeta[],today:string,successfulMonths:string[]):CalendarMeeting[]{
 const normalized=metadata.map(x=>({...x,date:String(x.date||'').slice(0,10)})).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x.date));
 const byId=new Map(normalized.map(x=>[x.id,x]));
 const included=new Set(recorded.map(x=>x.id));
 const result:CalendarMeeting[]=recorded.map(r=>({...byId.get(r.id),...r,included:true,scheduled:false}));
 for(const m of normalized){
  if(included.has(m.id)||m.state==='CANCELLED'||!successfulMonths.includes(m.date.slice(0,7)))continue;
  result.push({...m,total:0,summary:{H:0,I:0,A:0,pending:0},included:false,scheduled:m.date>today});
 }
 return result.sort((a,b)=>b.date.localeCompare(a.date)||String(a.time||'').localeCompare(String(b.time||''))||a.title.localeCompare(b.title,'id')||a.id.localeCompare(b.id));
}
