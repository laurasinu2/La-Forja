import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planAtlasMarkerRemoval} from '../src/trash-model.mjs';
import {splitProfile,joinProfile} from '../src/forja-db.mjs';
import {campaignDocument} from '../src/entity-service.mjs';
import {editMarker} from '../src/atlas-authoring.mjs';
const ref={campaignId:'c',kind:'markers',owner:'s',id:'m'};
const make=()=>({
 id:'c',entries:[{id:'e',name:'Loran',imageId:'portrait',description:'Original'}],
 world:{creatures:[{id:'wolf',name:'Lobo',stats:{hp:15}}]},
 atlas:{currentSceneId:'s',scenes:[
 {id:'s',name:'Bosque',imageId:'map',markers:[{id:'m',name:'Loran',x:.3,y:.4,category:'npc',visibility:'visible',sheetMode:'notebook',primaryEntryId:'e',relatedEntryIds:['e'],worldRefType:'creature',worldRefId:'wolf',internalSheetId:'internal'},{id:'other',name:'Otra ficha',x:.3,y:.6,internalSheetId:'internal'}],forjaAnimations:[{id:'group',targets:[{kind:'marker',id:'m'},{kind:'marker',id:'other'}]},{id:'solo',targets:[{kind:'marker',id:'m'}]}],forjaLighting:{enabled:true,lights:[]},fogStrokes:[{x:.4,y:.4}]},
 {id:'dest',name:'Destino',markers:[{id:'copy',name:'Loran',primaryEntryId:'e',worldRefType:'creature',worldRefId:'wolf'}]}],
 markerSheets:[{id:'internal',markerId:'m',name:'Ficha interna',description:'Mantener',imageId:'portrait'}]},
 diary:{missions:[{id:'mission',title:'Misión',atlasMarkerIds:['m','other'],milestones:[{id:'step',title:'Hito',atlasMarkerId:'m'}]}]},
 forjaNarrative:{version:1,rules:[],flags:[],unlocks:[{ref,value:true}],pending:[],receipts:[],history:[{ref,kind:'atlasOverride'}]}
});
const remove=c=>planAtlasMarkerRemoval(c,{sceneId:'s',markerId:'m'},'2026-12-26T00:00:00Z');
test('removes just one placed instance, preserves linked encounter and bestiary, scene and images',()=>{
 const c=make(),p={activeCampaignId:'c',campaigns:[c]};c.forjaEntities=campaignDocument(p,'c').document;
 const before=structuredClone(c),next=remove(c);
 assert.deepEqual(c,before);assert.deepEqual(next.entries,c.entries);assert.deepEqual(next.world,c.world);
 assert.deepEqual(next.atlas.scenes[1],c.atlas.scenes[1]);assert.deepEqual(next.atlas.scenes[0].markers,[c.atlas.scenes[0].markers[1]]);
 assert.equal(next.atlas.scenes[0].imageId,'map');assert.deepEqual(next.atlas.scenes[0].fogStrokes,c.atlas.scenes[0].fogStrokes);assert.deepEqual(next.atlas.scenes[0].forjaLighting,c.atlas.scenes[0].forjaLighting);
 assert.deepEqual(next.atlas.markerSheets,[{...c.atlas.markerSheets[0],markerId:'other'}]);
 assert.deepEqual(next.atlas.scenes[0].forjaAnimations,[{id:'group',targets:[{kind:'marker',id:'other'}]}]);
 assert.deepEqual(next.diary.missions[0].atlasMarkerIds,['other']);assert.equal(next.diary.missions[0].milestones[0].atlasMarkerId,'');
 assert.deepEqual(next.forjaNarrative.unlocks,[]);assert.deepEqual(next.forjaNarrative.history,c.forjaNarrative.history);
 const result={activeCampaignId:'c',campaigns:[next]};assert.deepEqual(joinProfile(splitProfile(result)),result);assert.doesNotThrow(()=>campaignDocument(result,'c'));
 assert.ok(next.forjaEntities.relations.every(r=>r.from.id!=='m'&&r.to.id!=='m'));assert.ok(next.forjaEntities.appearances.every(a=>a.legacyMarker?.id!=='m'));
});
test('a sole internal sheet remains available after its marker is removed',()=>{
 const c=make();c.atlas.scenes[0].markers[1].internalSheetId='';const next=remove(c);
 assert.equal(next.atlas.markerSheets[0].markerId,'');assert.equal(next.atlas.markerSheets[0].description,'Mantener');assert.equal(next.atlas.markerSheets[0].imageId,'portrait');assert.ok(next.atlas.markerSheets[0].orphanedAt);
});
test('removal refuses live combat and narrative rules, never deletes other records',()=>{
 const c=make();c.forjaCombat={active:true,participants:[{markerId:'m'}]};assert.throws(()=>remove(c),/combate/);
 c.forjaCombat.active=false;c.forjaNarrative.rules=[{condition:{ref}}];assert.throws(()=>remove(c),/regla narrativa/);
 c.forjaNarrative.rules=[];c.forjaBoards={boards:[{nodes:[{ref}]}]};assert.throws(()=>remove(c),/tablero/);
 assert.throws(()=>planAtlasMarkerRemoval(c,{sceneId:'dest',markerId:'m'},'now'),/no disponible/);
 assert.equal(c.entries[0].description,'Original');
});
test('inline marker identity editing validates names and leaves original ficha unchanged',()=>{
 const c=make();const next=editMarker(c,{sceneId:'s',markerId:'m',patch:{name:'Otro nombre',alias:'Guardia'}});
 assert.equal(next.atlas.scenes[0].markers[0].name,'Otro nombre');assert.equal(next.atlas.scenes[0].markers[0].alias,'Guardia');assert.deepEqual(next.entries,c.entries);
 assert.throws(()=>editMarker(c,{sceneId:'s',markerId:'m',patch:{name:' '}}));
});
