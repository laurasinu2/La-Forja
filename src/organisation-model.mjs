/* Organisation structure uses the original child records, not duplicate fichas. */
import {buildRegistry} from './entities.mjs';
import {legacyExtensions,validateCampaignDocument} from './entity-service.mjs';
const check=(v,m)=>{if(!v)throw Error(m);};
const find=(a,id)=>a.find(x=>x.id===id);
const str=(v,max)=>typeof v==='string'&&v.length<=max;
export const OBJECT_RELATIONS=['symbol','standard','relic','rank','uniform','document','currency','secret','other'];
export function orderedLevels(o){return [...(o.hierarchyLevels||[])].sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0));}
export function parentChoices(o,levelId,memberId=''){
 const levels=orderedLevels(o),i=levels.findIndex(l=>l.id===levelId),allowed=new Set(levels.slice(0,Math.max(0,i)).map(l=>l.id));
 return (o.members||[]).filter(m=>m.id!==memberId&&allowed.has(m.levelId));
}
export function effectiveParents(o,m){
 const levels=orderedLevels(o),i=levels.findIndex(l=>l.id===m.levelId);
 if(i<=0||m.dependencyMode==='none')return [];
 if(m.dependencyMode==='previous-level')return (o.members||[]).filter(x=>x.levelId===levels[i-1].id).map(x=>x.id);
 const allowed=new Set(parentChoices(o,m.levelId,m.id).map(x=>x.id));return (m.parentMemberIds||[m.parentMemberId].filter(Boolean)).filter(x=>allowed.has(x));
}
function validateHierarchy(o,c){
 const levels=orderedLevels(o),rank=new Map(levels.map((l,i)=>[l.id,i])),members=new Map(o.members.map(m=>[m.id,m]));
 check(rank.size===levels.length&&members.size===o.members.length,'Duplicate hierarchy ID');
 for(const m of o.members){
  check(rank.has(m.levelId)&&find(c.world.characters||[],m.characterId),'Miembro con nivel o personaje inválido');
  const mode=m.dependencyMode||((m.parentMemberIds||[]).length||m.parentMemberId?'members':'none'),parents=m.parentMemberIds||[m.parentMemberId].filter(Boolean);
  check(['none','previous-level','members'].includes(mode)&&Array.isArray(parents),'Dependencia inválida');
  if(mode==='previous-level')check(rank.get(m.levelId)>0,'Un rango superior no puede depender del anterior');
  if(mode==='members')check(parents.every(id=>members.has(id)&&rank.get(members.get(id).levelId)<rank.get(m.levelId)),'Dependencias deben apuntar a niveles superiores');
 }
}
export function planOrganisation(profile,campaignId,orgId,op,now){
 const next=structuredClone(profile),c=next.campaigns.find(c=>c.id===campaignId),o=c?.world?.organisations?.find(o=>o.id===orgId);
 check(o&&typeof now==='string','Unknown organisation');
 o.hierarchyLevels??=[];o.members??=[];o.objects??=[];
 const list=op.type.startsWith('level')?o.hierarchyLevels:op.type.startsWith('member')?o.members:o.objects;
 check(typeof op.id==='string'&&op.id&&op.id.length<=200,'Invalid ID');const old=find(list,op.id);
 if(op.type==='levelAdd'){
  check(!old&&o.hierarchyLevels.length<100&&str(op.name,100),'Invalid level');
  o.hierarchyLevels.push({id:op.id,name:op.name.trim(),order:Math.max(-1,...o.hierarchyLevels.map(l=>Number(l.order)||0))+1});
 }else if(op.type==='levelEdit'){
  check(old&&str(op.name,100),'Invalid level');old.name=op.name.trim();
 }else if(op.type==='levelMove'){
  check(old&&[-1,1].includes(op.delta),'Invalid level move');const levels=orderedLevels(o),i=levels.findIndex(l=>l.id===op.id),j=i+op.delta;
  check(j>=0&&j<levels.length,'No adjacent level');[levels[i],levels[j]]=[levels[j],levels[i]];levels.forEach((l,i)=>l.order=i);
 }else if(['memberAdd','memberEdit'].includes(op.type)){
  check((op.type==='memberAdd'?!old&&o.members.length<1000:!!old)&&find(c.world.characters||[],op.characterId)&&find(o.hierarchyLevels,op.levelId)&&str(op.role,140),'Invalid member');
  check(['none','previous-level','members'].includes(op.mode)&&Array.isArray(op.parents)&&new Set(op.parents).size===op.parents.length,'Invalid dependency');
  const i=orderedLevels(o).findIndex(l=>l.id===op.levelId),allowed=new Set(parentChoices(o,op.levelId,op.id).map(m=>m.id));
  check(i>0||op.mode==='none','El nivel superior no tiene dependencias');
  check(op.mode==='members'?op.parents.every(id=>allowed.has(id)):!op.parents.length,'Invalid parent members');
  const patch={characterId:op.characterId,role:op.role,levelId:op.levelId,dependencyMode:op.mode,parentMemberIds:[...op.parents],parentMemberId:op.parents[0]||''};
  if(old)Object.assign(old,patch);else o.members.push({id:op.id,...patch});
 }else if(['objectAdd','objectEdit'].includes(op.type)){
  check((op.type==='objectAdd'?!old&&o.objects.length<1000:!!old)&&find(c.entries||[],op.entryId)?.type==='things'&&OBJECT_RELATIONS.includes(op.relationship),'Invalid object');
  check(Array.isArray(op.members)&&new Set(op.members).size===op.members.length&&op.members.every(id=>find(o.members,id)),'Invalid object members');
  check(['purpose','finding','notes'].every(k=>str(op[k],3000)),'Invalid object text');
  const patch={notebookEntryId:op.entryId,relationship:op.relationship,memberIds:[...op.members],purpose:op.purpose,finding:op.finding,notes:op.notes};
  if(old)Object.assign(old,patch);else o.objects.push({id:op.id,imageId:'',...patch});
 }else throw Error('Unknown organisation operation');
 if(!op.type.startsWith('object'))validateHierarchy(o,c);
 if(Object.hasOwn(o,'updatedAt'))o.updatedAt=now;
 if(c.forjaEntities&&op.type.startsWith('member')){
  const registry=buildRegistry(next),derived=legacyExtensions(next,campaignId,registry).document;
  const belongs=r=>{if(r.type!=='miembro de'||r.to.kind!=='organisations'||r.to.id!==orgId)return false;try{const key=JSON.parse(r.id);return Array.isArray(key)&&key[0]==='legacy'&&key[1]==='miembro de'&&key[2]===op.id;}catch{return false;}};
  const oldRelations=c.forjaEntities.relations.filter(belongs),fresh=derived.relations.filter(belongs),ids=new Set(fresh.map(r=>r.id));
  // Do not silently detach a relation referenced by a board or another rule.
  const other=JSON.stringify({...c,forjaEntities:null});
  for(const r of oldRelations)if(!ids.has(r.id))check(!other.includes(JSON.stringify(r.id)),'La relación anterior está referenciada; retira primero ese vínculo');
  c.forjaEntities.relations=[...c.forjaEntities.relations.filter(r=>!belongs(r)),...fresh];
  c.forjaEntities=validateCampaignDocument(registry,campaignId,c.forjaEntities);
 }
 return next;
}
