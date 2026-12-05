/* Shared guards and narrowly scoped propagation of actual status changes. */
const find=(a,id)=>(a||[]).find(x=>x.id===id);
const check=(v,m)=>{if(!v)throw Error(m);};
export function requirementsMet(c,keys,mode='all'){
 if(keys!=null&&!Array.isArray(keys))return false;
 const checks=(keys||[]).map(k=>{
  if(typeof k!=='string')return false;
  if(k.startsWith('m:'))return find(c.diary?.missions,k.slice(2))?.status==='completed';
  if(k.startsWith('e:'))return find(c.history?.events,k.slice(2))?.status==='occurred';
  if(k.startsWith('h:')){const [,m,h]=k.split(':');return find(find(c.diary?.missions,m)?.milestones,h)?.status==='completed';}return false;
 });
 return !checks.length||(mode==='any'?checks.some(Boolean):checks.every(Boolean));
}
export function guardStoryStatus(c,kind,r,value){
 if(kind==='historyEvents'&&['occurred','inProgress','available'].includes(value))check(requirementsMet(c,(r.requirementIds||[]).map(id=>'e:'+id),r.requirementMode),'Requisitos del suceso pendientes');
 if(kind==='missions'){
  if(['available','active','completed'].includes(value))check(requirementsMet(c,r.appearRequirements,r.appearMode),'Requisitos de aparición pendientes');
  if(['active','completed'].includes(value))check(requirementsMet(c,r.continueRequirements,r.continueMode),'Requisitos de continuación pendientes');
  if(value==='completed')check(requirementsMet(c,r.completeRequirements,r.completeMode)&&(r.milestones||[]).every(h=>h.optional||h.status==='completed'),'Requisitos o hitos obligatorios pendientes');
 }
 if(kind==='milestones'&&value==='completed')check(requirementsMet(c,r.requirements,r.requirementMode),'Requisitos del hito pendientes');
}
export function syncMissionStatus(c,m,at){
 const e=find(c.entries,m.entryId);if(e?.type!=='quests'||e.diaryMissionId!==m.id)return;
 const status=m.status==='completed'?'completed':m.status==='failed'?'failed':['active','info'].includes(m.status)?'active':'notStarted';
 if(e.status!==status){e.status=status;if(typeof at==='string'&&Object.hasOwn(e,'updatedAt'))e.updatedAt=at;}
}
export function dependentTransitions(c,ref){
 const key=ref.kind==='historyEvents'?'e:'+ref.id:ref.kind==='missions'?'m:'+ref.id:ref.kind==='milestones'?'h:'+ref.owner+':'+ref.id:null;
 if(!key)return [];
 const out=[];
 for(const e of c.history?.events||[]){
  if(ref.kind!=='historyEvents'||!(e.requirementIds||[]).includes(ref.id)||!['locked','available','inProgress'].includes(e.status))continue;
  const met=requirementsMet(c,e.requirementIds.map(id=>'e:'+id),e.requirementMode),value=met?(e.status==='inProgress'?'inProgress':'available'):'locked';
  if(value!==e.status)out.push({ref:{campaignId:c.id,kind:'historyEvents',owner:'',id:e.id},value});
 }
 for(const m of c.diary?.missions||[]){
  if(!['undiscovered','available','active','info'].includes(m.status)||![...(m.appearRequirements||[]),...(m.continueRequirements||[])].includes(key))continue;
  const appear=requirementsMet(c,m.appearRequirements,m.appearMode),cont=requirementsMet(c,m.continueRequirements,m.continueMode);
  const value=m.status==='undiscovered'?(appear?'available':'undiscovered'):m.status==='available'?(appear?'available':m.allowEarlyDiscovery?'info':'undiscovered'):appear&&cont?'active':'info';
  if(value!==m.status)out.push({ref:{campaignId:c.id,kind:'missions',owner:'',id:m.id},value});
 }
 return out;
}

export function uniqueStoryMarkers(c){
 const rows=(c.atlas?.scenes||[]).flatMap(s=>(s.markers||[]).map(m=>({id:m.id,sceneId:s.id,label:(s.name||s.id)+' · '+(m.name||m.alias||m.id)})));
 const counts=new Map();for(const r of rows)counts.set(r.id,(counts.get(r.id)||0)+1);
 return rows.filter(r=>counts.get(r.id)===1);
}
export function syncDiaryMarkerRefs(c,missionId,milestoneId,ids){
 const selected=new Set(ids);
 for(const s of c.atlas?.scenes||[])for(const m of s.markers||[]){
  const before=m.diaryRefs||[];check(Array.isArray(before),'Formato de vínculos Atlas no compatible');
  const matches=r=>r?.missionId===missionId&&(r.milestoneId||'')===milestoneId;
  if(selected.has(m.id)){
   if(!before.some(matches))m.diaryRefs=[...before,{missionId,milestoneId}];
  }else if(before.some(matches))m.diaryRefs=before.filter(r=>!matches(r));
 }
}

// Completion dependency graph. Any-mode alternatives are treated conservatively:
// do not introduce structural cycles even if another branch might be satisfiable.
function dependencyGraph(c){
 const nodes=new Map();
 function add(key,label,requirements){check(!nodes.has(key),'Identificador narrativo ambiguo: '+key);nodes.set(key,{label,edges:new Set(requirements)});}
 const list=v=>Array.isArray(v)?v.filter(x=>typeof x==='string'):[];
 for(const e of c.history?.events||[])add('e:'+e.id,e.title||e.id,list(e.requirementIds).map(id=>'e:'+id));
 for(const m of c.diary?.missions||[]){
  add('m:'+m.id,m.title||m.id,[...list(m.appearRequirements),...list(m.continueRequirements),...list(m.completeRequirements),...(m.milestones||[]).filter(h=>!h.optional).map(h=>'h:'+m.id+':'+h.id)]);
  for(const h of m.milestones||[])add('h:'+m.id+':'+h.id,(m.title||m.id)+' / '+(h.title||h.id),list(h.requirements));
 }
 return nodes;
}
export function guardNewStoryCycles(before,after){
 const old=dependencyGraph(before),next=dependencyGraph(after);
 for(const [from,node] of next)for(const to of node.edges){
  if(old.get(from)?.edges.has(to)||!next.has(to))continue;
  const previous=new Map([[to,null]]),stack=[to];
  while(stack.length){
   const key=stack.pop();
   if(key===from){
    const path=[];let k=key;while(k!==null){path.push(next.get(k)?.label||k);k=previous.get(k);}
    path.reverse();throw Error('Dependencia circular: '+[node.label,...path].join(' → '));
   }
   for(const target of next.get(key)?.edges||[])if(next.has(target)&&!previous.has(target)){previous.set(target,key);stack.push(target);}
  }
 }
}
