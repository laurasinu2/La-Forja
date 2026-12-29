import test from 'node:test';
import assert from 'node:assert/strict';
import {sheetXP,lifeVisibility,lifeTarget,recordLife,worldSheet,lifeRecord} from '../src/marker-life.mjs';
import {editMarker} from '../src/atlas-authoring.mjs';
import {publicMarkers} from '../src/projection-model.mjs';
import {changePlayer} from '../src/party-items.mjs';
import {playerOperation} from '../src/party-channel.mjs';
const m={id:'a',worldRefType:'creature',worldRefId:'wolf',x:.3,y:.1,visibility:'lit'};
const c={id:'c',players:[{id:'p'},{id:'q'}],atlas:{scenes:[{id:'s',markers:[m,{...m,id:'b'}]}]},world:{creatures:[{id:'wolf',stats:{hp:30,xp:200}}]}};
const op={sceneId:'s',target:lifeTarget(m),dead:true,xp:200,recipients:['p','q']};
function apply(c,op){
 const copy=editMarker(c,lifeVisibility(c,op));
 return recordLife(c,copy,op);
}
test('Oculta solo el marcador derrotado, reparte y recupera su propia visibilidad',()=>{
 const next=apply(c,op);
 assert.equal(publicMarkers(next,next.atlas.scenes[0]).length,1);
 assert.equal(next.atlas.scenes[0].markers[0].visibility,'dm');
 assert.equal(next.world.creatures[0].stats.hp,30);
 assert.deepEqual(next.players.map(p=>p.forjaExperience.current),[100,100]);
 assert.throws(()=>apply(next,op));
 const alive=apply(next,{...op,dead:false,xp:0});
 assert.equal(alive.atlas.scenes[0].markers[0].visibility,'lit');
 assert.throws(()=>apply(alive,op),/ya otorgó/);
 assert.equal(apply(alive,{...op,xp:0}).players[0].forjaExperience.current,100);
 assert.equal(c.players[0].forjaExperience,undefined);
});
test('Respeta XP explícita, botín antiguo, VD, destinatarios y combate',()=>{
 assert.equal(sheetXP(worldSheet(c,m)),200);
 assert.equal(sheetXP({stats:{xp:0,cr:5}}),0);
 assert.equal(sheetXP({loot:[{name:'XP',quantity:50}]}),50);
 assert.equal(sheetXP({stats:{cr:'1/2'}}),100);
 assert.throws(()=>apply(c,{...op,recipients:['bad']}));
 const battle={active:true,sceneId:'s',participants:[{id:'x',markerId:'a',hp:12,maxHp:20}]};
 const next=apply({...c,forjaCombat:battle},{...op,xp:44,recipients:['q']});
 assert.equal(next.players[1].forjaExperience.current,44);
 assert.equal(next.players[0].forjaExperience,undefined);
 assert.equal(next.forjaCombat.participants[0].markerXpPaid,true);
 assert.equal(next.forjaCombat.participants[0].hp,0);
 assert.equal(apply(next,{...op,dead:false}).forjaCombat.participants[0].hp,12);
 assert.equal(lifeRecord({...c,forjaCombat:{...battle,active:false,reward:{each:30,enemies:['x']}}},'s',op.target).award.each,30);
});
test('Los atajos de vida del HUD envían el cambio exacto al personaje en combate',async t=>{
 const nodes=[];
 function node(){const n={append(){},prepend(){},replaceChildren(){},setAttribute(){},add(){},style:{setProperty(){}},showModal(){},close(){},select(){}};nodes.push(n);return n}
 const oldOption=globalThis.Option;globalThis.Option=class{};t.after(()=>globalThis.Option=oldOption);
 const old=globalThis.document;globalThis.document={body:node(),createElement:node,createTextNode:node};
 t.after(()=>globalThis.document=old);
 const {mountHud}=await import('../src/player-hud.mjs');
 const p={id:'p',name:'Gael',items:[],coins:{},progress:0,hp:3,max:17};
 const unit={playerId:'p',hp:3,maxHp:17},campaign={forjaCombat:{active:true,participants:[unit]}};
 const hud=mountHud(data=>changePlayer(campaign,p,playerOperation(data)));
 for(const [label,hp] of [['Vida máxima',17],['Muerto',0]]){
  hud.receive({player:{...p,hp:unit.hp},roster:[]});
  nodes.findLast(n=>n.className==='hud-life').onclick();
  nodes.findLast(n=>n.textContent===label).onclick();
  assert.equal(unit.hp,hp);assert.equal(p.stats.hp,hp);
 }
});
