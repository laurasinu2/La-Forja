import {alreadyRewarded} from './marker-life.mjs?v=combat-life-1';
import {createBattleMap} from './battle-map.mjs?v=drop-life-1';
import {participantFromMarker,participantFromPlayer,markerCombatKey,validateBattleDraft,attackResult,battleLevel,generateCombatStats,editGeneratedField} from './session-battle-model.mjs?v=combat-map-1';
import {combatFor,ordered,defeated} from './combat.mjs?v=compact-turns-1';
import {saveCombat} from './combat-service.mjs?v=compact-turns-1';
import {CR_VALUES,crLabel,crXP,rewardXP,isEnemy,partyFor,assignChallenge,encounterBudget} from './dnd-encounter.mjs';
const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
function button(host,label,fn,cls){const b=node('button',label,cls);b.type='button';b.onclick=fn;host.append(b);return b;}
function field(host,label,value,fn,opts={}){const l=node('label',label),i=node('input');i.type=opts.text?'text':'number';if(!opts.text)i.step=1;i.value=value??'';if(opts.min!=null)i.min=opts.min;if(opts.max!=null)i.max=opts.max;if(opts.placeholder)i.placeholder=opts.placeholder;if(opts.generated){l.classList.add('battle-generated-field');const badge=node('small','Auto','battle-auto-badge');badge.title='Valor generado según el nivel';l.append(badge);}i.oninput=()=>{fn(i.value);l.classList.remove('battle-generated-field');l.querySelector('.battle-auto-badge')?.remove();};l.append(i);host.append(l);return i;}
const roll=s=>Math.floor(Math.random()*s)+1;
export function createBattleDesk({getState,showTool,drawMarkers,pause,transact,navigate,status,persist=saveCombat}){
 const onMap=document.body.dataset.atlasMode==='partida';
 const dialog=onMap?node('dialog',null,'combat-details f-panel'):null;
 const host=onMap?node('section',null,'battle-panel'):$('battlePanel'),bar=$('battleSelectBar'),selected=new Map();let selecting=false,draft=null,scope='',feedback='',targetId='',saving=false,referenceLevel=1,levelOverride=false,difficulty='moderate';
 if(dialog){
  dialog.setAttribute('aria-label','Detalles del combate');
  button(dialog,'Volver al mapa ×',()=>dialog.close(),'combat-return');
  dialog.append(host);document.body.append(dialog);
  dialog.onclose=()=>render();
 }
 const overlay=onMap?createBattleMap({
  updateHp:(id,hp)=>run({type:'update',id,hp}),
  choose:id=>{if(id!==here()?.currentId){targetId=targetId===id?'':id;render()}},
  details:()=>{dialog.showModal();render();dialog.scrollTop=0}
 }):null;
 const current=()=>getState().campaign?combatFor(getState().campaign):null;
 const here=()=>{const b=current();return b?.active&&b.sceneId===getState().scene?.id?b:null;};
 const refreshMarkers=()=>{drawMarkers();render();};
 function reset(){selecting=false;selected.clear();draft=null;feedback='';targetId='';referenceLevel=1;levelOverride=false;difficulty='moderate';}
 function cancel(){reset();showTool('');refreshMarkers();}
 function confirmSelection(){
  if(!selected.size){feedback='Selecciona al menos un marcador con Ctrl + clic.';render();return;}
  const {campaign}=getState();draft=[...selected.values()].map(m=>participantFromMarker(campaign,m));referenceLevel=battleLevel(campaign,draft);levelOverride=false;rebuildDraft();selecting=false;feedback='';showTool(onMap?'':'battlePanel');refreshMarkers();
 }
 function rebuildDraft(force=false){
 const oldCR=new Map(draft.map(p=>[p.id,p.cr]));assignChallenge(getState().campaign,draft,difficulty,levelOverride?referenceLevel:null);
 draft=draft.map(p=>generateCombatStats(p,p.level||referenceLevel,Math.random,{reroll:force||oldCR.get(p.id)!==p.cr}));
 }
 function updateReferenceLevel(){if(!levelOverride)referenceLevel=battleLevel(getState().campaign,draft);rebuildDraft(true);}
 function finishEncounter(b){
  const c=getState().campaign,d=node('dialog',null,'f-panel battle-xp-dialog'),h=node('h2','¿Repartir XP del combate?'),intro=node('p','Los enemigos a 0 PG ya están seleccionados. Revisa las recompensas y elige quién recibe los XP.');d.append(h,intro);
  const enemies=b.participants.filter(p=>isEnemy(p)&&!alreadyRewarded(c,b,p)),players=c.players||[],party=partyFor(c,b.participants),defaultIds=new Set(party.players.map(p=>p.id)),chosen=[],receivers=[];
  function checkbox(host,label,checked,id,rows){const l=node('label',null,'battle-xp-option'),i=node('input');i.type='checkbox';i.checked=checked;l.append(i,node('span',label));host.append(l);rows.push({id,input:i});i.onchange=paint;}
  const enemyBox=node('section',null,'battle-xp-options');enemyBox.append(node('h3','Enemigos'));for(const p of enemies)checkbox(enemyBox,p.name+' · '+rewardXP(p).toLocaleString('es')+' XP',p.hp===0,p.id,chosen);const paid=b.participants.filter(p=>isEnemy(p)&&alreadyRewarded(c,b,p));if(paid.length)enemyBox.append(node('small','XP ya entregados · '+paid.map(p=>p.name).join(', ')));else if(!enemies.length)enemyBox.append(node('p','No hay enemigos registrados.'));d.append(enemyBox);
  const playerBox=node('section',null,'battle-xp-options');playerBox.append(node('h3','Jugadores'));for(const p of players)checkbox(playerBox,p.characterName||p.name,defaultIds.has(p.id),p.id,receivers);d.append(playerBox);
  const result=node('p',null,'battle-xp-total'),actions=node('div',null,'battle-row');d.append(result,actions);
  const selectedIds=rows=>rows.filter(r=>r.input.checked).map(r=>r.id);
  const save=button(actions,'Finalizar y repartir XP',()=>{const enemyIds=selectedIds(chosen),recipientIds=selectedIds(receivers);d.close();run({type:'finish',xpAward:{enemyIds,recipientIds}},'Combate finalizado · XP repartida');},'battle-primary');
  button(actions,'Finalizar sin XP',()=>{d.close();run({type:'finish'},'Combate finalizado sin XP');});button(actions,'Cancelar',()=>d.close());
  function paint(){const eids=selectedIds(chosen),n=selectedIds(receivers).length,total=enemies.filter(p=>eids.includes(p.id)).reduce((a,p)=>a+rewardXP(p),0),each=n?Math.floor(total/n):0;result.textContent=total.toLocaleString('es')+' XP totales · '+each.toLocaleString('es')+' XP por jugador';save.disabled=!n||!each;}
  paint();document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
 }
 function challengeControls(host,p,onChange,active=false){
  if(!active&&!p.playerId&&p.side!=='player'){const l=node('label','Bando'),sel=node('select');for(const [v,t] of [['enemy','Enemigo'],['ally','Aliado']]){const o=node('option',t);o.value=v;sel.append(o);}sel.value=p.side||'enemy';sel.onchange=()=>{p.side=sel.value;onChange();};l.append(sel);host.append(l);}
  if(!isEnemy(p))return;
  const l=node('label',p.crAuto?'VD propuesto':'VD / CR'),sel=node('select');for(const cr of CR_VALUES){const o=node('option',crLabel(cr)+' · '+crXP(cr)+' XP');o.value=cr;sel.append(o);}sel.value=p.cr??0;sel.onchange=()=>{p.cr=Number(sel.value);p.crAuto=false;p.autoZeroXP=false;if(!active)onChange();};l.append(sel);host.append(l);
  const xp=field(host,'XP de recompensa',p.xpOverride??'',v=>{p.xpOverride=v;if(!active){const el=host.querySelector('.battle-xp-line');if(el)el.textContent=rewardXP(p)+' XP';updateBudget();}},{min:0,max:1000000000,placeholder:String(rewardXP(p))});
  xp.onchange=()=>{if(!active)onChange();};
  host.append(node('small',rewardXP(p)+' XP','battle-xp-line'));
 }
 function updateBudget(){const el=host.querySelector('.battle-budget-summary');if(el&&draft){const budget=encounterBudget(getState().campaign,draft,difficulty,levelOverride?referenceLevel:null),total=draft.reduce((a,p)=>a+rewardXP(p),0);el.textContent=total.toLocaleString('es')+' / '+budget.toLocaleString('es')+' XP'+(total>budget?' · supera el presupuesto':'');el.dataset.over=String(total>budget);}}

 function start(){
  const {scene,busy}=getState(),b=current();if(!scene||busy||saving)return;pause();
  if(b?.active){if(b.sceneId!==scene.id)navigate(b.sceneId);showTool(onMap?'':'battlePanel');render();return;}
  if(draft){showTool(onMap?'':'battlePanel');render();return;}
  if(selecting){confirmSelection();return;}reset();selecting=true;showTool('');refreshMarkers();
 }
 function markerClick(m,e){
  if(selecting){if(m.targetSceneId){status('Selecciona un personaje, criatura o marcador de combate.');return true;}
   if(e.ctrlKey||e.metaKey){const id=markerCombatKey(m);if(selected.has(id))selected.delete(id);else selected.set(id,m);refreshMarkers();}
   else{if(!selected.size)selected.set(markerCombatKey(m),m);confirmSelection();}return true;
  }
  const b=here();if(b&&b.participants.some(p=>p.id===markerCombatKey(m)||p.markerId===m.id||m.token&&p.tokenId===m.token.id)){const p=b.participants.find(p=>p.id===markerCombatKey(m)||p.markerId===m.id||m.token&&p.tokenId===m.token.id);if(defeated(p))return false;if(p.id!==b.currentId)targetId=p.id;if(!onMap)showTool('battlePanel');render();return true;}return false;
 }
 async function run(op,okMessage=''){
  if(saving||getState().busy)return false;saving=true;feedback='';render();let ok=false;
  try{ok=await transact((db,id,rev)=>persist(db,id,rev,op));if(ok)feedback=okMessage;else feedback='No se pudo guardar. Revisa el aviso del Atlas.';}catch(e){feedback=e.message;}finally{saving=false;render();}return ok;
 }
 function render(){
  const {campaign,scene,busy}=getState(),key=JSON.stringify([campaign?.id,scene?.id]);if(scope!==key){scope=key;reset();}
  if(!campaign){overlay?.render({});if(dialog?.open)dialog.close();return}const controls={},b=current(),active=here();$('playCombatOpen').textContent=b?.active?'⚔ Combate · '+b.round:selecting?'✓ Preparar combate':'⚔ Iniciar combate';
  $('playCombatOpen').setAttribute('aria-pressed',String(selecting||!!draft||!!active));
  bar.hidden=!selecting;$('battleCount').textContent=selected.size+' seleccionados';$('battleConfirm').disabled=!selected.size||busy;
  if(active){
   if(!active.participants.some(p=>p.id===targetId&&!defeated(p)))targetId='';
   const attacker=active.participants.find(p=>p.id===active.currentId&&!defeated(p));
   const target=active.participants.find(p=>p.id===targetId&&p!==attacker);
   controls.next=()=>{targetId='';run({type:'next'})};
   controls.finish=()=>finishEncounter(active);
   controls.attackDisabled=!target||busy||saving||attacker?.hitBonus==null||target?.ac==null;
   controls.attack=async()=>{try{const r=attackResult(attacker,target,roll),msg='d20: '+r.roll+' · Total '+r.total+' · '+(r.hit?'Impacto'+(r.critical?' crítico (ajusta daño crítico manualmente)':''):'Fallo')+(r.damage==null?'':' · '+r.damage+' de daño');feedback=msg;render();if(r.hit&&r.damage!=null&&confirm(msg+' ¿Aplicar daño?'))await run({type:'update',id:target.id,hp:Math.max(0,target.hp-r.damage)},msg);}catch(e){feedback=e.message;render();}};
  }else if(draft){
   controls.cancel=cancel;
   controls.begin=async()=>{try{const participants=validateBattleDraft(draft);if(await run({type:'start',sceneId:scene.id,participants,difficulty,encounterBudget:encounterBudget(campaign,draft,difficulty,levelOverride?referenceLevel:null),rememberProfiles:true})){draft=null;selected.clear();if(dialog?.open)dialog.close();refreshMarkers();}}catch(e){feedback=e.message;render();}};
  }
  if(!active&&!draft&&dialog?.open)dialog.close();
  overlay?.render({active,draft,targetId,feedback,busy:busy||saving,controls});
  if(onMap&&!dialog.open)return;
  host.replaceChildren();const heading=node('div',null,'battle-heading');heading.append(node('h3',active?'Ronda '+active.round:draft?'Preparar encuentro':'Combate'));host.append(heading);
  if(selecting)host.append(node('p','Ctrl + clic para seleccionar varios marcadores. Clic normal para continuar.'));
  else if(active){
   const order=ordered(active),attacker=order.find(p=>p.id===active.currentId);
   if(attacker){heading.append(node('p','Turno de '+attacker.name,'battle-turn-title'));}const possible=active.participants.filter(p=>!p.markerXpPaid).reduce((a,p)=>a+rewardXP(p),0),defeated=active.participants.filter(p=>p.hp===0&&!p.markerXpPaid).reduce((a,p)=>a+rewardXP(p),0);heading.append(node('small','XP neutralizados: '+defeated+' / '+possible,'battle-help'));
   const tools=node('div',null,'battle-row');button(tools,'Siguiente turno →',controls.next,'battle-primary').disabled=busy||saving||active.participants.every(defeated)&&!active.remaining;button(tools,'Finalizar',controls.finish).disabled=busy||saving;host.append(tools);
   const list=node('div',null,'battle-list');
   for(const p of order){const card=node('article',null,'battle-card');card.dataset.current=String(p.id===active.currentId);card.dataset.target=String(p.id===targetId);const name=node('div',null,'battle-name');name.append(node('strong',p.name),node('span','INI '+p.initiative));card.append(name);
    const stats=node('div',null,'battle-stats');stats.append(node('span','CA '+(p.ac??'—')),node('span','Acierto '+(p.hitBonus==null?'—':p.hitBonus>=0?'+'+p.hitBonus:p.hitBonus)),node('span','Daño '+(p.damageDice||'—')+(p.damageBonus==null?'':p.damageBonus>=0?' + '+p.damageBonus:' − '+Math.abs(p.damageBonus))));if(isEnemy(p))stats.append(node('span','VD '+crLabel(p.cr)+' · '+rewardXP(p)+' XP'));card.append(stats);
    const pg=node('progress');pg.max=p.maxHp;pg.value=p.hp;pg.setAttribute('aria-label','Vida de '+p.name);card.append(pg);
    const hpRow=node('div',null,'battle-row');hpRow.append(node('strong',p.hp+' / '+p.maxHp+' PG'));let amount=1;const n=node('input');n.type='number';n.min=1;n.max=p.maxHp;n.value='1';n.setAttribute('aria-label','Cantidad de puntos de vida');n.oninput=()=>amount=Number(n.value);hpRow.append(n);
    const change=sign=>{if(!Number.isInteger(amount)||amount<1){feedback='Cantidad de PG no válida.';render();return;}run({type:'update',id:p.id,hp:Math.min(p.maxHp,Math.max(0,p.hp+sign*amount))});};
    button(hpRow,'− PG',()=>change(-1)).disabled=busy||saving;button(hpRow,'+ PG',()=>change(1)).disabled=busy||saving;card.append(hpRow);
    const edit=node('details',null,'battle-edit-stats'),summary=node('summary','Editar estadísticas');edit.append(summary);
    const patch={...p},form=node('form'),grid=node('div',null,'battle-grid');
    field(grid,'CA',p.ac,v=>patch.ac=v,{min:0});field(grid,'PG actuales',p.hp,v=>patch.hp=v,{min:0});field(grid,'PG máximos',p.maxHp,v=>patch.maxHp=v,{min:1});
    field(grid,'Bonif. acierto',p.hitBonus,v=>patch.hitBonus=v);field(grid,'Dados de daño',p.damageDice,v=>patch.damageDice=v,{text:true,placeholder:'1d8'});field(grid,'Bonif. daño',p.damageBonus,v=>patch.damageBonus=v);challengeControls(grid,patch,()=>{},true);
    const apply=node('button','Guardar estadísticas','battle-primary');apply.type='submit';apply.disabled=busy||saving;form.append(grid,apply);form.onsubmit=e=>{e.preventDefault();try{const v=validateBattleDraft([patch])[0];run({type:'update',id:p.id,hp:v.hp,maxHp:v.maxHp,ac:v.ac,hitBonus:v.hitBonus,damageDice:v.damageDice,damageBonus:v.damageBonus,cr:v.cr,xpOverride:v.xpOverride,crAuto:v.crAuto,autoZeroXP:v.autoZeroXP,rememberProfile:true},'Estadísticas actualizadas · '+p.name);}catch(err){feedback=err.message;const message=edit.querySelector('.battle-edit-error')||node('p',null,'battle-edit-error');message.textContent=err.message;if(!message.isConnected)edit.append(message);}};edit.append(form);card.append(edit);
    if(!defeated(p)&&p.id!==active.currentId)button(card,p.id===targetId?'Objetivo seleccionado':'Seleccionar objetivo',()=>{targetId=p.id;render();drawMarkers();}).setAttribute('aria-pressed',String(p.id===targetId));
    list.append(card);
   }host.append(list);
   if(attacker){const target=order.find(p=>p.id===targetId&&p.id!==attacker.id);const attack=node('section',null,'battle-attack');attack.append(node('h4','Ataque'),node('p',attacker.name+' → '+(target?.name||'Selecciona objetivo')));button(attack,'Tirar d20 y daño',controls.attack,'battle-primary').disabled=controls.attackDisabled;host.append(attack);}
  }else if(draft){
   host.append(node('p','D&D 2024 · presupuesto oficial de XP. Las estadísticas vacías se sugieren según el VD; puedes editarlas.','battle-help'));
   const levelCard=node('div',null,'battle-level-card'),levelRow=node('div',null,'battle-row'),lab=node('label','Nivel de referencia'),input=node('input');input.type='number';input.min=1;input.max=20;input.step=1;input.value=Math.min(20,referenceLevel);input.setAttribute('aria-label','Nivel de referencia del encuentro');lab.append(input);levelRow.append(lab);
   input.onchange=()=>{const v=Number(input.value);if(!Number.isInteger(v)||v<1||v>20){input.value=Math.min(20,referenceLevel);return;}referenceLevel=v;levelOverride=true;rebuildDraft(true);render();};
   button(levelRow,'Usar nivel de jugadores',()=>{levelOverride=false;updateReferenceLevel();render();}).disabled=!levelOverride||saving;
   button(levelRow,'↻ Regenerar',()=>{rebuildDraft(true);render();}).disabled=saving||!draft.some(p=>p.generatedFields?.length);
   const difficultyLabel=node('label','Dificultad'),diff=node('select');for(const [v,t] of [['low','Baja'],['moderate','Moderada'],['high','Alta']]){const o=node('option',t);o.value=v;diff.append(o);}diff.value=difficulty;diff.onchange=()=>{difficulty=diff.value;rebuildDraft(true);render();};difficultyLabel.append(diff);levelRow.append(difficultyLabel);levelCard.append(levelRow,node('strong',null,'battle-budget-summary'),node('small',levelOverride?'Nivel manual · solo se regeneran los valores automáticos.':'Presupuesto según cada jugador participante. Auto = dato generado.','battle-help'));host.append(levelCard);updateBudget();
   const available=(campaign.players||[]).filter(p=>!draft.some(x=>x.playerId===p.id));
   if(available.length){const row=node('div',null,'battle-row'),sel=node('select');for(const p of available){const o=node('option',p.characterName||p.name);o.value=p.id;sel.append(o);}row.append(sel);button(row,'+ Jugador',()=>{const p=available.find(p=>p.id===sel.value);if(p){draft.push(participantFromPlayer(campaign,p));updateReferenceLevel();render();}});host.append(row);}
   for(const p of draft){const card=node('article',null,'battle-card'),name=node('div',null,'battle-name');name.append(node('strong',p.name));button(name,'×',()=>{draft=draft.filter(x=>x!==p);updateReferenceLevel();render();}).setAttribute('aria-label','Quitar '+p.name);card.append(name,node('small',p.source,'battle-help'));const grid=node('div',null,'battle-grid');
    const editable=(label,k,opts={})=>field(grid,label,p[k],v=>editGeneratedField(p,k,v),{...opts,generated:p.generatedFields?.includes(k)});
    field(grid,'Iniciativa',p.initiative,v=>p.initiative=v,{placeholder:p.initiativeModifier==null?'Tirada':'Mod. '+p.initiativeModifier});
    editable('CA','ac',{min:0});editable('PG actuales','hp',{min:0});editable('PG máximos','maxHp',{min:1});
    editable('Bonif. acierto','hitBonus');editable('Dados de daño','damageDice',{text:true,placeholder:'1d8'});editable('Bonif. daño','damageBonus');challengeControls(grid,p,()=>{rebuildDraft(true);render();});card.append(grid);
    if(p.generatedFields?.length){const controls=node('div',null,'battle-row');button(controls,'↻ Regenerar valores automáticos',()=>{const i=draft.indexOf(p);if(i>=0){draft[i]=generateCombatStats(p,p.level||referenceLevel,Math.random,{reroll:true});render();}}).disabled=saving;card.append(controls);}
    host.append(card);
   }
   const actions=node('div',null,'battle-row');button(actions,'Iniciar combate',controls.begin,'battle-primary').disabled=busy||saving||!draft.length;button(actions,'Cancelar',cancel).disabled=saving;host.append(actions);
  }else if(b?.active){host.append(node('p','Hay un encuentro activo en otra escena.'));button(host,'Ir al combate',()=>navigate(b.sceneId));}
  else {host.append(node('p','Selecciona los participantes directamente en el mapa.'));button(host,'Seleccionar marcadores',start,'battle-primary');}
  if(feedback)host.append(node('p',feedback,'battle-feedback'));

 }
 $('playCombatOpen').onclick=start;$('battleCancel').onclick=cancel;$('battleConfirm').onclick=confirmSelection;
 return {render,editHp:id=>overlay?.editHp(id),finish(){const b=here();if(b&&!saving&&!getState().busy)finishEncounter(b)},selecting:()=>selecting,preparing:()=>!!draft,selected:m=>selected.has(markerCombatKey(m)),isTurn:m=>{const b=here();return !!b&&b.participants.some(p=>!defeated(p)&&p.id===b.currentId&&(p.id===markerCombatKey(m)||m.token&&p.tokenId===m.token.id||!m.token&&p.markerId===m.id));},markerClick};
}
