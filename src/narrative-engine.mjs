/* Phase 5: deterministic rules; changes are planned on a copy, never on live data. */
import {entityKey,entityRef} from './entities.mjs';
import {guardStoryStatus,syncMissionStatus,dependentTransitions} from './story-sync.mjs';
const clone=v=>structuredClone(v),check=(ok,msg)=>{if(!ok)throw Error(msg);};
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const STATUS={missions:['undiscovered','available','active','info','completed','failed'],historyEvents:['locked','available','inProgress','occurred','discarded'],milestones:['pending','active','completed','failed','info']};
export const STATUS_OPTIONS=Object.freeze(Object.fromEntries(Object.entries(STATUS).map(([k,v])=>[k,Object.freeze(v)])));
const record=(c,r)=>{
 check(r&&r.campaignId===c.id,'Reference outside campaign');entityKey(r);
 const find=(a,id)=>(a||[]).find(x=>x.id===id);
 const maps={entries:c.entries,scenes:c.atlas?.scenes,missions:c.diary?.missions,historyEvents:c.history?.events,characters:c.world?.characters,creatures:c.world?.creatures,organisations:c.world?.organisations};
 const item=r.kind==='markers'?find(find(c.atlas?.scenes,r.owner)?.markers,r.id):r.kind==='milestones'?find(find(c.diary?.missions,r.owner)?.milestones,r.id):find(own(maps,r.kind)?maps[r.kind]:[],r.id);
 check(item,'Unknown entity: '+r.kind);return item;
};
export function emptyNarrative(){return {version:1,rules:[],flags:[],unlocks:[],pending:[],receipts:[],history:[]};}
export function narrativeFor(c){return clone(c.forjaNarrative??emptyNarrative());}
const string=(v)=>typeof v==='string'&&v.trim().length>0&&v.length<=200;
const boolean=v=>typeof v==='boolean';
const flag=(d,key)=>d.flags.find(f=>f.key===key)?.value??false;
function validateCondition(c,x,depth=0){
 check(x&&depth<=8,'Invalid or deeply nested condition');
 if(x.op==='all'||x.op==='any'){check(Array.isArray(x.items)&&x.items.length<=50,'Invalid condition group');for(const i of x.items)validateCondition(c,i,depth+1);return;}
 if(x.op==='not'){validateCondition(c,x.item,depth+1);return;}
 if(x.op==='flag'){check(string(x.key)&&boolean(x.value),'Invalid flag condition');return;}
 if(x.op==='status'){record(c,x.ref);check(STATUS[x.ref.kind]?.includes(x.value),'Invalid status condition');return;}
 if(x.op==='discovered'){record(c,x.ref);check(x.ref.kind==='scenes'&&boolean(x.value),'Invalid discovery condition');return;}
 if(x.op==='unlocked'){record(c,x.ref);check(['scenes','markers'].includes(x.ref.kind)&&boolean(x.value),'Invalid unlock condition');return;}
 throw Error('Unsupported condition');
}
function unlocked(c,d,r){
 const v=record(c,r);const override=d.unlocks.find(x=>entityKey(x.ref)===entityKey(r));
 const met=id=>!id||c.history?.events?.some(e=>e.id===id&&e.status==='occurred');
 if(override? !override.value:!met(v.unlockEventId))return false;
 if(r.kind==='scenes'){let p=v.parentSceneId;const seen=new Set([v.id]);while(p){if(seen.has(p))return false;seen.add(p);const parent=c.atlas?.scenes?.find(s=>s.id===p);if(!parent)return false;const forced=d.unlocks.find(x=>entityKey(x.ref)===entityKey(entityRef(c.id,'scenes',p)));if(forced? !forced.value:!met(parent.unlockEventId))return false;p=parent.parentSceneId;}}
 return true;
}
export function evaluateCondition(c,d,x){
 validateCondition(c,x);
 const go=q=>{switch(q.op){case'all':return q.items.every(go);case'any':return q.items.some(go);case'not':return !go(q.item);case'flag':return flag(d,q.key)===q.value;case'status':return record(c,q.ref).status===q.value;case'discovered':return Boolean(record(c,q.ref).discovered)===q.value;case'unlocked':return unlocked(c,d,q.ref)===q.value;}};
 return go(x);
}
function validateAction(c,a){
 check(a,'Invalid action');
 if(a.type==='flag'){check(string(a.key)&&boolean(a.value),'Invalid flag action');return;}
 if(a.type==='notice'){check(typeof a.text==='string'&&a.text.trim()&&a.text.length<=8000,'Invalid notice');return;}
 record(c,a.ref);
 if(a.type==='status'){check(STATUS[a.ref.kind]?.includes(a.value),'Invalid status action');return;}
 if(a.type==='discover'){check(a.ref.kind==='scenes'&&boolean(a.value),'Invalid discovery action');return;}
 if(a.type==='unlock'){check(['scenes','markers'].includes(a.ref.kind)&&boolean(a.value),'Invalid unlock action');return;}
 throw Error('Unsupported action');
}
export function validateRule(c,r){
 check(r&&string(r.id)&&string(r.title)&&boolean(r.enabled)&&boolean(r.once)&&['auto','confirm'].includes(r.mode),'Invalid rule');
 const t=r.trigger;check(t&&['manual','clock','status'].includes(t.type),'Invalid trigger');
 if(t.type==='clock')check(string(t.eventId)&&c.forjaTime?.events?.some(e=>e.id===t.eventId),'Unknown clock event');
 if(t.type==='status'){record(c,t.ref);check(STATUS[t.ref.kind]?.includes(t.value),'Invalid status trigger');}
 validateCondition(c,r.condition);
 check(Array.isArray(r.actions)&&r.actions.length>0&&r.actions.length<=50,'Rule needs 1–50 actions');r.actions.forEach(a=>validateAction(c,a));
 return clone(r);
}
export function validateNarrative(c,d){
 check(d?.version===1&&['rules','flags','unlocks','pending','receipts','history'].every(k=>Array.isArray(d[k])),'Invalid narrative state');
 const unique=(arr,key)=>{const s=new Set();for(const item of arr){const k=key(item);check(typeof k==='string'&&k&&!s.has(k),'Duplicate narrative key');s.add(k);}};
 unique(d.rules,r=>r.id);unique(d.flags,f=>f.key);unique(d.unlocks,u=>entityKey(u.ref));unique(d.pending,p=>p.id);unique(d.receipts,r=>r.id);
 d.rules.forEach(r=>validateRule(c,r));d.flags.forEach(f=>check(string(f.key)&&boolean(f.value),'Invalid flag'));
 d.unlocks.forEach(u=>validateAction(c,{type:'unlock',...u}));
 for(const p of d.pending){check(p.rule&&p.signal&&p.id===receiptId(p.rule,p.signal),'Invalid pending approval');validateRule(c,p.rule);}
 return clone(d);
}
const receiptId=(r,s)=>JSON.stringify([r.id,s.key]);
const matches=(r,s)=>r.trigger.type===s.type&&(s.type==='manual'?r.id===s.ruleId:s.type==='clock'?r.trigger.eventId===s.eventId:entityKey(r.trigger.ref)===entityKey(s.ref)&&r.trigger.value===s.value);
function setValue(list,key,value,field){const i=list.findIndex(x=>field(x)===key);if(i<0)list.push(value);else list[i]=value;}
function log(d,kind,rule,signal,extra={}){d.history.push({kind,ruleId:rule.id,title:rule.title,signalKey:signal.key,at:signal.at??null,...extra});}
function execute(c,d,r,s,queue,root){
 const changes=[];
 for(const a of r.actions){
  if(a.type==='notice'){changes.push({type:a.type,text:a.text});continue;}
  if(a.type==='flag'){const before=flag(d,a.key);setValue(d.flags,a.key,{key:a.key,value:a.value},x=>x.key);changes.push({type:a.type,key:a.key,before,after:a.value});continue;}
  const item=record(c,a.ref);
  if(a.type==='unlock'){const before=unlocked(c,d,a.ref);setValue(d.unlocks,entityKey(a.ref),{ref:a.ref,value:a.value},x=>entityKey(x.ref));changes.push({type:a.type,ref:a.ref,before,after:a.value});continue;}
  const field=a.type==='discover'?'discovered':'status',before=item[field]??null;
  if(a.type==='status'&&before!==a.value)guardStoryStatus(c,a.ref.kind,item,a.value);
  item[field]=a.value;if(a.type==='status'&&before!==a.value&&a.ref.kind==='missions')syncMissionStatus(c,item,s.at);changes.push({type:a.type,ref:a.ref,before,after:a.value});
  if(a.type==='status'&&before!==a.value)queue.push({type:'status',ref:a.ref,value:a.value,key:JSON.stringify([root,r.id,entityKey(a.ref),a.value]),at:s.at});
 }
 log(d,'applied',r,s,{changes});return changes;
}
function drain(c,d,queue,root,used=new Set()){
 let count=0;
 while(queue.length){
  check(++count<=500,'Narrative cascade limit exceeded; nothing saved');
  const s=queue.shift();
  if(s.type==='status'){
   const item=record(c,s.ref);
   // Ignore superseded signals, but preserve explicit rule cycle detection.
   if(item.status===s.value){
    if(s.ref.kind==='missions')syncMissionStatus(c,item,s.at);
    for(const t of dependentTransitions(c,s.ref)){
     const target=record(c,t.ref),before=target.status;guardStoryStatus(c,t.ref.kind,target,t.value);target.status=t.value;
     if(typeof s.at==='string'&&own(target,'updatedAt'))target.updatedAt=s.at;
     if(t.ref.kind==='missions')syncMissionStatus(c,target,s.at);
     d.history.push({kind:'automaticStatus',title:target.title||target.name||t.ref.id,ref:t.ref,before,after:t.value,changes:[{type:'status',ref:t.ref,before,after:t.value}],signalKey:s.key,at:s.at??null});
     queue.push({type:'status',ref:t.ref,value:t.value,key:JSON.stringify([root,'automatic',entityKey(t.ref),t.value]),at:s.at});
    }
   }
  }
  for(const r of d.rules){
   if(!r.enabled||!matches(r,s))continue;
   const id=receiptId(r,s);
   if(d.receipts.some(x=>x.id===id))continue;
   if(used.has(r.id)){d.receipts.push({id,ruleId:r.id,outcome:'cycle'});log(d,'cyclePrevented',r,s);continue;}
   if(r.once&&(d.receipts.some(x=>x.ruleId===r.id&&x.outcome==='applied')||d.pending.some(p=>p.rule.id===r.id))){d.receipts.push({id,ruleId:r.id,outcome:'once'});continue;}
   if(!evaluateCondition(c,d,r.condition)){d.receipts.push({id,ruleId:r.id,outcome:'conditions'});log(d,'conditionsNotMet',r,s);continue;}
   used.add(r.id);
   if(r.mode==='confirm'){d.pending.push({id,rule:clone(r),signal:clone(s),root,visited:[...used]});d.receipts.push({id,ruleId:r.id,outcome:'pending'});log(d,'approvalRequested',r,s);}
   else{execute(c,d,r,s,queue,root);d.receipts.push({id,ruleId:r.id,outcome:'applied'});}
  }
 }
}
export function planSignal(campaign,signal){
 const c=clone(campaign),d=validateNarrative(c,narrativeFor(c));
 check(signal&&typeof signal.key==='string'&&signal.key.length>0&&signal.key.length<=4096&&['manual','clock','status'].includes(signal.type),'Invalid signal');
 if(signal.type==='manual')check(d.rules.some(r=>r.id===signal.ruleId&&r.trigger.type==='manual'),'Unknown manual rule');
 if(signal.type==='status')record(c,signal.ref);
 const start=d.history.length;drain(c,d,[clone(signal)],signal.key);c.forjaNarrative=d;
 return {campaign:c,changes:d.history.slice(start)};
}
export function decideApproval(campaign,id,approve){
 const c=clone(campaign),d=validateNarrative(c,narrativeFor(c)),p=d.pending.find(p=>p.id===id);check(p&&boolean(approve),'Unknown approval');
 const start=d.history.length;d.pending=d.pending.filter(x=>x.id!==id);const receipt=d.receipts.find(x=>x.id===id);check(receipt?.outcome==='pending','Approval already handled');
 if(!approve){receipt.outcome='rejected';log(d,'rejected',p.rule,p.signal);}
 else if(!evaluateCondition(c,d,p.rule.condition)){receipt.outcome='conditions';log(d,'conditionsChanged',p.rule,p.signal);}
 else{const queue=[];const root=p.root??p.signal.key;execute(c,d,p.rule,p.signal,queue,root);receipt.outcome='applied';drain(c,d,queue,root,new Set([...(p.visited||[]),p.rule.id]));}
 c.forjaNarrative=d;return {campaign:c,changes:d.history.slice(start)};
}
// On clock save only process newly recorded occurrences, including acknowledged notices.
export function planClockRules(campaign,nextClock){
 const c=clone(campaign),previous=new Set((c.forjaTime?.history||[]).filter(h=>h.kind==='eventDue').map(h=>h.key));
 c.forjaTime=clone(nextClock);
 if(!c.forjaNarrative)return {campaign:c,changes:[]};
 let next=c,changes=[];
 for(const h of nextClock.history){if(h.kind!=='eventDue'||previous.has(h.key))continue;previous.add(h.key);
  const result=planSignal(next,{type:'clock',eventId:h.eventId,key:'clock:'+h.key,at:h.at});next=result.campaign;changes.push(...result.changes);
 }
 return {campaign:next,changes};
}
export function saveRuleDraft(campaign,rule){
 const c=clone(campaign),d=validateNarrative(c,narrativeFor(c)),r=validateRule(c,rule);
 check(!d.pending.some(p=>p.rule.id===r.id),'Resolve pending approval before editing');
 setValue(d.rules,r.id,r,x=>x.id);c.forjaNarrative=d;return c;
}
export function setRuleEnabled(campaign,id,enabled){
 const c=clone(campaign),d=validateNarrative(c,narrativeFor(c)),r=d.rules.find(r=>r.id===id);check(r&&boolean(enabled),'Unknown rule');r.enabled=enabled;c.forjaNarrative=d;return c;
}
export function overrideFor(campaign,ref){return narrativeFor(campaign).unlocks.find(u=>entityKey(u.ref)===entityKey(ref))?.value;}
