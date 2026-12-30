import test from 'node:test';
import assert from 'node:assert/strict';
import {volumes} from '../src/world-book.mjs';
import {planAtlasCreate,editMarker} from '../src/atlas-authoring.mjs';
import {lightingFor,ambient} from '../src/lighting.mjs';
import {publicMarkers} from '../src/projection-model.mjs';
test('difficulty before name within each habitat in book and picker',()=>{
 const creatures=['challenge','moderate','high','low',undefined,'low'].map((difficulty,i)=>({name:['A','F','C','Z','E','B'][i],id:String(i),categoryId:'a',forjaScale:{difficulty}}));
 creatures.push({name:'Other',categoryId:'b',id:'6',forjaScale:{difficulty:'high'}});
 const c={world:{creatures,creatureCategories:[{id:'a',name:'Bosque'},{id:'b',name:'Nieve'}]}};
 for(const picking of [true,false]){
  const [a,b]=volumes(c,'creatures','',picking);
  assert.deepEqual(a.pages.flatMap(p=>p.rows.map(r=>r.name)),['B','Z','E','F','C','A']);
  assert.equal(b.entries[0].name,'Other');
 }
 assert.equal(creatures[0].name,'A');
});
test('night defaults to 53 percent and explicit darkness survives',()=>{
 assert.equal(lightingFor({}).nightDarkness,.53);
 assert.equal(ambient({},lightingFor({forjaLighting:{enabled:true,mode:'night'}})).darkness,.53);
 for(const nightDarkness of [0,.82,1])assert.equal(lightingFor({forjaLighting:{nightDarkness}}).nightDarkness,nightDarkness);
});
const profile={activeCampaignId:'c',campaigns:[{id:'c',atlas:{scenes:[{id:'s',markers:[]}]}}]};
const op={type:'createMarker',id:'note1',sceneId:'s',position:{x:.5,y:.25},name:'Pista',category:'note',visibility:'dm',noteText:'Línea 1\nOtra pista <secreta>'};
test('note text persists, remains private after making icon visible and accepts edits',()=>{
 const c=planAtlasCreate(profile,'c',op,'now').profile.campaigns[0],s=c.atlas.scenes[0];
 assert.equal(s.markers[0].noteText,op.noteText);assert.deepEqual(publicMarkers(c,s),[]);
 const next=editMarker(c,{sceneId:'s',markerId:'note1',patch:{noteText:'Secreto nuevo',visibility:'visible'}});
 const updated=next.atlas.scenes[0];assert.equal(updated.markers[0].noteText,'Secreto nuevo');
 const markers=publicMarkers(next,updated);assert.equal(markers.length,1);assert.equal(markers[0].icon,'✎');
 assert.ok(!JSON.stringify(markers).includes('Secreto nuevo'));
 assert.equal(s.markers[0].noteText,op.noteText);
});
test('notes reject blank or oversized text',()=>{
 for(const noteText of ['  ','x'.repeat(4001)])assert.throws(()=>planAtlasCreate(profile,'c',{...op,noteText},'now'),/nota/);
});
