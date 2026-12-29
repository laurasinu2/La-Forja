import {nextStep} from './mission-tracker.mjs?v=mission-track-1';
import {clockForCampaign,clockDate,acknowledge} from './campaign-clock.mjs';
import {saveClock} from './clock-service.mjs';
import {saveCombat} from './combat-service.mjs?v=compact-turns-1';
import {commitNarrative} from './narrative-service.mjs';
import {entityRef} from './entities.mjs';
import {entityLink} from './developer-model.mjs';
import {sessionMissions,sessionCombat,sessionClock,diceResult,quickLog,formulaResult,rollText,rollFormula} from './play-model.mjs';
import {saveSessionRoll,saveSessionDetails} from './play-service.mjs';
const $=id=>document.getElementById(id);
function text(el,s,tag='p'){const n=document.createElement(tag);n.textContent=s;el.append(n);return n;}
function button(el,label,fn,disabled=false){const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=disabled;b.onclick=fn;el.append(b);return b;}
function link(el,label,url){const a=document.createElement('a');a.textContent=label;a.href=url;el.append(a);}
function randomDie(sides){const max=2**32-(2**32%sides),v=new Uint32Array(1);do{crypto.getRandomValues(v);}while(v[0]>=max);return v[0]%sides+1;}
const labels={undiscovered:'Sin descubrir',available:'Disponible',active:'En curso',info:'Información',completed:'Completada',failed:'Fallida',pending:'Pendiente'};
function missionCard(m,url,toggle){
 const card=document.createElement('article'),steps=m.milestones;
 const finished=['completed','failed'].includes(m.status);
 const current=finished?null:nextStep(m);
 const done=steps.filter(h=>h.status==='completed').length;
 card.className='desk-mission'+(m.pinned?' is-pinned':'');
 const meta=text(card,'','div');meta.className='desk-meta';
 text(meta,labels[m.status]||'Pendiente','span');
 if(m.pinned)text(meta,'⚑ Fijada','span');
 if(steps.length)text(meta,done+' / '+steps.length+' hitos','small');
 link(card,m.title,url);
 if(steps.length){
  const progress=text(card,'','progress');progress.max=steps.length;progress.value=done;
  progress.setAttribute('aria-label','Hitos completados');
  const list=text(card,'','ol');
  for(const h of steps){
   const item=text(list,'','li');
   const state=h===current?'current':h.status||'pending';
   item.dataset.state=state;
   const label=state==='current'?'Objetivo actual':state==='completed'?'Completado':state==='failed'?'Fallido':labels[state]||'Pendiente';
   item.title=label;
   const icon=text(item,({current:'◆',completed:'✓',failed:'×'})[state]||'○','span');
   icon.setAttribute('aria-label',label);
   const body=text(item,'','div');
   if(state==='current'){item.setAttribute('aria-current','step');text(body,label,'small');}
   text(body,h.title,'span');
  }
 }else text(card,'Sin hitos definidos.','p');
 button(card,m.pinned?'Desfijar misión':'Fijar misión',toggle);
 return card;
}
export function createPlayDesk({getState,status,transact,navigate,showTool,finishBattle}){
 let running=false,last=0,fraction=0,saving=false,pendingClock=null,draft=[],draftKey='',noteScope='',noteBase='',noteDirty=false,deskTab='combat';
 function pause(){running=false;last=0;fraction=0;renderClock();}
 function renderClock(){
  const {campaign,busy}=getState();if(!campaign)return;
  const c=clockForCampaign(campaign),d=clockDate({...c,seconds:Math.floor(animationTime())}),combat=!!campaign.forjaCombat?.active,blocked=c.pending.some(p=>p.blocking);
  if(combat||blocked){running=false;last=0;fraction=0;}
  $('session-time').textContent='Día '+d.day+' · '+[d.hour,d.minute,d.second].map(v=>String(v).padStart(2,'0')).join(':')+(d.night?' ☾':' ☀');
  $('time-pointer').style.left=d.fraction*100+'%';$('playActivity').value=c.activity;
  $('playClockState').textContent=(combat?'Combate':blocked?'Aviso bloqueante':running?'En marcha':'Pausado')+' · ×'+c.settings.speeds[c.activity];
  const summary=$('playTurnSummary'),b=sessionCombat(c,getState().scene?.id);summary.hidden=!combat;summary.textContent=combat?'Ronda '+b.round+' · '+(b.participants.find(p=>p.id===b.currentId)?.name||'Sin turnos pendientes'):'';
  $('playNextTurn').hidden=!combat;$('playNextTurn').disabled=!b.here||blocked||busy||saving||(!b.currentId&&!b.remaining&&b.participants.every(p=>(p.joinsRound??1)<=b.round));$('playNextTurn').textContent=b.remaining?'Continuar ronda':'Terminar turno';
  $('playStart').disabled=running||combat||blocked||busy||saving||document.hidden;$('playPause').disabled=!running;
  for(const id of ['play15','playHour','playFour','playRest','playDawn','playDusk','playActivity'])$(id).disabled=combat||busy||saving||(id!=='playActivity'&&blocked);
 }
 async function run(fn,auto=false){
  if(saving||getState().busy||!getState().campaign)return false;
  if(!auto)pause();saving=true;renderClock();
  try{const ok=await transact(fn,{auto});if(!ok)pause();return ok;}catch(e){pause();status('Error: '+e.message);return false;}
  finally{saving=false;pendingClock=null;renderClock();}
 }
 async function clockOp(op,auto=false){const c=getState().campaign;if(!c)return false;try{const next=sessionClock(c,op);if(auto)pendingClock={campaignId:c.id,clock:next};return run((db,id,rev)=>saveClock(db,id,rev,next),auto);}catch(e){pause();status(e.message);return false;}}
 function renderNote(c){
  const current=c.session?.note??'',valid=typeof current==='string';
  if(noteScope!==c.id||!noteDirty){noteScope=c.id;noteBase=current;$('playNote').value=valid?current:'';noteDirty=false;}
  $('playNote').disabled=!valid;$('playNoteSave').disabled=!valid||!noteDirty||noteBase!==current;
  $('playNoteDiscard').disabled=!noteDirty;
  $('playNoteState').textContent=!valid?'Formato anterior no editable.':noteDirty?(noteBase!==current?'La nota guardada cambió. Descarta este borrador antes de editar.':'Nota sin guardar.'):'Nota privada de campaña.';
 }
 function render(){
  const {campaign:c,scene}=getState();if(!c)return;renderClock();
  const q=new URLSearchParams({campaign:c.id,scene:scene?.id||''});
  $('playCombatAdvanced').href='./forja-combat.html?'+q;$('advancedClock').href='./forja-clock.html?'+q+(document.body.dataset.atlasMode==='desarrollador'?'':'&mode=partida');
  const combat=sessionCombat(c,scene?.id),clock=clockForCampaign(c),host=$('playCombat');host.replaceChildren();
  const key=JSON.stringify([c.id,scene?.id]);if(draftKey!==key){draft=[];draftKey=key;}
  if(!combat.active){
   text(host,'Prepara los participantes de esta escena.');
   for(const p of draft){const row=document.createElement('article');text(row,p.name+' · Iniciativa '+p.initiative+' · PV '+p.hp);button(row,'Quitar',()=>{draft=draft.filter(x=>x.id!==p.id);render();});host.append(row);}
   button(host,'Añadir participante',()=>addParticipant(c,scene,combat));
   button(host,'Iniciar combate',async()=>{if(!draft.length||!scene)return;const ok=await run((db,id,rev)=>saveCombat(db,id,rev,{type:'start',sceneId:scene.id,participants:draft}));if(ok){draft=[];render();}},!draft.length||!scene);
  }
  else{
   text(host,'Ronda '+combat.round+(combat.remaining?' · quedan '+combat.remaining+' s':'')+(combat.here?'':' · otra escena'));
   if(!combat.here)button(host,'Ir a escena del combate',()=>navigate(combat.sceneId));
   button(host,combat.remaining?'Continuar ronda':'Terminar turno',()=>run((db,id,rev)=>saveCombat(db,id,rev,{type:'next'})),!combat.here||clock.pending.some(p=>p.blocking));
   button(host,'Añadir refuerzo',()=>addParticipant(c,scene,combat),!combat.here||!!combat.remaining);
   button(host,'Finalizar',()=>{if(finishBattle)return finishBattle();if(confirm('Finalizar combate?'))run((db,id,rev)=>saveCombat(db,id,rev,{type:'finish'}));},!combat.here||!!combat.remaining);
   for(const p of combat.participants){const row=document.createElement('article');if(p.id===combat.currentId)row.className='current';text(row,(p.id===combat.currentId?'▶ ':'')+p.name+' · '+p.initiative+' · PV '+p.hp+'/'+p.maxHp+(p.condition?' · '+p.condition:'')+(p.joinsRound>combat.round?' · Próxima ronda':''));
    button(row,'PV / estado',()=>{const hp=prompt('PV actuales',String(p.hp));if(hp===null||!hp.trim())return;const condition=prompt('Estado',p.condition);if(condition===null)return;run((db,id,rev)=>saveCombat(db,id,rev,{type:'update',id:p.id,hp:Number(hp),condition}));},!combat.here);button(row,'Retirar',()=>{if(confirm('Retirar participante?'))run((db,id,rev)=>saveCombat(db,id,rev,{type:'remove',id:p.id}));},!combat.here||p.id===combat.currentId||!!combat.remaining);host.append(row);
   }
  }
  const notices=$('playNotices');notices.replaceChildren();
  for(const p of clock.pending){const row=document.createElement('article');text(row,p.title+(p.blocking?' · Bloqueante':''));text(row,p.description||'');button(row,'Confirmar aviso',()=>run((db,id,rev)=>saveClock(db,id,rev,acknowledge(clock,p.key))));notices.append(row);}
  for(const p of c.forjaNarrative?.pending||[]){const row=document.createElement('article');text(row,p.rule.title+' · Aprobación pendiente');
   for(const a of p.rule.actions||[])text(row,a.text||a.type+' · '+(a.key||a.ref?.id||'')+' '+String(a.value??''),'small');
   for(const approve of [true,false])button(row,approve?'Aprobar':'Rechazar',()=>{if(confirm(approve?'Aplicar consecuencias?':'Rechazar regla?'))run((db,id,rev)=>commitNarrative(db,id,rev,{type:'approval',id:p.id,approve}));});notices.append(row);
  }
  if(!notices.children.length)text(notices,'Sin avisos pendientes.');
  const count=clock.pending.length+(c.forjaNarrative?.pending||[]).length;$('playNoticeCount').textContent=count?String(count):'';
  const missions=$('playMissions');
  missions.replaceChildren();
  for(const m of sessionMissions(c,scene?.id)){
   const url=entityLink(entityRef(c.id,'missions',m.id))+'&'+new URLSearchParams({mode:'partida',scene:scene?.id||''});
   missions.append(missionCard(m,url,()=>run((db,id,rev)=>saveSessionDetails(db,id,rev,{type:'pin',id:m.id,pinned:!m.pinned}))));
  }
  if(!missions.children.length)text(missions,'Sin misiones vinculadas.');
  const pinned=new Set(c.session?.pinnedMissionIds||[]),picker=$('playPinSelect'),previous=picker.value;
  picker.replaceChildren(new Option('Seleccionar misión',''));for(const m of c.diary?.missions||[])if(!pinned.has(m.id))picker.add(new Option(m.title||m.id,m.id));if([...picker.options].some(o=>o.value===previous))picker.value=previous;
  $('playPinAdd').disabled=!picker.value;renderNote(c);
  const rolls=c.forjaSession?.rolls||[],lastRoll=rolls.at(-1);
  $('playDiceResult').textContent=lastRoll?rollText(lastRoll):c.dice?.lastRoll?String(c.dice.lastRoll.breakdown)+' = '+String(c.dice.lastRoll.result):'Sin tiradas.';
  const history=$('playDiceHistory');history.replaceChildren();
  for(const r of rolls.slice(-20).reverse())button(history,rollFormula(r)+' = '+r.total,()=>{$('diceFormula').value=rollFormula(r);});
  for(const r of (Array.isArray(c.dice?.history)?c.dice.history:[]).slice(0,20))if(typeof r.expression==='string'&&r.expression.length<=160)button(history,'Anterior · '+r.expression+' = '+String(r.result),()=>{$('diceFormula').value=r.expression;});
  if(!history.children.length)text(history,'Sin historial de dados.','small');
  $('playLog').replaceChildren();for(const h of quickLog(c))text($('playLog'),h.label,'small');
 }
 function addParticipant(c,scene,combat){
  if(!scene)return;pause();
  const used=new Set((combat.active?combat.participants:draft).map(p=>p.tokenId));
  const tokens=(c.forjaAtlas?.tokens||[]).filter(t=>t.sceneId===scene.id&&!used.has(t.id));
  const choice=tokens.length?prompt('Ficha móvil: 0 = sin vincular; '+tokens.map((t,i)=>(i+1)+' = '+t.name).join('; '),'0'):'0';
  if(choice===null)return;const n=Number(choice);if(!choice.trim()||!Number.isInteger(n)||n<0||n>tokens.length){status('Ficha inválida');return;}
  const token=n?tokens[n-1]:null,name=prompt('Nombre',token?.name||'');if(!name?.trim())return;
  const init=prompt('Iniciativa','0');if(init===null)return;const max=prompt('PV máximos','10');if(max===null)return;
  const initiative=Number(init),maxHp=Number(max);
  if(name.trim().length>100||!init.trim()||!max.trim()||!Number.isInteger(initiative)||Math.abs(initiative)>1000||!Number.isInteger(maxHp)||maxHp<1||maxHp>1000000){status('Participante inválido');return;}
  const p={id:crypto.randomUUID(),name:name.trim(),initiative,maxHp,hp:maxHp,condition:'',tokenId:token?.id||null};
  if(combat.active)run((db,id,rev)=>saveCombat(db,id,rev,{type:'add',participant:p}));else{if(draft.length>=200){status('Límite de participantes');return;}draft.push(p);render();}
 }
 function tab(key){deskTab=key;for(const p of document.querySelectorAll('[data-desk-pane]'))p.hidden=p.dataset.deskPane!==key;for(const b of document.querySelectorAll('[data-desk-tab]'))b.setAttribute('aria-pressed',String(b.dataset.deskTab===key));}
 function open(key=deskTab){if(showTool)showTool('playPanel');else if($('atlasRightBody')?.hidden)$('layerRailToggle').click();$('playPanel').hidden=false;$('workspace').dataset.desk='open';$('playSidebar').setAttribute('aria-expanded','true');tab(key);$('playPanel').scrollIntoView({block:'nearest'});}
 for(const b of document.querySelectorAll('[data-desk-tab]'))b.onclick=()=>tab(b.dataset.deskTab);
 for(const b of document.querySelectorAll('[data-desk-shortcut]'))b.onclick=()=>open(b.dataset.deskShortcut);
 $('playSidebar').onclick=()=>{if($('playPanel').hidden)open();else $('playClose').click();};$('playCombatOpen').onclick=()=>open('combat');
 $('playClose').onclick=()=>{if(showTool)showTool('');$('playPanel').hidden=true;$('workspace').dataset.desk='closed';$('playSidebar').setAttribute('aria-expanded','false');};
 $('playFocus').onclick=()=>{const active=document.body.dataset.immersive!=='true';document.body.dataset.immersive=String(active);$('playFocus').setAttribute('aria-pressed',String(active));$('playFocus').textContent=active?'Salir de modo inmersivo':'Modo inmersivo';};
 $('playStart').onclick=()=>{const {campaign,busy}=getState();if(!campaign||busy||saving||campaign.forjaCombat?.active||clockForCampaign(campaign).pending.some(p=>p.blocking))return;running=true;last=performance.now();fraction=0;renderClock();};
 $('playPause').onclick=pause;
 $('playActivity').onchange=()=>clockOp({type:'activity',activity:$('playActivity').value});
 for(const [id,seconds] of [['play15',900],['playHour',3600],['playFour',14400],['playRest',28800]])$(id).onclick=()=>clockOp({type:'advance',seconds});
 $('playDawn').onclick=()=>clockOp({type:'wait',target:'dawn'});$('playDusk').onclick=()=>clockOp({type:'wait',target:'dusk'});
 $('playNextTurn').onclick=()=>{const {campaign,scene}=getState();if(!campaign||!sessionCombat(campaign,scene?.id).here)return;run((db,id,rev)=>saveCombat(db,id,rev,{type:'next'}));};
 $('playPinSelect').onchange=()=>{$('playPinAdd').disabled=!$('playPinSelect').value;};
 $('playPinAdd').onclick=()=>{const id=$('playPinSelect').value;if(id)run((db,cid,rev)=>saveSessionDetails(db,cid,rev,{type:'pin',id,pinned:true}));};
 $('playNote').oninput=()=>{pause();noteDirty=$('playNote').value!==noteBase;renderNote(getState().campaign);};
 $('playNoteDiscard').onclick=()=>{if(confirm('¿Descartar cambios de nota?')){noteDirty=false;renderNote(getState().campaign);}};
 $('playNoteForm').onsubmit=async e=>{e.preventDefault();if(!noteDirty||saving||getState().busy)return;const note=$('playNote').value,previous=noteBase;
  const ok=await run((db,id,rev)=>saveSessionDetails(db,id,rev,{type:'note',note,previous}));if(ok){noteDirty=false;renderNote(getState().campaign);}
 };
 $('playFormula').onsubmit=e=>{e.preventDefault();try{const r=formulaResult($('diceFormula').value,randomDie);run((db,id,rev)=>saveSessionRoll(db,id,rev,r));}catch(e){status(e.message);}};
 $('playDice').onsubmit=e=>{e.preventDefault();try{const r=diceResult(Number($('diceCount').value),Number($('diceSides').value),Number($('diceModifier').value),randomDie);run((db,id,rev)=>saveSessionRoll(db,id,rev,r));}catch(e){status(e.message);}};
 setInterval(async()=>{
  if(!running||saving)return;const {campaign,busy,placing,pan}=getState();if(!campaign||document.hidden||campaign.forjaCombat?.active||placing){pause();return;}
  // Keep the campaign-time anchor through navigation, panning and writes.
  // Busy periods are included in the next advance instead of discarded.
  if(busy||pan)return;
  const now=performance.now(),c=clockForCampaign(campaign);if(c.pending.some(p=>p.blocking)){pause();return;}
  const amount=Math.max(0,(now-last)/1000)*c.settings.speeds[c.activity]+fraction;last=now;const seconds=Math.floor(amount);fraction=amount-seconds;
  if(seconds)await clockOp({type:'advance',seconds,reason:'auto'},true);
 },5000);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
 window.addEventListener('pagehide',pause);window.addEventListener('beforeunload',e=>{if(saving||draft.length||noteDirty){e.preventDefault();e.returnValue='';}});
 function animationTime(){
  const {campaign}=getState();if(!campaign)return 0;
  const stored=campaign.forjaTime||clockForCampaign(campaign);
  // A tick in flight already accounts for elapsed time, even before its
  // revision is read back. Never jump backward to the previous snapshot.
  const queued=pendingClock?.campaignId===campaign.id?pendingClock.clock:null;
  const c=queued&&queued.seconds>=stored.seconds?queued:stored;
  if(!running||document.hidden||campaign.forjaCombat?.active||c.pending.some(p=>p.blocking))return c.seconds;
  const estimate=c.seconds+Math.max(0,(performance.now()-last)/1000)*c.settings.speeds[c.activity]+fraction;
  const next=c.events.filter(e=>e.enabled&&e.blocking&&e.nextAt!==null&&e.nextAt>=c.seconds).reduce((min,e)=>Math.min(min,e.nextAt),Infinity);
  return Math.min(estimate,next);
 }
 // The displayed time and all route positions share the same estimate.
 setInterval(()=>{if(running)renderClock();},250);
 return {render,pause,animationTime,canLeave:()=>{if(draft.length&&!confirm('Descartar participantes aún sin guardar?'))return false;if(noteDirty&&!confirm('¿Descartar nota sin guardar?'))return false;noteDirty=false;if(getState().campaign)renderNote(getState().campaign);return true;}};
}
