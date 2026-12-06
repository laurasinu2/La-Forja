/* Campaign calendar, independent of browser and operating-system dates. */
const months=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
function monthName(settings,index){return settings.monthsPerYear===12?months[index]:('Mes '+(index+1));}
export function formatCampaignDay(s,day){
 if(!Number.isInteger(day)||day<1||day>100000000)return 'Sin fecha';
 const absolute=s.startMonth+Math.floor((day-1)/s.daysPerMonth);
 return ((day-1)%s.daysPerMonth+1)+' '+monthName(s,absolute%s.monthsPerYear)+' · Año '+(Math.floor(absolute/s.monthsPerYear)+1);
}
export function calendarMonth(s,offset){
 const first=offset*s.daysPerMonth+1,last=first+s.daysPerMonth-1,absolute=s.startMonth+offset,leading=(first-1)%7,gridStart=first-leading,length=Math.max(42,Math.ceil((leading+s.daysPerMonth)/7)*7);
 return {first,last,title:monthName(s,absolute%s.monthsPerYear)+' · Año '+(Math.floor(absolute/s.monthsPerYear)+1),days:Array.from({length},(_,i)=>gridStart+i)};
}
export function calendarDayItems(c,clock,day){
 const seconds=clock.settings.hoursPerDay*3600,items=[],seen=new Set();
 for(const e of c.calendarEvents||[])if(Number(e.day)===day){items.push({id:e.id,title:String(e.title||'Evento'),time:e.time||'',kind:'calendar'});seen.add('calendar:'+e.id);}
 for(const e of clock.events||[]){
  if(!e.enabled||seen.has(e.id)||!Number.isFinite(e.at))continue;
  const first=Math.floor(e.at/seconds)+1,diff=day-first;
  if(diff!==0&&!(e.repeatDays>0&&diff>0&&diff%e.repeatDays===0))continue;
  const t=e.at%seconds;items.push({id:e.id,title:String(e.title||'Acontecimiento'),time:String(Math.floor(t/3600)).padStart(2,'0')+':'+String(Math.floor(t/60)%60).padStart(2,'0'),kind:'scheduled'});
 }
 return items.sort((a,b)=>(a.time||'99:99').localeCompare(b.time||'99:99')||a.title.localeCompare(b.title,'es'));
}
