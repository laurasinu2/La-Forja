/* Phase 3: typed references and non-destructive entity overlays. */
import {splitProfile} from './forja-db.mjs';
export const ENTITY_KINDS=Object.freeze(['entries','scenes','markers','markerSheets','missions','milestones','chapters','historyEvents','creatures','creatureCategories','characters','organisations','organisation.members','organisation.hierarchyLevels','organisation.objects','players','calendarEvents']);
const kinds=new Set(ENTITY_KINDS);
const clone=v=>structuredClone(v);
function check(ok,msg){if(!ok)throw new Error(msg);}
export function entityRef(campaignId,kind,id,owner=''){
 check([campaignId,kind,id,owner].every(x=>typeof x==='string')&&campaignId&&id&&kinds.has(kind),'Invalid entity reference');
 check((['markers','milestones'].includes(kind)||kind.startsWith('organisation.'))?!!owner:!owner,'Invalid owner scope');
 return {campaignId,kind,id,owner};
}
export function entityKey(ref){const r=entityRef(ref.campaignId,ref.kind,ref.id,ref.owner??'');return JSON.stringify([r.campaignId,r.kind,r.owner,r.id]);}
export function buildRegistry(profile){
 // splitProfile already produces independent record values.
 const registry=new Map();
 for(const r of splitProfile(profile).records){
  if(!kinds.has(r.kind))continue;
  const ref=entityRef(r.campaignId,r.kind,r.id,r.owner);
  const key=entityKey(ref);check(!registry.has(key),'Duplicate entity');
  registry.set(key,{ref,label:String(r.value.name||r.value.title||r.value.label||r.id),data:r.value});
 }
 return registry;
}
export function resolveEntity(registry,ref){const item=registry.get(entityKey(ref));return item?clone(item):null;}
export function searchEntities(registry,{campaignId,kind,query=''}){
 check(typeof campaignId==='string'&&campaignId,'Campaign required');
 const q=query.toLocaleLowerCase('es');
 return [...registry.values()].filter(e=>e.ref.campaignId===campaignId&&(!kind||e.ref.kind===kind)&&e.label.toLocaleLowerCase('es').includes(q)).map(clone);
}
export function validateRelation(registry,relation){
 check(relation&&typeof relation.id==='string'&&relation.id,'Relation ID required');
 const from=registry.get(entityKey(relation.from)),to=registry.get(entityKey(relation.to));
 check(from&&to,'Unknown endpoint');check(from.ref.campaignId===to.ref.campaignId,'Cross-campaign relation');
 check(entityKey(from.ref)!==entityKey(to.ref),'Self relation');
 check(typeof relation.type==='string'&&relation.type.trim(),'Relation type required');
 check(typeof relation.description==='string','Description required');
 check(['directed','bidirectional'].includes(relation.direction),'Invalid direction');
 check(['dm','public'].includes(relation.visibility),'Invalid visibility');
 return clone(relation);
}
export function validateAppearance(registry,appearance){
 check(appearance&&typeof appearance.id==='string'&&appearance.id,'Appearance ID required');
 const entity=registry.get(entityKey(appearance.entity)),scene=registry.get(entityKey(appearance.scene));
 check(entity&&scene&&scene.ref.kind==='scenes','Unknown entity or scene');
 check(entity.ref.campaignId===scene.ref.campaignId,'Cross-campaign appearance');
 check(['always','manual','scheduled','conditional','random'].includes(appearance.mode),'Invalid appearance mode');
 const p=appearance.position;
 check(p===null||(p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1),'Invalid map position');
 check(['dm','public','discovered','lit'].includes(appearance.visibility),'Invalid visibility');
 return clone(appearance);
}
// Separate private annotations from public data; never expose original raw ficha.
export function makePlayerCard(registry,ref,approved){
 const entity=resolveEntity(registry,ref);check(entity,'Unknown entity');
 check(approved&&approved.visible===true,'Entity not authorized');
 return {ref:entity.ref,label:String(approved.label||''),description:String(approved.description||'')};
}
export function validateDetails(registry,details){
 check(details&&registry.get(entityKey(details.entity)),'Unknown entity');
 for(const field of ['motivations','secrets','knowledge','family','inventory']){
  if(details[field]===undefined)continue;
  check(Array.isArray(details[field]),'Invalid '+field);
  const ids=new Set();
  for(const item of details[field]){
   check(item&&typeof item.id==='string'&&item.id&&!ids.has(item.id),'Invalid detail ID');ids.add(item.id);
   if(item.ref){const target=registry.get(entityKey(item.ref));check(target&&target.ref.campaignId===details.entity.campaignId,'Invalid detail reference');}
  }
 }
 return clone(details);
}
// Plain JSON extension document stored independently of original entities.
export function validateExtensions(registry,document){
 check(document?.version===1,'Unsupported extension version');
 for(const [field,validator] of [['relations',validateRelation],['appearances',validateAppearance],['details',validateDetails]]){
  check(Array.isArray(document[field]),'Invalid '+field);
  const keys=new Set();
  for(const item of document[field]){
   validator(registry,item);
   const key=field==='details'?entityKey(item.entity):item.id;
   check(!keys.has(key),'Duplicate '+field);keys.add(key);
  }
 }
 return clone(document);
}
export function emptyExtensions(){return {version:1,relations:[],appearances:[],details:[]};}
