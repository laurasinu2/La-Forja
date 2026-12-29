import {syncCampaignNavigation} from './forja-theme.mjs';
import {openForjaDB,readCandidateProfile,undoCombat} from './forja-db.mjs';
import {combatFor,ordered} from './combat.mjs';
import {saveCombat} from './combat-service.mjs';
import {clockForCampaign,clockDate,acknowledge} from './campaign-clock.mjs';
import {saveClock} from './clock-service.mjs';
const $=id=>document.getElementById(id);
let db,snapshot,c,b,draft=[],busy=false;
const status=s=>$('status').textContent=s;
function opt(el,v,label){const o=document.createElement('option');o.value=v;o.textContent=label;el.append(o);}
function text(el,s){const p=document.createElement('p');p.textContent=s;el.append(p);}
function button(el,label,fn,disabled=false){const x=document.createElement('button');x.type='button';x.textContent=label;x.disabled=disabled;x.onclick=()=>{if(!busy)fn();};el.append(x);}
function tokens(){return (c?.forjaAtlas?.tokens||[]).filter(t=>t.sceneId===$('scene').value);}
function render(){
 if(!c)return;
 const clock=clockForCampaign(c),d=clockDate(clock),participants=b.active?ordered(b):draft,used=new Set(participants.map(p=>p.tokenId));
 $('round').textContent=b.active?'Ronda '+b.round:'Preparación';
 $('time').textContent='Día '+d.day+' · '+[d.hour,d.minute,d.second].map(v=>String(v).padStart(2,'0')).join(':')+(b.active?' · Reloj reservado al combate':' · Reloj normal');
 $('current').textContent=b.active?(b.remaining?'Ronda interrumpida: faltan '+b.remaining+' s':'Turno: '+(participants.find(p=>p.id===b.currentId)?.name||'')):'Añade participantes antes de comenzar.';
 $('start').disabled=busy||b.active||!draft.length||!$('scene').value;$('next').disabled=busy||!b.active||clock.pending.some(p=>p.blocking);$('next').textContent=b.remaining?'Continuar ronda':'Terminar turno';$('finish').disabled=busy||!b.active||!!b.remaining;
 $('campaign').disabled=busy;$('scene').disabled=busy||b.active;
 $('token').replaceChildren();opt($('token'),'','Sin ficha móvil');for(const t of tokens())if(!used.has(t.id))opt($('token'),t.id,t.name);
 const host=$('participants');host.replaceChildren();$('form').querySelector('button').textContent=b.active?'Añadir refuerzo':'Añadir participante';
 for(const p of participants){const row=document.createElement('article');row.className='combat-participant';if(p.id===b.currentId)row.classList.add('current');const stats=document.createElement('div');stats.className='combat-participant-info';row.append(stats);text(stats,(p.id===b.currentId?'▶ ':'')+p.name+' · Iniciativa '+p.initiative+' · PV '+p.hp+'/'+p.maxHp+(p.condition?' · '+p.condition:'')+(b.active&&p.joinsRound>b.round?' · Entra próxima ronda':''));
 if(b.active){button(row,'Editar PV / estado',()=>{const hp=prompt('PV actuales',String(p.hp));if(hp===null)return;const condition=prompt('Estado',p.condition);if(condition===null)return;if(!hp.trim()||!Number.isInteger(Number(hp))){status('PV inválidos');return;}operate({type:'update',id:p.id,hp:Number(hp),condition});});button(row,'Retirar',()=>{if(confirm('Retirar participante?'))operate({type:'remove',id:p.id});},p.id===b.currentId||!!b.remaining);}
 else button(row,'Quitar',()=>{draft=draft.filter(x=>x.id!==p.id);render();});host.append(row);}
 const pending=$('pending');pending.replaceChildren();for(const p of clock.pending.filter(p=>p.blocking)){text(pending,p.title+' · '+p.description);button(pending,'Confirmar aviso del reloj',()=>locked(async()=>{await saveClock(db,c.id,snapshot.revision,acknowledge(clock,p.key));await load(c.id,$('scene').value); }));}
 $('history').replaceChildren();for(const h of b.history.slice(-40).reverse())text($('history'),'Ronda '+h.round+' · '+h.kind+(h.id?' · '+(b.participants.find(p=>p.id===h.id)?.name||h.id):''));
}
async function load(id,sceneId){
 snapshot=await readCandidateProfile(db);c=snapshot.profile.campaigns.find(x=>x.id===(id||snapshot.profile.activeCampaignId));if(!c)throw Error('Campaña inexistente');b=combatFor(c);
 $('campaign').replaceChildren();for(const x of snapshot.profile.campaigns)opt($('campaign'),x.id,x.campaignName||x.id);$('campaign').value=c.id;
 $('scene').replaceChildren();for(const s of c.atlas?.scenes||[])opt($('scene'),s.id,s.name||s.id);
 const chosen=b.active?b.sceneId:sceneId||c.atlas?.currentSceneId;if([...$('scene').options].some(o=>o.value===chosen))$('scene').value=chosen;
 $('scene').dataset.previous=$('scene').value;syncCampaignNavigation(c.id,c.campaignName,$('scene').value);render();status('Revisión '+snapshot.revision);
}
async function locked(fn){if(busy)return;busy=true;$('form').inert=true;try{await fn();}catch(e){status('Error: '+e.message);}finally{busy=false;$('form').inert=false;render();}}
async function operate(op){if(!c)return;await locked(async()=>{const rev=await saveCombat(db,c.id,snapshot.revision,op);if(op.type==='start')draft=[];await load(c.id,$('scene').value);status('Guardado confirmado · revisión '+rev);});}
$('campaign').onchange=()=>{if(draft.length&&!confirm('Descartar participantes sin guardar?')){$('campaign').value=c.id;return;}draft=[];locked(()=>load($('campaign').value));};
$('scene').onfocus=()=>{$('scene').dataset.previous=$('scene').value;};$('scene').onchange=()=>{if(draft.length&&!confirm('¿Descartar participantes sin guardar?')){$('scene').value=$('scene').dataset.previous;return;}draft=[];$('scene').dataset.previous=$('scene').value;syncCampaignNavigation(c.id,c.campaignName,$('scene').value);render();};
$('token').onchange=()=>{const t=tokens().find(t=>t.id===$('token').value);if(t){
 $('name').value=t.name;
 const player=c.players?.find(p=>p.id===t.playerId);
 if(player?.stats?.maxhp)$('maxHp').value=player.stats.maxhp;
}};
$('form').onsubmit=e=>{e.preventDefault();if(!c||busy)return;const p={id:crypto.randomUUID(),name:$('name').value.trim(),initiative:Number($('initiative').value),maxHp:Number($('maxHp').value),hp:Number($('maxHp').value),tokenId:$('token').value||null,condition:''};if(!p.name)return;
const linked=tokens().find(t=>t.id===p.tokenId)?.playerId;
const owner=c.players?.find(x=>x.id===linked);
if(owner){
 p.playerId=linked;p.side='player';
 if(owner.stats?.hp!=null&&owner.stats.hp!=='')p.hp=Math.max(0,Math.min(p.maxHp,Number(owner.stats.hp)));
}
if(b.active)operate({type:'add',participant:p});else{draft.push(p);render();}$('name').value='';};
$('start').onclick=()=>operate({type:'start',sceneId:$('scene').value,participants:draft});
$('next').onclick=()=>operate({type:'next'});
$('finish').onclick=()=>{if(confirm('Finalizar combate y liberar reloj?'))operate({type:'finish'});};
$('refresh').onclick=()=>locked(()=>load(c?.id,$('scene').value));
$('undo').onclick=()=>{if(c&&confirm('Deshacer último guardado de combate?'))locked(async()=>{await undoCombat(db,c.id,snapshot.revision);await load(c.id,$('scene').value);});};
window.addEventListener('beforeunload',e=>{if(draft.length||busy){e.preventDefault();e.returnValue='';}});
await locked(async()=>{db=await openForjaDB();const p=new URLSearchParams(location.search);await load(p.get('campaign'),p.get('scene'));});

function partyChanged(data){
 if(c&&data?.campaignId===c.id&&data.revision>snapshot.revision&&!busy)locked(()=>load(c.id,$('scene').value));
}
window.addEventListener('forja-player-xp-changed',e=>partyChanged(e.detail));
if(typeof BroadcastChannel==='function'){
 const updates=new BroadcastChannel('forja-party-change');
 updates.onmessage=e=>partyChanged(e.data);
}
