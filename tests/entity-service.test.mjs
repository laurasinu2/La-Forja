import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildRegistry,entityRef,entityKey} from '../src/entities.mjs';
import {legacyExtensions,campaignDocument,validateCampaignDocument,relationsFor,appearancesFor,upsertDetail,editDetailItem,isEmptyDetailRecord,removeEmptyDetailRecord,mediaLibrary} from '../src/entity-service.mjs';
const profile={activeCampaignId:'a',campaigns:[{id:'a',entries:[{id:'e',name:'Carta',connections:[{id:'c',targetId:'f',label:'conoce'}]},{id:'f',name:'Lugar'}],atlas:{scenes:[{id:'s',markers:[{id:'m',worldRefType:'character',worldRefId:'p',x:.2,y:.4,visibility:'dm'}]},{id:'t',markers:[]}]},world:{characters:[{id:'p',name:'PNJ'}],organisations:[{id:'o',members:[{id:'u',characterId:'p',role:'guardia'}]}]}},{id:'b',entries:[{id:'e',name:'Otra'}]}]};
const npc=entityRef('a','characters','p'),entry=entityRef('a','entries','e');
test('legacy derivation preserves source',()=>{const original=structuredClone(profile);const {document,warnings}=legacyExtensions(profile,'a');assert.deepEqual(profile,original);assert.equal(warnings.length,0);assert.equal(document.relations.length,3);assert.equal(appearancesFor(document,npc).length,1);assert.deepEqual(appearancesFor(document,npc)[0].position,{x:.2,y:.4});});
test('existing relations are scoped and deterministic',()=>{const a=legacyExtensions(profile,'a').document;assert.deepEqual(a,legacyExtensions(profile,'a').document);assert.equal(relationsFor(a,entry).length,1);assert.equal(legacyExtensions(profile,'b').document.relations.length,0);});
test('saved extension takes precedence without duplicating',()=>{const p=structuredClone(profile);const d=legacyExtensions(p,'a').document;d.relations=[];p.campaigns[0].forjaEntities=d;assert.equal(campaignDocument(p,'a').document.relations.length,0);});
test('campaign ownership enforced',()=>{const {registry}=campaignDocument(profile,'a');const b=entityRef('b','entries','e');assert.throws(()=>validateCampaignDocument(registry,'a',{version:1,relations:[],appearances:[],details:[{entity:b}]}));});
test('detail update is immutable',()=>{const original=legacyExtensions(profile,'a').document;const d=upsertDetail(original,npc,'inventory',{id:'i',text:'Carta',ref:entry});assert.equal(original.details.length,0);assert.equal(d.details.length,1);const next=upsertDetail(d,npc,'inventory',{id:'i',text:'Carta antigua',ref:entry});assert.equal(next.details[0].inventory.length,1);assert.equal(next.details[0].inventory[0].text,'Carta antigua');assert.doesNotThrow(()=>validateCampaignDocument(buildRegistry(profile),'a',next));});
test('media catalogue preserves IDs without exposing blobs',()=>{const result=mediaLibrary([{id:'im',index:{name:'Map',type:'image/png'},blob:new Blob(['abc']),sha256:'example'}]);assert.equal(result[0].id,'im');assert.equal(result[0].size,3);assert.equal(result[0].blob,undefined);});

test('unlink preserves text, ID, future metadata and other links',()=>{
 const original=legacyExtensions(profile,'a').document;
 const d=upsertDetail(upsertDetail(original,npc,'inventory',{id:'i',text:'Carta',ref:entry,custom:{keep:7}}),npc,'knowledge',{id:'k',text:'Puerto',ref:entry});
 const next=editDetailItem(d,npc,'inventory','i','unlink');
 assert.deepEqual(next.details[0].inventory[0],{id:'i',text:'Carta',custom:{keep:7}});
 assert.deepEqual(next.details[0].knowledge,d.details[0].knowledge);
 assert.deepEqual(d.details[0].inventory[0].ref,entry);
 assert.doesNotThrow(()=>validateCampaignDocument(buildRegistry(profile),'a',next));
 assert.throws(()=>editDetailItem(next,npc,'inventory','i','unlink'));
});
test('removing the last detail prunes only known empty wrappers, not future data',()=>{
 const d=upsertDetail(legacyExtensions(profile,'a').document,npc,'inventory',{id:'i',text:'Carta'});
 assert.equal(editDetailItem(d,npc,'inventory','i','remove').details.length,0);
 const future=structuredClone(d);future.details[0].future={keep:7};
 const next=editDetailItem(future,npc,'inventory','i','remove');
 assert.deepEqual(next.details[0].future,{keep:7});assert.equal(isEmptyDetailRecord(next.details[0]),false);
 assert.throws(()=>removeEmptyDetailRecord(next,npc));
 const empty={...d,details:[{entity:npc,inventory:[],knowledge:[]}]};
 assert.ok(isEmptyDetailRecord(empty.details[0]));assert.equal(removeEmptyDetailRecord(empty,npc).details.length,0);
 assert.equal(empty.details.length,1);
 assert.equal(isEmptyDetailRecord({entity:{...npc,future:7},inventory:[]}),false);
});
