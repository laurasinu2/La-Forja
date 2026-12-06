/* Phase 4: deterministic campaign clock; no wall-clock or DOM dependencies. */
export const SPEEDS=Object.freeze({conversation:1,interior:6,exploration:24,travel:60,fastTravel:144});
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const clone=v=>structuredClone(v);
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const MAX=Number.MAX_SAFE_INTEGER;
export function defaultClock(campaign){
 const calendar=campaign.gameCalendar||{};
 const settings={hoursPerDay:24,daysPerMonth:calendar.daysPerMonth??30,startMonth:calendar.startMonth??0,monthsPerYear:12,speeds:{...SPEEDS},roundSeconds:6,dawnHour:6,duskHour:20};
 const day=calendar.currentDay??1;check(integer(day,1,100000000),'Invalid campaign day');
 return validateClock({version:1,seconds:(day-1)*86400+8*3600,settings,activity:'exploration',events:[],pending:[],history:[]});
}
export function daySeconds(settings){return settings.hoursPerDay*3600;}
export function timestamp(settings,day,hour=0,minute=0,second=0){
 check(integer(day,1,100000000)&&integer(hour,0,settings.hoursPerDay-1)&&integer(minute,0,59)&&integer(second,0,59),'Invalid campaign date');
 const value=(day-1)*daySeconds(settings)+hour*3600+minute*60+second;
 check(Number.isSafeInteger(value),'Clock overflow');return value;
}
export function clockDate(clock){
 const s=clock.settings,day=Math.floor(clock.seconds/daySeconds(s))+1,t=clock.seconds%daySeconds(s);
 const monthOffset=Math.floor((day-1)/s.daysPerMonth),absolute=s.startMonth+monthOffset;
 return {day,hour:Math.floor(t/3600),minute:Math.floor(t/60)%60,second:t%60,dayOfMonth:(day-1)%s.daysPerMonth+1,month: absolute%s.monthsPerYear+1,year:Math.floor(absolute/s.monthsPerYear)+1,fraction:t/daySeconds(s),night:t<s.dawnHour*3600||t>=s.duskHour*3600};
}
export function validateClock(v){
 check(v?.version===1&&integer(v.seconds,0,MAX),'Invalid clock');
 const s=v.settings;
 check(s&&integer(s.hoursPerDay,2,48)&&integer(s.daysPerMonth,1,366)&&integer(s.monthsPerYear,1,48)&&integer(s.startMonth,0,s.monthsPerYear-1)&&integer(s.roundSeconds,1,600),'Invalid calendar settings');
 check(integer(s.dawnHour,0,s.hoursPerDay-1)&&integer(s.duskHour,s.dawnHour+1,s.hoursPerDay),'Invalid daylight settings');
 check(s.speeds&&Object.keys(SPEEDS).every(k=>Number.isFinite(s.speeds[k])&&s.speeds[k]>=0&&s.speeds[k]<=10000),'Invalid speeds');
 check(Object.hasOwn(SPEEDS,v.activity)&&Array.isArray(v.events)&&Array.isArray(v.pending)&&Array.isArray(v.history),'Invalid clock state');
 const ids=new Set();
 for(const e of v.events){
  check(typeof e.id==='string'&&e.id&&!ids.has(e.id)&&typeof e.title==='string'&&e.title.trim()&&typeof e.description==='string','Invalid event');ids.add(e.id);
  check(integer(e.at,0,MAX)&&integer(e.repeatDays,0,1000000)&&typeof e.blocking==='boolean'&&typeof e.enabled==='boolean'&&(e.nextAt===null||integer(e.nextAt,e.at,MAX)),'Invalid event schedule');
  check(e.nextAt===null||e.nextAt>=v.seconds,'Past unresolved event');
 }
 const keys=new Set();
 for(const p of v.pending){check(typeof p.key==='string'&&!keys.has(p.key)&&typeof p.eventId==='string'&&typeof p.title==='string'&&integer(p.at,0,v.seconds)&&typeof p.blocking==='boolean','Invalid pending event');keys.add(p.key);}
 return clone(v);
}
export function clockForCampaign(campaign){return campaign.forjaTime?validateClock(campaign.forjaTime):defaultClock(campaign);}
export function configureClock(clock,patch){
 const v=validateClock(clock),settings={...v.settings,...patch,speeds:{...v.settings.speeds,...(patch.speeds||{})}};
 // Changing day length after initialization would reinterpret old timestamps.
 check(settings.hoursPerDay===v.settings.hoursPerDay,'Day length is locked after initialization');
 v.settings=settings;v.history.push({kind:'settings',at:v.seconds});return validateClock(v);
}
export function setActivity(clock,activity){
 const v=validateClock(clock);check(Object.hasOwn(SPEEDS,activity),'Invalid activity');v.activity=activity;return v;
}
export function addEvent(clock,event){
 const v=validateClock(clock);
 check(integer(event.at,v.seconds,MAX),'Cannot schedule an event in the past');
 v.events.push({...clone(event),nextAt:event.at,enabled:true});
 return validateClock(v);
}
export function disableEvent(clock,id){
 const v=validateClock(clock),e=v.events.find(e=>e.id===id);check(e,'Unknown event');
 e.enabled=false;e.nextAt=null;v.history.push({kind:'disabled',eventId:id,at:v.seconds});return validateClock(v);
}
export function acknowledge(clock,key){
 const v=validateClock(clock),p=v.pending.find(p=>p.key===key);check(p,'Unknown occurrence');
 v.pending=v.pending.filter(p=>p.key!==key);v.history.push({kind:'acknowledged',key,at:v.seconds});return v;
}
export function advanceClock(clock,seconds,reason='manual'){
 const v=validateClock(clock);check(integer(seconds,0,MAX-v.seconds),'Invalid time advance');
 if(v.pending.some(p=>p.blocking))return {clock:v,advanced:0,remaining:seconds,stopped:true};
 const start=v.seconds,target=start+seconds;
 let stop=false,processed=0;
 while(true){
  const due=v.events.filter(e=>e.enabled&&e.nextAt!==null&&e.nextAt<=target).sort((a,b)=>a.nextAt-b.nextAt||a.id.localeCompare(b.id));
  if(!due.length)break;
  const at=due[0].nextAt;
  for(const e of due.filter(e=>e.nextAt===at)){
   check(++processed<=1000,'Too many events; use smaller jumps');
   const key=JSON.stringify([e.id,at]);
   v.pending.push({key,eventId:e.id,at,title:e.title,description:e.description,blocking:e.blocking});
   v.history.push({kind:'eventDue',key,eventId:e.id,at});
   const next=e.repeatDays?at+e.repeatDays*daySeconds(v.settings):null;
   check(next===null||Number.isSafeInteger(next),'Event recurrence overflow');e.nextAt=next;
   if(e.blocking)stop=true;
  }
  if(stop){v.seconds=at;break;}
 }
 if(!stop)v.seconds=target;
 if(v.seconds!==start){
  const last=v.history.at(-1);
  if(reason==='auto'&&last?.kind==='advance'&&last.reason==='auto'&&last.to===start){last.to=v.seconds;last.at=v.seconds;}
  else v.history.push({kind:'advance',reason,from:start,to:v.seconds,at:v.seconds});
 }
 return {clock:validateClock(v),advanced:v.seconds-start,remaining:target-v.seconds,stopped:stop};
}
export function advanceRound(clock){return advanceClock(clock,clock.settings.roundSeconds,'combatRound');}
export function waitUntil(clock,hour){
 check(integer(hour,0,clock.settings.hoursPerDay-1),'Invalid target hour');
 const day=daySeconds(clock.settings),now=clock.seconds%day,target=hour*3600;
 return advanceClock(clock,(target-now+day)%day||day,'wait');
}
// Legacy calendar is retained. Untimed and past records are shown separately, never auto-fired.
export function legacyReminders(campaign,clock){
 return (campaign.calendarEvents||[]).map(e=>{
  let at=null;const m=/^(\d{2}):(\d{2})$/.exec(e.time||'');
  if(m&&integer(e.day,1,100000000)&&Number(m[1])<clock.settings.hoursPerDay&&Number(m[2])<60)at=timestamp(clock.settings,e.day,+m[1],+m[2]);
  return {id:e.id,title:String(e.title||''),description:String(e.description||''),day:e.day,time:e.time||'',at,entryId:e.entryId||''};
 });
}
export function importReminder(clock,reminder){
 check(reminder.at!==null,'An untimed reminder needs an explicit hour');
 return addEvent(clock,{id:'calendar:'+reminder.id,title:reminder.title,description:reminder.description,at:reminder.at,repeatDays:0,blocking:false});
}

/* Legacy dated notes are independent of scheduled clock occurrences. */
export function planCalendarReminder(campaign,op){
 const c=structuredClone(campaign),clock=clockForCampaign(c);
 check(op&&['create','edit'].includes(op.action)&&typeof op.id==='string'&&op.id&&op.id.length<=200,'Operación de calendario inválida');
 check(c.calendarEvents===undefined||Array.isArray(c.calendarEvents),'Formato antiguo de calendario no compatible');
 c.calendarEvents??=[];const existing=c.calendarEvents.find(e=>e.id===op.id);
 check(op.action==='create'?!existing:!!existing,'ID de calendario inválido');
 const p=op.patch;
 check(p&&Object.keys(p).every(k=>['day','time','title','description','entryId'].includes(k)),'Campo de calendario inválido');
 const record={...(existing||{id:op.id,day:clockDate(clock).day,time:'',title:'',description:'',entryId:''}),...p};
 check(integer(record.day,1,100000000),'Día de campaña inválido');
 check(typeof record.title==='string'&&record.title.trim()&&record.title.trim().length<=180,'Título obligatorio (máximo 180 caracteres)');
 check(typeof record.description==='string'&&record.description.length<=12000,'Descripción inválida');
 const time=/^(\d{2}):(\d{2})$/.exec(record.time);
 check(record.time===''||time&&+time[1]<clock.settings.hoursPerDay&&+time[2]<60,'Hora inválida');
 if(!existing||Object.hasOwn(p,'entryId'))check(typeof record.entryId==='string'&&(!record.entryId||(c.entries||[]).some(e=>e.id===record.entryId)),'Ficha de calendario no válida');
 if(!existing||Object.hasOwn(p,'title'))record.title=record.title.trim();
 if(existing)Object.assign(existing,record);else c.calendarEvents.push(record);
 return {campaign:c,ref:{campaignId:c.id,kind:'calendarEvents',owner:'',id:op.id}};
}
