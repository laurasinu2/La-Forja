import test from 'node:test';
import assert from 'node:assert/strict';
import {partyFrame,outsideParty} from '../src/party-view.mjs';
import {planPartyTravel} from '../src/atlas-model.mjs';

test('La cámara respeta el zoom de un jugador y encuadra grupos dispersos',()=>{
 const points=[{x:.05,y:.2},{x:.95,y:.8}];
 assert.equal(partyFrame([],800,600,780,580,3),null);
 assert.deepEqual(partyFrame(points.slice(0,1),800,600,780,580,3),{center:points[0],zoom:3});
 const f=partyFrame(points,800,600,780,580,3);
 assert.deepEqual(f.center,{x:.5,y:.5});
 assert.ok(f.zoom>=1&&f.zoom*780*.9<=729);
});
test('Indicador en coordenadas del visor, sin alterar fichas',()=>{
 const view={left:100,top:50,width:500,height:300};
 const a=Object.freeze({x:0,y:0}),b={x:1,y:1};
 assert.deepEqual(outsideParty([a,b,{x:.5,y:.5}],{left:0,top:0,width:700,height:400},view).map(t=>t.arrow),['↖','↘']);
 assert.deepEqual(outsideParty([a,b],view,view),[]);
});
const token={id:'p',playerId:'1',name:'P',sceneId:'a',x:.1,y:.3,color:'#112233',visibility:'dm'};
const c={atlas:{currentSceneId:'a',scenes:[{id:'a'},{id:'b'}]},forjaAtlas:{version:1,tokens:[token,{...token,id:'fixed',playerId:'2',followScenes:false},{...token,id:'npc',playerId:null}]}};
test('Solo viajan jugadores con seguimiento, sin revelar su ficha',()=>{
 const next=planPartyTravel(c,'b','a');
 assert.deepEqual(next.forjaAtlas.tokens.map(t=>t.sceneId),['b','a','a']);
 assert.equal(next.forjaAtlas.tokens[0].visibility,'dm');
 assert.equal(next.atlas.currentSceneId,'b');
 assert.deepEqual(planPartyTravel(next,'b'),next);
});
test('No interrumpir combates ni rutas',()=>{
 assert.throws(()=>planPartyTravel({...c,forjaCombat:{active:true,participants:[{tokenId:'p'}]}},'b'),/combate/);
 const routed=structuredClone(c);
 routed.atlas.scenes[0].forjaAnimations=[{targets:[{kind:'token',id:'p'}]}];
 assert.throws(()=>planPartyTravel(routed,'b'),/recorrido/);
});
