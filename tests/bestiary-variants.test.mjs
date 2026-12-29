import test from 'node:test';
import assert from 'node:assert/strict';
import {completeBeast,variantSource,variant} from '../src/bestiary-variants.mjs';
import {configure,rescale} from '../src/level-rewards.mjs';
import {patchFicha} from '../src/ficha-model.mjs';
import {participantFromMarker} from '../src/session-battle-model.mjs';
import {planAtlasCreate} from '../src/atlas-authoring.mjs';
import {worldSheet,sheetXP} from '../src/marker-life.mjs';
const party=level=>[{id:'p',stats:{level}}];
const source={id:'w',name:'Lobo de escarcha',type:'Bestia · Lobo',description:'Blanco',imageId:'img',stats:{hp:0,initiative:0,ac:14}};
const pin={name:'Lobo',id:'m',worldRefType:'creature',worldRefId:'w',visibility:'visible',category:'creature',x:.1,y:.3};
const c={id:'c',players:party(3),world:{creatures:[source]},atlas:{scenes:[{id:'s',markers:[pin]}]}};
test('old sheets preserve zero values, illustration and custom text; missing data is stable',()=>{
 const {value,patch}=completeBeast(c,source);
 assert.equal(value.stats.hp,0);assert.equal(value.stats.initiative,0);assert.equal(value.stats.ac,14);
 assert.equal(value.forjaScale.reference,3);assert.equal(value.forjaScale.difficulty,'moderate');
 assert.equal(value.description,source.description);assert.equal(value.imageId,'img');assert.match(value.actions,/Mordisco|Presa|Derribo/);
 assert.equal(completeBeast(c,value).changed,false);assert.deepEqual(completeBeast(c,source).value,value);
 assert.equal(patchFicha('creatures',source,patch,'now').actions,value.actions);
 assert.ok(rescale(value,party(8)).stats.maxhp>value.stats.maxhp);
});
test('difficulty changes are reversible at full health and maintain wounds',()=>{
 const v=completeBeast(c,source).value;v.stats.hp=v.stats.maxhp;
 const high=configure(v,c.players,{...v.forjaScale,difficulty:'challenge'});
 assert.ok(high.stats.maxhp>v.stats.maxhp);assert.equal(configure(high,c.players,{...high.forjaScale,difficulty:'moderate'}).stats.maxhp,v.stats.maxhp);
 v.stats.hp=Math.floor(v.stats.maxhp/2);const wounded=configure(v,c.players,{...v.forjaScale,difficulty:'challenge'});
 assert.equal(wounded.stats.hp,Math.round(v.stats.hp/v.stats.maxhp*wounded.stats.maxhp));
});
test('a duplicate has a private temporary profile used by battle and XP, not a second world sheet',()=>{
 const copy=structuredClone(c);copy.world.creatures[0]=completeBeast(c,source).value;
 const before=structuredClone(copy),res=planAtlasCreate({campaigns:[copy],activeCampaignId:'c'},'c',{type:'duplicateMarker',sourceId:'m',id:'dup',variant:true,name:'Lobo 2',sceneId:'s',position:{x:.5,y:.4}},'now');
 const next=res.profile.campaigns[0],m=next.atlas.scenes[0].markers[1],a=participantFromMarker(next,pin),b=participantFromMarker(next,m);
 assert.equal(m.worldRefId,'w');assert.equal(m.visibility,'dm');assert.equal(m.worldCreatureOverrides.type,source.type);
 assert.equal(next.world.creatures.length,1);assert.deepEqual(copy,before);assert.deepEqual(next.world,before.world);
 assert.notEqual(a.maxHp,b.maxHp);assert.notEqual(a.ac,b.ac);assert.notEqual(a.attackName,b.attackName);assert.equal(b.hp,b.maxHp);
 assert.equal(b.xpOverride,sheetXP(worldSheet(next,m)));assert.notEqual(a.id,b.id);
});
test('NPCs and linked appearances work, players and unlinked scenery are excluded',()=>{
 const data={...c,world:{characters:[{id:'n',name:'Guarda',stats:{hp:12,maxhp:12,ac:11},actions:'Espada: +4 al ataque. Daño 1d6+2.'}]}};
 const npc={id:'n1',worldRefType:'character',worldRefId:'n'};
 assert.match(variant(data,npc,'copy').attack.name,/Espada/);
 assert.equal(variantSource(data,{id:'x',playerId:'p',category:'npc'}),null);
 assert.equal(variantSource(data,{id:'z',category:'poi'}),null);
 assert.equal(variantSource(data,{id:'a',appearanceId:'a',appearanceRef:{campaignId:'c',kind:'characters',id:'n'}}).name,'Guarda');
});
test('a group cycles through four different roles while sharing one lineage',()=>{
 let profile={activeCampaignId:'c',campaigns:[c]};
 for(let i=0;i<4;i++)profile=planAtlasCreate(profile,'c',{type:'duplicateMarker',sourceId:'m',id:'d'+i,variant:true,name:'Lobo '+i,sceneId:'s',position:{x:.5,y:.4}},'now').profile;
 const copies=profile.campaigns[0].atlas.scenes[0].markers.slice(1);
 assert.equal(new Set(copies.map(m=>m.worldCreatureOverrides.profile)).size,4);
 assert.ok(copies.every(m=>m.worldCreatureOverrides.type===source.type));
});
