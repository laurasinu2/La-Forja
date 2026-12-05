/* A small coherent settlement chain. Preview is pure; commit replays the approved drafts. */
import {buildRegistry,entityKey} from './entities.mjs';
import {validateCampaignDocument} from './entity-service.mjs';
import {generateDraft} from './generator-engine.mjs';
import {templateFor} from './generator-templates.mjs';
import {generatorContext,planGenerated} from './generator-model.mjs';
const check=(v,m)=>{if(!v)throw Error(m);};
const norm=s=>s.trim().normalize('NFC').toLocaleLowerCase('es');
function uniqueName(profile,campaignId,kind,name){
 const used=new Set([...buildRegistry(profile).values()].filter(e=>e.ref.campaignId===campaignId&&e.ref.kind===kind).map(e=>norm(e.label)));
 let n=name,i=2;while(used.has(norm(n)))n=name.slice(0,100)+' '+i++;return n;
}
export const CHAIN_TYPES=Object.freeze({trade:'Comercio y encargo',exploration:'Expedición y mazmorra',intrigue:'Intriga y organización'});
export function generateChain(profile,campaignId,{seed,context,existing=false,theme='trade'},idFactory,now){
 check(typeof seed==='string'&&seed.length>0&&seed.length<=170,'Chain seed must be 1–170 characters');
 check(Object.hasOwn(CHAIN_TYPES,theme),'Unknown chain theme');
 let working=structuredClone(profile);const steps=[],links=[];
 const original=generatorContext(buildRegistry(profile),campaignId,context);
 check(!existing||original.location,'Select an existing settlement first');
 function add(type,refs,overrides={}){
  const t=templateFor(type,working.campaigns.find(c=>c.id===campaignId)?.forjaGeneratorTables),ctx=generatorContext(buildRegistry(working),campaignId,refs);
  let d=generateDraft(t,{seed:seed+':'+steps.length,context:ctx,previous:overrides,locked:Object.keys(overrides)});
  const name=uniqueName(working,campaignId,t.kind,d.values.name);
  if(name!==d.values.name)d=generateDraft(t,{seed:d.seed,context:ctx,previous:{...d.values,name},locked:t.fields.filter(f=>f.key!=='description').map(f=>f.key)});
  const id=idFactory();const p=planGenerated(working,campaignId,d,id,now);working=p.profile;steps.push({id,draft:d});return {ref:p.ref,values:d.values};
 }
 const location=existing?{ref:original.location,values:{name:original.locationLabel}}:add(theme==='exploration'?'region':'city',original);
 const connect=(from,to,type)=>links.push({from:from.ref,to:to.ref,type});
 if(theme==='exploration'){
  const dungeon=add('dungeon',{...original,location:location.ref});
  const creature=add('creature',{...original,location:dungeon.ref});
  const treasure=add('treasure',{...original,location:dungeon.ref});
  const mission=add('mission',{...original,location:dungeon.ref},{objective:'Explorar '+dungeon.values.name+' y localizar '+treasure.values.name,obstacle:'Investigar la presencia de '+creature.values.name});
  connect(creature,dungeon,'habita en');connect(treasure,dungeon,'oculto en');connect(mission,treasure,'objetivo de búsqueda');connect(mission,creature,'posible obstáculo');
  return {version:1,theme,steps,links};
 }
 if(theme==='intrigue'){
  const organisation=add('organisation',{...original,location:location.ref});
  const rival=add('villain',{...original,location:location.ref,organisation:organisation.ref});
  const evidence=add('document',{...original,location:location.ref,organisation:organisation.ref},{content:'Información sobre '+rival.values.name+' y '+organisation.values.name});
  const mission=add('mission',{...original,location:location.ref,organisation:organisation.ref},{objective:'Investigar el contenido de '+evidence.values.name,obstacle:'Aclarar los intereses de '+rival.values.name});
  connect(rival,organisation,'contacto de');connect(evidence,rival,'información sobre');connect(mission,evidence,'pista de');connect(mission,rival,'implicado en');
  return {version:1,theme,steps,links};
 }
 const shop=add('shop',{...original,location:location.ref});
 const merchant=add('character',{...original,location:shop.ref},{job:'Mercader',motive:'Resolver los problemas de abastecimiento de '+shop.values.name,problem:shop.values.problem});
 const rumor=add('rumor',{...original,location:shop.ref},{claim:merchant.values.name+' necesita ayuda: '+shop.values.problem,truth:'Cierto',source:'Conversación con '+merchant.values.name});
 const mission=add('mission',{...original,location:shop.ref},{objective:'Ayudar a '+merchant.values.name+' a resolver: '+shop.values.problem,obstacle:'Confirmar los detalles del encargo con el mercader'});
 connect(merchant,shop,'regenta');connect(rumor,merchant,'información sobre');connect(mission,merchant,'encargo de');connect(mission,rumor,'pista de');
 return {version:1,theme,steps,links};
}
export function planChain(profile,campaignId,batch,now){
 check(batch?.version===1&&Array.isArray(batch.steps)&&batch.steps.length>=4&&batch.steps.length<=5&&Array.isArray(batch.links)&&batch.links.length<=10,'Invalid chain');
 let working=structuredClone(profile);const refs=[];
 for(const step of batch.steps){const p=planGenerated(working,campaignId,step.draft,step.id,now);working=p.profile;refs.push(p.ref);}
 const c=working.campaigns.find(c=>c.id===campaignId),registry=buildRegistry(working),allowed=new Set(refs.map(entityKey)),doc=c.forjaEntities;
 for(const [i,l] of batch.links.entries()){
  check(allowed.has(entityKey(l.from))&&allowed.has(entityKey(l.to))&&typeof l.type==='string'&&l.type.trim()&&l.type.length<=120,'Invalid chain link');
  doc.relations.push({id:'chain:'+refs[0].id+':'+i,from:l.from,to:l.to,type:l.type,description:'Relación del conjunto generado.',direction:'directed',visibility:'dm'});
 }
 c.forjaEntities=validateCampaignDocument(registry,campaignId,doc);return {profile:working,refs};
}

/* Edits apply in sequence and refresh context labels from prior edited records.
   Free text is deliberately not rewritten: the DM can edit each narrative field. */
export function reviseChain(profile,campaignId,batch,edits,now){
 check(batch?.version===1&&Array.isArray(batch.steps)&&edits&&typeof edits==='object'&&!Array.isArray(edits),'Invalid chain edits');
 check(Object.keys(edits).every(id=>batch.steps.some(s=>s.id===id)),'Unknown chain step');
 const next=structuredClone(batch);let working=structuredClone(profile);
 for(const step of next.steps){
  const t=templateFor(step.draft.templateId),patch=edits[step.id]||{};
  check(Object.keys(patch).every(k=>t.fields.some(f=>f.key===k)),'Unknown draft field');
  const context=generatorContext(buildRegistry(working),campaignId,step.draft.context);
  step.draft={...step.draft,context,values:{...step.draft.values,...patch}};
  working=planGenerated(working,campaignId,step.draft,step.id,now).profile;
 }
 planChain(profile,campaignId,next,now);return next;
}
