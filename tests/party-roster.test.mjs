import test from 'node:test';
import assert from 'node:assert/strict';
import {markerHealth} from '../src/marker-health.mjs';
import {newCharacter,addPiece,detachPieces,adjustRecord} from '../src/roster-model.mjs';
import {attachScale} from '../src/level-rewards.mjs';

const fields={characterName:'Eira',role:'Barda',level:8,ac:16,maxhp:60,speed:30,str:9,dex:18,con:12,int:11,wis:13,cha:16,attack:'Arco',hit:5,dice:'1d8',bonus:3,objective:'Salvar el bosque'};
test('creation validates required data and uses only approved fields',()=>{
 for(const key of ['level','maxhp','ac','str','dex','con','int','wis','cha','attack','hit','dice','objective']){
  assert.throws(()=>newCharacter({...fields,[key]:undefined},'p'));
 }
 const p=newCharacter({...fields,notes:'private',forjaCoins:{gp:500}},'p');
 assert.equal(p.stats.hp,60);assert.equal(p.notes,'');assert.equal(p.forjaCoins,undefined);
 assert.equal(p.attack.hitBonus,5);
});
test('party membership scales injured enemies, variants and NPCs from their baseline',()=>{
 const old=[{id:'a',stats:{level:2}}],party=[...old,newCharacter(fields,'p')];
 for(const kind of ['creatures','characters','markers']){
  const v={id:'wolf',stats:{maxhp:30,hp:15,ac:12}};
  const initial=kind==='markers'?{worldCreatureOverrides:{...v,temporary:true,difficultyKey:'low'}}:v;
  const up=adjustRecord(kind,initial,party,old),scaled=up.worldCreatureOverrides||up;
  assert.equal(scaled.forjaScale.reference,5);
  assert.ok(scaled.stats.maxhp>30);assert.equal(scaled.stats.hp,Math.round(scaled.stats.maxhp/2));
  const down=adjustRecord(kind,up,old,party);
  assert.equal((down.worldCreatureOverrides||down).stats.maxhp,30);
 }
 const fixed=attachScale({id:'fixed',stats:{maxhp:8}},old,{enabled:false});
 assert.equal(adjustRecord('characters',fixed,party,old),fixed);
});
test('new player receives one visible token near the party, removed with its own lights',()=>{
 const doc={version:1,tokens:[{id:'other',sceneId:'s',x:.5,y:.5,playerId:'a'}]};
 const scene={id:'s',forjaLighting:{lights:[{tokenId:'t'},{tokenId:'other'}],darkvision:[{tokenId:'t'}]}};
 const p=newCharacter(fields,'p');
 addPiece(doc,scene,p,'t');addPiece(doc,scene,p,'again');
 assert.equal(doc.tokens.length,2);assert.notEqual(doc.tokens[1].x,.5);assert.equal(doc.tokens[1].visibility,'visible');
 detachPieces({forjaAtlas:doc,atlas:{scenes:[scene]}},p.id);
 assert.equal(doc.tokens.length,1);assert.deepEqual(scene.forjaLighting,{lights:[{tokenId:'other'}],darkvision:[]});
});
test('right-click health covers all linked sources, temporary overrides and combat',()=>{
 const v={id:'v',stats:{hp:9,maxhp:22}},scene={id:'s'};
 const c={id:'c',players:[v],atlas:{markerSheets:[v]},entries:[v],world:{characters:[v],creatures:[v]}};
 for(const m of [{worldRefType:'character',worldRefId:'v'},{worldRefType:'creature',worldRefId:'v'},{token:{playerId:'v'}},{appearanceRef:{kind:'characters',id:'v'}},{internalSheetId:'v'},{primaryEntryId:'v'},{worldCreatureOverrides:v},{token:{entityRef:{kind:'creatures',id:'v'}}}]){
  const res=markerHealth(c,scene,m);assert.equal(res.max,22);assert.equal(res.hp,9);
  assert.equal(markerHealth(c,scene,m,true).hp,0);
 }
 assert.equal(markerHealth(c,scene,{id:'note'}),null);
 c.forjaCombat={active:true,sceneId:'s',participants:[{markerId:'mob',hp:4,maxHp:12}]};
 assert.equal(markerHealth(c,scene,{id:'mob',internalSheetId:'v'}).hp,4);
});
