import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planAtlasCreate,renameAtlas,editMarker,editScene,canReparentScene,replaceSceneImage} from '../src/atlas-authoring.mjs';
import {splitProfile,joinProfile,validateAtlasAppend} from '../src/forja-db.mjs';
import {campaignDocument} from '../src/entity-service.mjs';
const source=()=>({activeCampaignId:'c',campaigns:[{id:'c',entries:[{id:'e',name:'Taberna',type:'locations'}],atlas:{currentSceneId:'s',scenes:[{id:'s',name:'Mundo',imageId:'old',markers:[{id:'m',name:'Puerto',x:.3,y:.4,extra:'keep'}],fogStrokes:[{x:.2,y:.4,mode:'reveal',radius:.1}],extra:true}]}},{id:'other',entries:[]}]});
function validate(p,n){const a=splitProfile(p),b=splitProfile(n.profile);assert.deepEqual(joinProfile(b),n.profile);return validateAtlasAppend(a.campaigns[0],a.records.filter(r=>r.campaignId==='c'),b.campaigns[0],b.records.filter(r=>r.campaignId==='c'),n.ref);}
test('create child scene preserves source map and campaign data',()=>{const p=source(),n=planAtlasCreate(p,'c',{type:'createScene',id:'child',name:'Ciudad',parentId:'s',media:{id:'newImage',name:'map.png',type:'image/png',width:100,height:90}},'now');assert.equal(validate(p,n).added.id,'child');const scenes=n.profile.campaigns[0].atlas.scenes;assert.deepEqual(scenes[0],p.campaigns[0].atlas.scenes[0]);assert.equal(scenes[1].imageId,'newImage');assert.equal(scenes[1].fogBase,'covered');assert.equal(scenes[1].discovered,false);assert.deepEqual(n.profile.campaigns[1],p.campaigns[1]);});
test('create first scene in campaign without atlas',()=>{const p=source();delete p.campaigns[0].atlas;const n=planAtlasCreate(p,'c',{type:'createScene',id:'root',name:'Mundo'},'now');assert.equal(validate(p,n).added.id,'root');});
test('marker append touches only owner child list and creates legacy links',()=>{const p=source();p.campaigns[0].forjaEntities=campaignDocument(p,'c').document;const n=planAtlasCreate(p,'c',{type:'createMarker',id:'m2',sceneId:'s',name:'Taberna',category:'tavern',visibility:'dm',entryId:'e',position:{x:.5,y:.6}},'now');const d=validate(p,n);assert.equal(d.changed.length,1);assert.equal(d.added.value.primaryEntryId,'e');assert.ok(n.profile.campaigns[0].forjaEntities.relations.some(r=>r.from.id==='m2'&&r.to.id==='e'));assert.deepEqual(n.profile.campaigns[0].atlas.scenes[0].markers[0],p.campaigns[0].atlas.scenes[0].markers[0]);});
test('reject invalid parent, destination, duplicate ID and wrong coordinates',()=>{const p=source();assert.throws(()=>planAtlasCreate(p,'c',{type:'createScene',id:'s',name:'X'},'now'));assert.throws(()=>planAtlasCreate(p,'c',{type:'createScene',id:'new',name:'X',parentId:'missing'},'now'));const m={type:'createMarker',sceneId:'s',id:'new',name:'X',category:'poi',visibility:'dm',position:{x:.4,y:.4}};assert.throws(()=>planAtlasCreate(p,'c',{...m,targetSceneId:'missing'},'now'));assert.throws(()=>planAtlasCreate(p,'c',{...m,position:{x:1.1,y:.3}},'now'));});
test('writer rejects unrelated modifications',()=>{const p=source(),n=planAtlasCreate(p,'c',{type:'createScene',id:'new',name:'X'},'now');n.profile.campaigns[0].atlas.scenes[0].name='changed';assert.throws(()=>validate(p,n));});
test('renaming preserves old marker unknown fields and links',()=>{const p=source().campaigns[0],n=renameAtlas(p,{type:'renameMarker',sceneId:'s',markerId:'m',name:'Nuevo',alias:'Otro'});assert.deepEqual(n.atlas.scenes[0].markers[0],{...p.atlas.scenes[0].markers[0],name:'Nuevo',alias:'Otro'});assert.equal(p.atlas.scenes[0].markers[0].name,'Puerto');});

test('marker properties preserve unknown data and reject arbitrary changes',()=>{
 const p=source().campaigns[0],n=editMarker(p,{sceneId:'s',markerId:'m',patch:{category:'secret',visibility:'dm',mapSize:2,disposition:'enemy'}});
 assert.equal(n.atlas.scenes[0].markers[0].extra,'keep');assert.equal(n.atlas.scenes[0].markers[0].icon,'✦');assert.equal(n.atlas.scenes[0].markers[0].mapSize,2);
 assert.throws(()=>editMarker(p,{sceneId:'s',markerId:'m',patch:{id:'other'}}));assert.throws(()=>editMarker(p,{sceneId:'s',markerId:'m',patch:{targetSceneId:'missing'}}));
});
test('editing destination synchronizes only derived access links',()=>{
 const p=source();p.campaigns[0].atlas.scenes.push({id:'s2',name:'Otro',markers:[]});
 p.campaigns[0].atlas.scenes[0].markers[0].targetSceneId='s2';p.campaigns[0].forjaEntities=campaignDocument(p,'c').document;
 const n=editMarker(p.campaigns[0],{sceneId:'s',markerId:'m',patch:{targetSceneId:''}});
 assert.equal(n.forjaEntities.relations.filter(r=>r.type==='acceso').length,0);assert.equal(p.campaigns[0].forjaEntities.relations.length,1);
});
test('replacement preserves geometry and rejects differing aspect ratio',()=>{
 const p=source().campaigns[0],s=p.atlas.scenes[0];s.imageWidth=100;s.imageHeight=100;
 const media={id:'new',name:'map.png',type:'image/png',width:200,height:200},n=replaceSceneImage(p,'s',media);
 assert.deepEqual(n.atlas.scenes[0].markers,s.markers);assert.deepEqual(n.atlas.scenes[0].fogStrokes,s.fogStrokes);assert.equal(s.imageId,'old');assert.equal(n.atlas.scenes[0].imageId,'new');
 assert.throws(()=>replaceSceneImage(p,'s',{...media,width:300}));
 s.sourceType='dungeon';assert.throws(()=>replaceSceneImage(p,'s',media));
});

test('duplicate scene reuses image, resets discovery and creates private markers with fresh IDs',()=>{
 const p=source(),s=p.campaigns[0].atlas.scenes[0];s.discovered=true;s.markers[0].visibility='visible';s.markers[0].diaryRefs=[{missionId:'old'}];s.markers[0].primaryEntryId='e';s.forjaLighting={lights:[]};
 p.campaigns[0].forjaEntities=campaignDocument(p,'c').document;
 const n=planAtlasCreate(p,'c',{type:'duplicateScene',id:'copy',sourceId:'s',name:'Copia',copyMarkers:true,markerIds:['m-copy']},'now'),r=validate(p,n),copy=n.profile.campaigns[0].atlas.scenes[1];
 assert.equal(r.addedRecords.length,2);assert.equal(copy.imageId,'old');assert.equal(copy.discovered,false);assert.equal(copy.fogBase,'covered');assert.deepEqual(copy.fogStrokes,[]);assert.equal(copy.forjaLighting,undefined);assert.equal(copy.markers[0].visibility,'dm');assert.equal(copy.markers[0].id,'m-copy');assert.deepEqual(copy.markers[0].diaryRefs,[]);assert.equal(copy.markers[0].primaryEntryId,'e');assert.ok(n.profile.campaigns[0].forjaEntities.relations.some(r=>r.from.owner==='copy'&&r.from.id==='m-copy'&&r.to.id==='e'));assert.deepEqual(n.profile.campaigns[0].atlas.scenes[0],s);
});
test('duplicate map alone and reject invalid marker IDs or dungeon project',()=>{
 const p=source(),op={type:'duplicateScene',id:'copy',sourceId:'s',name:'Copia',copyMarkers:false,markerIds:[]};
 assert.equal(validate(p,planAtlasCreate(p,'c',op,'now')).addedRecords.length,1);
 assert.throws(()=>planAtlasCreate(p,'c',{...op,copyMarkers:true,markerIds:['m']},'now'));
 p.campaigns[0].atlas.scenes[0].mapProject={};assert.throws(()=>planAtlasCreate(p,'c',op,'now'));
});
test('duplicate individual marker preserves linked card without duplicate card or exposure',()=>{
 const p=source(),m=p.campaigns[0].atlas.scenes[0].markers[0];m.primaryEntryId='e';m.visibility='visible';
 const n=planAtlasCreate(p,'c',{type:'duplicateMarker',id:'copy',sceneId:'s',sourceId:'m',name:'Copia',position:{x:.5,y:.6}},'now');const a=validate(p,n).added.value;
 assert.equal(a.primaryEntryId,'e');assert.equal(a.visibility,'dm');assert.equal(a.x,.5);assert.equal(n.profile.campaigns[0].entries.length,1);assert.deepEqual(n.profile.campaigns[0].atlas.scenes[0].markers[0],m);
});

test('marker sheet links switch between existing notebook and internal sheets without erasing secondary records',()=>{
 const p=source(),c=p.campaigns[0],m=c.atlas.scenes[0].markers[0];
 c.entries.push({id:'extra-entry',name:'Otro'});c.atlas.markerSheets=[{id:'inner',name:'Ficha interna'}];
 Object.assign(m,{sheetMode:'notebook',primaryEntryId:'e',relatedEntryIds:['e','extra-entry'],internalSheetId:''});
 c.forjaEntities=campaignDocument(p,'c').document;
 const derived=c.forjaEntities.relations[0];c.forjaEntities.relations.push({...derived,id:'manual',description:'Manually created'});
 const n=editMarker(c,{sceneId:'s',markerId:'m',patch:{sheetLink:{mode:'internal',id:'inner'}}}),x=n.atlas.scenes[0].markers[0];
 assert.equal(x.sheetMode,'internal');assert.equal(x.internalSheetId,'inner');assert.equal(x.primaryEntryId,'');assert.deepEqual(x.relatedEntryIds,['e','extra-entry']);assert.equal(x.extra,'keep');
 assert.ok(n.forjaEntities.relations.some(r=>r.id==='manual'));assert.ok(n.forjaEntities.relations.some(r=>r.type==='ficha interna'&&r.to.id==='inner'));assert.equal(n.forjaEntities.relations.filter(r=>r.type==='ficha vinculada'&&r.id!=='manual').length,0);
 const next=editMarker(n,{sceneId:'s',markerId:'m',patch:{sheetLink:{mode:'notebook',id:'extra-entry'},relatedEntryIds:[]}}),y=next.atlas.scenes[0].markers[0];
 assert.deepEqual(y.relatedEntryIds,['extra-entry']);assert.equal(y.internalSheetId,'');assert.deepEqual(next.atlas.markerSheets,c.atlas.markerSheets);assert.deepEqual(next.entries,c.entries);
 assert.ok(next.forjaEntities.relations.some(r=>r.type==='ficha vinculada'&&r.to.id==='extra-entry'));assert.equal(next.forjaEntities.relations.filter(r=>r.type==='ficha interna').length,0);
 assert.equal(m.primaryEntryId,'e');
 assert.throws(()=>editMarker(c,{sceneId:'s',markerId:'m',patch:{sheetLink:{mode:'internal',id:'missing'}}}));
 assert.throws(()=>editMarker(c,{sceneId:'s',markerId:'m',patch:{relatedEntryIds:['unknown']}}));
 assert.throws(()=>editMarker(c,{sceneId:'s',markerId:'m',patch:{relatedEntryIds:['e','e']}}));
});

test('create and link internal marker sheet in one additive operation',()=>{
 const p=source(),c=p.campaigns[0],m=c.atlas.scenes[0].markers[0];
 m.category='merchant';m.relatedEntryIds=['e'];c.forjaEntities=campaignDocument(p,'c').document;
 const op={type:'createMarkerSheet',sceneId:'s',markerId:'m',id:'inner',name:'Mercader'};
 const n=planAtlasCreate(p,'c',op,'now'),v=validate(p,n),next=n.profile.campaigns[0],sheet=next.atlas.markerSheets[0];
 assert.equal(v.added.id,'inner');assert.equal(v.changed.length,1);assert.equal(sheet.kind,'creature');assert.equal(sheet.markerId,'');assert.deepEqual(sheet.vendorItems,[]);
 assert.deepEqual(next.atlas.scenes[0].markers[0],{...m,sheetMode:'internal',primaryEntryId:'',internalSheetId:'inner'});
 assert.deepEqual(next.entries,c.entries);assert.ok(next.forjaEntities.relations.some(r=>r.type==='ficha interna'&&r.to.id==='inner'));
 assert.equal(c.atlas.markerSheets,undefined);
 assert.throws(()=>planAtlasCreate(n.profile,'c',{...op,id:'second'},'now'));
 assert.throws(()=>planAtlasCreate(p,'c',{...op,markerId:'missing'},'now'));
 const bad=structuredClone(n);bad.profile.campaigns[0].atlas.scenes[0].markers[0].x=.9;assert.throws(()=>validate(p,bad));
 const noLink=structuredClone(n);noLink.profile.campaigns[0].atlas.scenes[0].markers[0].internalSheetId='';assert.throws(()=>validate(p,noLink));
});
test('internal sheet creation supports specialised categories and refuses unsupported or occupied markers',()=>{
 for(const [category,kind] of [['secret','secret'],['mission','mission'],['chest','container'],['creature','creature']]){
  const p=source();p.campaigns[0].atlas.scenes[0].markers[0].category=category;
  const n=planAtlasCreate(p,'c',{type:'createMarkerSheet',sceneId:'s',markerId:'m',id:'inner',name:'Ficha'},'now');
  assert.equal(n.profile.campaigns[0].atlas.markerSheets[0].kind,kind);validate(p,n);
 }
 const p=source(),m=p.campaigns[0].atlas.scenes[0].markers[0],op={type:'createMarkerSheet',sceneId:'s',markerId:'m',id:'inner',name:'Ficha'};
 m.category='city';assert.throws(()=>planAtlasCreate(p,'c',op,'now'));m.category='npc';m.primaryEntryId='e';assert.throws(()=>planAtlasCreate(p,'c',op,'now'));
});

test('World marker link synchronizes only derived relations and appearances',()=>{
 const p=source(),c=p.campaigns[0],m=c.atlas.scenes[0].markers[0];
 c.world={characters:[{id:'p',name:'PNJ'}],creatures:[{id:'wolf',name:'Lobo'}],organisations:[{id:'org',name:'Gremio'}]};
 m.primaryEntryId='e';m.sheetMode='notebook';m.relatedEntryIds=['e'];
 c.forjaEntities=campaignDocument(p,'c').document;
 const marker={campaignId:'c',kind:'markers',owner:'s',id:'m'},person={campaignId:'c',kind:'characters',owner:'',id:'p'},scene={campaignId:'c',kind:'scenes',owner:'',id:'s'};
 c.forjaEntities.relations.push({id:'manual',from:marker,to:person,type:'representa',description:'Manual',direction:'directed',visibility:'dm'});
 c.forjaEntities.appearances.push({id:'manual-appearance',entity:person,scene,position:null,mode:'manual',visibility:'dm'});
 const patch=worldLink=>({sceneId:'s',markerId:'m',patch:{worldLink}});
 const n=editMarker(c,patch({type:'character',id:'p'})),x=n.atlas.scenes[0].markers[0];
 assert.equal(x.worldRefId,'p');assert.equal(x.primaryEntryId,'e');assert.deepEqual(n.world,c.world);
 assert.equal(n.forjaEntities.relations.filter(r=>r.type==='representa').length,2);
 assert.equal(n.forjaEntities.appearances.find(a=>a.legacyMarker).entity.id,'p');
 assert.deepEqual(n.forjaEntities.appearances.find(a=>a.legacyMarker).position,{x:m.x,y:m.y});
 const k=editMarker(n,patch({type:'creature',id:'wolf'}));
 assert.equal(k.forjaEntities.appearances.find(a=>a.legacyMarker).entity.id,'wolf');
 const u=editMarker(k,patch({type:'',id:''}));
 assert.equal(u.forjaEntities.appearances.length,1);assert.equal(u.forjaEntities.appearances[0].id,'manual-appearance');
 assert.equal(u.forjaEntities.relations.filter(r=>r.type==='representa').length,1);assert.equal(u.forjaEntities.relations.find(r=>r.type==='representa').id,'manual');
 assert.equal(u.atlas.scenes[0].markers[0].worldRefId,'');assert.equal(m.worldRefId,undefined);
 assert.throws(()=>editMarker(c,patch({type:'character',id:'missing'})));
 assert.throws(()=>editMarker(c,patch({type:'__proto__',id:'p'})));
 k.atlas.scenes[0].markers[0].worldCreatureOverrides={hp:1};
 assert.throws(()=>editMarker(k,patch({type:'organisation',id:'org'})));
 assert.deepEqual(editMarker(k,patch({type:'organisation',id:'org',resetOverrides:true})).atlas.scenes[0].markers[0].worldCreatureOverrides,{});
 k.forjaEntities.appearances.find(a=>a.legacyMarker).routine={priority:2};
 assert.throws(()=>editMarker(k,patch({type:'',id:'',resetOverrides:true})));
});

test('scene hierarchy and requirement edits preserve map, children and manual links',()=>{
 const p=source(),c=p.campaigns[0],s=c.atlas.scenes[0];
 c.atlas.scenes.push({id:'town',name:'Ciudad',parentSceneId:'s',markers:[]},{id:'root',name:'Región',parentSceneId:'',markers:[]});
 c.history={events:[{id:'gate',title:'Entrada'}]};c.forjaEntities=campaignDocument(p,'c').document;
 const from={campaignId:'c',kind:'scenes',owner:'',id:'s'},to={...from,id:'root'};
 c.forjaEntities.relations.push({id:'manual-scene',from,to,type:'subescena',description:'Manual',direction:'directed',visibility:'dm'});
 assert.equal(canReparentScene(c,'s','town'),false);
 assert.equal(canReparentScene(c,'s','s'),false);
 assert.equal(canReparentScene(c,'s','missing'),false);
 const n=editScene(c,{sceneId:'s',patch:{parentSceneId:'root',unlockEventId:'gate'}});
 assert.deepEqual(n.atlas.scenes[0],{...s,parentSceneId:'root',unlockEventId:'gate'});
 assert.deepEqual(n.atlas.scenes[1],c.atlas.scenes[1]);assert.equal(n.forjaEntities.relations.filter(r=>r.from.id==='s'&&r.type==='subescena').length,2);
 const back=editScene(n,{sceneId:'s',patch:{parentSceneId:'',unlockEventId:''}});
 assert.equal(back.forjaEntities.relations.filter(r=>r.from.id==='s'&&r.type==='subescena').length,1);
 assert.equal(back.forjaEntities.relations.find(r=>r.from.id==='s'&&r.type==='subescena').id,'manual-scene');
 assert.throws(()=>editScene(c,{sceneId:'s',patch:{parentSceneId:'town'}}));
 assert.throws(()=>editScene(c,{sceneId:'s',patch:{unlockEventId:'missing'}}));
 assert.throws(()=>editScene({...c,forjaCombat:{active:true}},{sceneId:'s',patch:{parentSceneId:'root'}}));
 assert.throws(()=>editScene(c,{sceneId:'s',patch:{imageId:'bad'}}));
});
