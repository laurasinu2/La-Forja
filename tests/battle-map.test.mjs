import test from 'node:test';
import assert from 'node:assert/strict';
import {locateCard} from '../src/battle-map.mjs';
import {createBattleDesk} from '../src/session-battle.mjs';
import {planCombat} from '../src/combat.mjs';

test('Las fichas evitan los bordes, los marcadores y las fichas próximas',()=>{
 const anchors=[[0,0],[860,550],[420,280],[461,290],[416,325]].map(([x,y])=>({x,y,w:40,h:40}));
 const used=[...anchors];
 for(const a of anchors){
  const c=locateCard(a,176,91,{w:900,h:600,top:58},used);
  assert.ok(c.x>=0&&c.x+c.w<=900&&c.y>=58&&c.y+c.h<=600);
  for(const b of used)assert.ok(c.x+c.w<=b.x||c.y+c.h<=b.y||b.x+b.w<=c.x||b.y+b.h<=c.y);
  used.push(c);
 }
});

class Element{
 constructor(tag){Object.assign(this,{tag,dataset:{},style:{},children:[],classList:{add(){},remove(){}},clientWidth:900,clientHeight:600,offsetWidth:176,offsetHeight:90})}
 append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node)}}
 replaceChildren(...nodes){this.children=[];this.append(...nodes)}
 setAttribute(name,v){this[name]=v}
 addEventListener(){}
 contains(){return false}
 showModal(){this.open=true}
 close(){this.open=false;this.onclose?.()}
 remove(){this.parentElement.children=this.parentElement.children.filter(x=>x!==this)}
 select(){}
 reportValidity(){return true}
 get valueAsNumber(){return Number(this.value)}
 getBoundingClientRect(){return {left:300,top:200,width:40,height:40}}
 all(){return [this,...this.children.flatMap(n=>n.all())]}
 querySelectorAll(s){return this.all().filter(n=>s==='[data-marker-id]'?n.dataset.markerId:n.tag===s)}
}
test('DM Partida inicia desde el mapa, cambia vida y turno y termina sin abrir el lateral',async t=>{
 const nodes={},get=id=>nodes[id]??=new Element('div'),body=new Element('body');
 body.dataset.atlasMode='partida';body.append(get('mapViewport'));get('mapViewport').append(get('markers'));
 const frames=[],obs=class{observe(){}};
 const env={document:{body,createElement:n=>new Element(n),getElementById:get},ResizeObserver:obs,MutationObserver:obs,requestAnimationFrame:f=>frames.push(f)};
 for(const [k,v] of Object.entries(env)){const old=globalThis[k];globalThis[k]=v;t.after(()=>{globalThis[k]=old})}
 const settle=async()=>{await new Promise(r=>setImmediate(r));while(frames.length)frames.shift()()};
 const scene={id:'s',markers:[{id:'a',visibility:'visible'},{id:'b',visibility:'lit'}]},state={campaign:{id:'c',players:[{id:'pj',name:'Gael'}],atlas:{scenes:[scene]}},scene};
 const tools=[];
 const desk=createBattleDesk({getState:()=>state,showTool:id=>tools.push(id),drawMarkers(){},pause(){},
  transact:async fn=>{await fn(null,'c',1);return true},persist:(_,id,rev,op)=>{state.campaign=planCombat(state.campaign,op)}});
 const byClass=cls=>body.all().filter(n=>n.className===cls);
 const click=async text=>{const b=body.all().find(n=>n.tag==='button'&&n.textContent===text);assert.ok(b&&!b.disabled,text);await b.onclick();await settle()};
 desk.render();get('playCombatOpen').onclick();
 for(const id of ['a','b']){
  const marker=new Element('button');marker.dataset.markerId=id;get('markers').append(marker);
  desk.markerClick({id,name:'Lobo '+id,stats:{hp:20,maxhp:20,ac:14,cr:1,xp:200},actions:'Mordisco: +4 al ataque. Daño 1d6+2.'},{ctrlKey:true});
 }
 get('battleConfirm').onclick();await settle();
 const inputs=body.querySelectorAll('input');assert.equal(inputs.length,2);
 inputs.forEach((v,i)=>{v.value=17-i;v.oninput()});
 await click('Iniciar combate');
 assert.equal(state.campaign.forjaCombat.currentId,'marker:a');
 assert.equal(byClass('combat-tip').length,2);
 assert.equal(byClass('combat-strike')[0].textContent,'Mordisco +4 · 1d6+2');
 assert.match(byClass('combat-strike')[0].title,/Mordisco · Acierto \+4 · Daño 1d6\+2/);
 for(const [amount,action,hp,color] of [[10,'− Restar',10,'#f89528'],[8,'− Restar',2,'#e3423d'],[1,'Vida máxima',20,'#26bf68']]){
  byClass('combat-health')[0].onclick();byClass('combat-life')[0].querySelectorAll('input')[0].value=amount;
  await click(action);
  assert.equal(state.campaign.forjaCombat.participants[0].hp,hp);
  assert.equal(byClass('combat-health')[0].children[0].children[0].style.backgroundColor,color);
 }
 const first=byClass('combat-tip')[0];assert.match(first.style.transform,/translate\(52px,/);
 byClass('combat-health')[0].onclick();await click('Muerto');
 assert.equal(state.campaign.forjaCombat.currentId,'marker:b');
 assert.equal(byClass('combat-tip').length,1);
 assert.equal(byClass('combat-name')[0].title,'Turno actual');
 assert.equal(state.campaign.atlas.scenes[0].markers[0].visibility,'dm');
 assert.equal(state.campaign.players[0].forjaExperience,undefined);
 await click('Finalizar');
 const rows=byClass('battle-xp-option');
 assert.deepEqual(rows.map(row=>row.children[0].checked),[true,false,true]);
 assert.equal(state.campaign.players[0].forjaExperience,undefined);
 await click('Finalizar y repartir XP');
 assert.equal(state.campaign.players[0].forjaExperience.current,200);
 assert.equal(state.campaign.forjaCombat.active,false);assert.equal(byClass('combat-overlay')[0].hidden,true);
 assert.ok(!tools.includes('battlePanel'));
});

import {participantFromMarker} from '../src/session-battle-model.mjs';
test('Reconoce varias armas de una ficha antigua y ataques estructurados',()=>{
 const bandit=participantFromMarker({},{id:'b',actions:'Cimitarra +3\nArco corto +4\n\ndaño: 1d6+1'});
 assert.equal(bandit.attackName,'Cimitarra');
 assert.equal(bandit.hitBonus,3);
 assert.deepEqual(bandit.extraAttacks,[{attackName:'Arco corto',hitBonus:4,damageDice:'1d6',damageBonus:1}]);
 const beast=participantFromMarker({},{id:'a',attacks:[{name:'Garra',hitBonus:2},{name:'Mordisco',damageDice:'1d6',damageBonus:2}]});
 assert.equal(beast.attackName,'Garra');assert.equal(beast.extraAttacks[0].attackName,'Mordisco');
});

test('Las etiquetas dejan 12 px y cambian de lado antes de alejarse',()=>{
 const a={x:300,y:200,w:40,h:40},used=[a],bounds={w:800,h:600,top:50};
 for(const [x,y] of [[352,195],[170,195],[261,138],[261,252]]){
  const pos=locateCard(a,118,50,bounds,used);
  assert.deepEqual(pos,{x,y,w:118,h:50});used.push(pos);
 }
 const extra=locateCard(a,118,50,bounds,used);
 for(const r of used)assert.ok(extra.x+extra.w+6<=r.x||r.x+r.w+6<=extra.x||extra.y+extra.h+6<=r.y||r.y+r.h+6<=extra.y);
});

test('El grupo mantiene libres los marcadores al cambiar el zoom y el tamaño de las etiquetas',()=>{
 for(const size of [28,42,60]){
  const group=[[335,235],[380,233],[335,281],[374,279],[403,269],[375,317]].map(([x,y])=>({x,y,w:size,h:size}));
  const used=group.slice();
  for(const [i,a] of group.entries()){
   const p=locateCard(a,118,i%2?54:69,{w:850,h:600,top:61},used);
   for(const r of used)assert.ok(p.x+p.w<=r.x||r.x+r.w<=p.x||p.y+p.h<=r.y||r.y+r.h<=p.y);
   used.push(p);
  }
 }
});
