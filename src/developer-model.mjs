/* Preparation workspace: private search and narrowly scoped record edits. */
import {entityKey} from './entities.mjs';
export const KIND_LABELS=Object.freeze({entries:'Cuaderno',scenes:'Escenas',markers:'Marcadores',markerSheets:'Fichas internas',missions:'Misiones',milestones:'Hitos',chapters:'Capítulos',historyEvents:'Historia',creatures:'Bestiario',creatureCategories:'Categorías',characters:'Personajes',organisations:'Organizaciones','organisation.members':'Miembros','organisation.hierarchyLevels':'Niveles','organisation.objects':'Objetos',players:'Jugadores',calendarEvents:'Calendario'});
const normal=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('es');
export function searchLibrary(registry,campaignId,query='',kind='',limit=100){
 const terms=normal(query).trim().split(/\s+/).filter(Boolean);
 return [...registry.values()].filter(e=>e.ref.campaignId===campaignId&&(!kind||e.ref.kind===kind)).map(e=>{
  const name=normal(e.label),body=normal([KIND_LABELS[e.ref.kind],e.data.description,e.data.alias,Array.isArray(e.data.tags)?e.data.tags.join(' '):'',e.data.type].filter(v=>typeof v==='string').join(' '));
  if(!terms.every(t=>name.includes(t)||body.includes(t)))return null;
  return {ref:e.ref,label:e.label,kind:KIND_LABELS[e.ref.kind]||e.ref.kind,score:terms.reduce((s,t)=>s+(name===t?10:name.startsWith(t)?5:name.includes(t)?3:1),0)};
 }).filter(Boolean).sort((a,b)=>b.score-a.score||a.label.localeCompare(b.label,'es')||entityKey(a.ref).localeCompare(entityKey(b.ref))).slice(0,limit);
}
export function overview(c,registry){
 const counts={};for(const e of registry.values())if(e.ref.campaignId===c.id)counts[e.ref.kind]=(counts[e.ref.kind]||0)+1;
 return {counts,rules:c.forjaNarrative?.rules?.length||0,approvals:c.forjaNarrative?.pending?.length||0,boards:c.forjaBoards?.boards?.length||0,plans:c.forjaAgenda?.items?.length||0,notices:c.forjaTime?.pending?.length||0,combat:!!c.forjaCombat?.active};
}
export function editFields(data){
 const name=['name','title','label'].find(k=>typeof data[k]==='string')||null;
 // Rich descriptions may have multiple synchronized representations in the old editor.
 const description=typeof data.description==='string'&&!Object.keys(data).some(k=>k!=='description'&&/^description(html|markdown)/i.test(k)&&data[k])?'description':null;
 return {name,description};
}
export function patchRecord(data,patch){
 const fields=editFields(data),next=structuredClone(data);
 for(const [key,value] of Object.entries(patch)){
  if(![fields.name,fields.description].includes(key)||typeof value!=='string')throw Error('Field not editable');
  if(key===fields.name&&(!value.trim()||value.length>500))throw Error('Name required (max 500 characters)');
  if(key===fields.description&&value.length>100000)throw Error('Description too long');
  next[key]=value;
 }
 return next;
}
export function entityLink(ref){return './forja-entities.html?'+new URLSearchParams({campaign:ref.campaignId,entity:entityKey(ref)});}
