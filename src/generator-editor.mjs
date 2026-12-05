import {openForjaDB,readCandidateProfile,undoGenerated} from './forja-db.mjs';
import {buildRegistry,entityKey} from './entities.mjs';
import {TEMPLATES,templateFor} from './generator-templates.mjs';
import {generateDraft,validateDraft} from './generator-engine.mjs';
import {generatorContext,planGenerated} from './generator-model.mjs';
import {generateChain,planChain,reviseChain,CHAIN_TYPES} from './generator-chain.mjs';
import {saveGenerated,saveGeneratedChain} from './generator-service.mjs';
import {entityLink} from './developer-model.mjs';
const $=id=>document.getElementById(id);
let db,snapshot,registry,campaignId,draft=null,batch=null,locks=[],busy=false,controls=new Map(),chainInputs=new Map();
const status=s=>$('status').textContent=s;
const template=()=>templateFor($('template').value);
function options(id,rows,selected=''){const e=$(id);e.replaceChildren();for(const [v,t] of rows)e.add(new Option(t,v));if(rows.some(r=>r[0]===selected))e.value=selected;}
function context(){
 const refs={};for(const k of ['location','organisation','scene'])refs[k]=registry.get($(k).value)?.ref??null;
 return generatorContext(registry,campaignId,refs);
}
function values(){return Object.fromEntries([...controls].map(([k,e])=>[k,e.value]));}
function reset(){chainInputs.clear();batch=null;$('chainPanel').hidden=true;$('chainPreview').replaceChildren();draft=null;locks=[];controls.clear();$('fields').replaceChildren();$('save').disabled=true;$('context').textContent='';}
function draw(){
 const oldLocks=new Set(locks);controls.clear();$('fields').replaceChildren();
 for(const f of template().fields){
  const block=document.createElement('article'),label=document.createElement('label'),input=document.createElement(f.key==='description'?'textarea':'input');label.textContent=f.label;input.value=draft.values[f.key];input.maxLength=f.max||500;label.append(input);block.append(label);controls.set(f.key,input);
  const lock=document.createElement('label'),cb=document.createElement('input');cb.type='checkbox';cb.checked=oldLocks.has(f.key);lock.append(cb,document.createTextNode(' Conservar al regenerar'));block.append(lock);cb.onchange=()=>{locks=cb.checked?[...new Set([...locks,f.key])]:locks.filter(k=>k!==f.key);};$('fields').append(block);
 }
 $('context').textContent='Contexto: '+[draft.context.locationLabel,draft.context.organisationLabel,registry.get($('scene').value)?.label].filter(Boolean).join(' · ');
 $('save').disabled=false;
}
function generate(mode){
 if(busy)return;
 if(batch){if(!allowDiscard())return;reset();}
 try{
  const seed=mode==='new'||!$('seed').value.trim()?crypto.randomUUID():$('seed').value;
  const previous=draft?values():{};
  const next=generateDraft(template(),{seed,context:context(),previous,locked:locks,onlyEmpty:mode==='fill'});
  draft=next;$('seed').value=seed;draw();status('Borrador generado · no se ha guardado ningún dato.');
 }catch(e){status('Error: '+e.message);}
}
function contextOptions(){
 const rows=[...registry.values()].filter(e=>e.ref.campaignId===campaignId);
 for(const [id,kind] of [['location','entries'],['organisation','organisations'],['scene','scenes']]){
  options(id,[['','Sin vínculo'],...rows.filter(e=>e.ref.kind===kind&&(id!=='location'||e.data.type==='locations')).map(e=>[entityKey(e.ref),e.label]).sort((a,b)=>a[1].localeCompare(b[1],'es'))],$(id).value);
 }
}
async function load(id){
 snapshot=await readCandidateProfile(db);registry=buildRegistry(snapshot.profile);
 campaignId=snapshot.profile.campaigns.some(c=>c.id===id)?id:snapshot.profile.activeCampaignId;
 options('campaign',snapshot.profile.campaigns.map(c=>[c.id,c.campaignName||c.id]),campaignId);contextOptions();reset();$('work').hidden=false;status('Revisión '+snapshot.revision+' · generación privada');
}
async function locked(fn){if(busy)return;busy=true;$('work').inert=true;try{await fn();}catch(e){status('Error: '+e.message);}finally{busy=false;$('work').inert=false;}}
function allowDiscard(){return (!draft&&!batch)||confirm('Descartar borrador sin guardar?');}
$('campaign').onchange=()=>{if(!allowDiscard()){$('campaign').value=campaignId;return;}campaignId=$('campaign').value;contextOptions();reset();$('saved').replaceChildren();};
let oldTemplate='character';options('template',Object.values(TEMPLATES).map(t=>[t.id,t.label]),oldTemplate);
$('template').onchange=()=>{if(!allowDiscard()){$('template').value=oldTemplate;return;}oldTemplate=$('template').value;reset();};
for(const id of ['location','organisation','scene'])$(id).onchange=()=>{if(batch){reset();status('Contexto cambiado. Genera un nuevo conjunto.');return;}if(draft){const old=draft.context[id];if(!allowDiscard()){$(id).value=old?entityKey(old):'';return;}reset();status('Contexto cambiado. Genera un nuevo borrador.');}};
$('generate').onclick=()=>generate('new');$('same').onclick=()=>generate('same');$('fill').onclick=()=>generate('fill');
$('discard').onclick=()=>{if(allowDiscard())reset();};
$('refresh').onclick=()=>{if(allowDiscard())locked(()=>load(campaignId));};
$('undo').onclick=()=>{if(allowDiscard()&&confirm('Deshacer último guardado de generación?'))locked(async()=>{await undoGenerated(db,campaignId,snapshot.revision);await load(campaignId);$('saved').replaceChildren();});};
$('save').onclick=()=>{if(!draft||busy)return;try{
 const approved=validateDraft(template(),{...draft,values:values()});planGenerated(snapshot.profile,campaignId,approved,crypto.randomUUID(),new Date().toISOString());
 if(!confirm('Crear esta ficha y sus vínculos en la campaña candidata?'))return;
 locked(async()=>{const result=await saveGenerated(db,campaignId,snapshot.revision,approved);reset();const a=document.createElement('a');a.textContent='Abrir ficha creada';a.href=entityLink(result.ref);$('saved').replaceChildren(a);await load(campaignId);status('Ficha guardada · revisión '+result.revision);});
 }catch(e){status('Error: '+e.message);}};
window.addEventListener('beforeunload',e=>{if(draft||batch||busy){e.preventDefault();e.returnValue='';}});
options('chainTheme',Object.entries(CHAIN_TYPES),'trade');
$('chainGenerate').onclick=()=>{
 if(busy||!allowDiscard())return;
 try{
  const seed=$('chainSeed').value.trim()||crypto.randomUUID(),ctx=context();
  const next=generateChain(snapshot.profile,campaignId,{seed,context:ctx,existing:$('chainExisting').checked,theme:$('chainTheme').value},()=>crypto.randomUUID(),new Date().toISOString());
  planChain(snapshot.profile,campaignId,next,new Date().toISOString());
  reset();batch=next;$('chainSeed').value=seed;$('chainPanel').hidden=false;
  for(const s of batch.steps){
   const row=document.createElement('details'),title=document.createElement('summary');title.textContent=templateFor(s.draft.templateId).label+' · '+s.draft.values.name;row.append(title);
   const fields=new Map();chainInputs.set(s.id,fields);
   for(const f of templateFor(s.draft.templateId).fields){const label=document.createElement('label'),input=document.createElement(f.key==='description'?'textarea':'input');label.textContent=f.label;input.value=s.draft.values[f.key];input.maxLength=f.max||500;label.append(input);row.append(label);fields.set(f.key,input);}
   $('chainPreview').append(row);
  }
  status('Conjunto de '+batch.steps.length+' fichas preparado. Nada guardado.');
 }catch(e){status('Error: '+e.message);}
};
$('chainDiscard').onclick=()=>{if(allowDiscard())reset();};
$('chainSave').onclick=()=>{if(!batch||busy)return;
 let approved;
 try{const edits=Object.fromEntries([...chainInputs].map(([id,fields])=>[id,Object.fromEntries([...fields].map(([k,input])=>[k,input.value]))]));approved=reviseChain(snapshot.profile,campaignId,batch,edits,new Date().toISOString());}
 catch(e){status('Error: '+e.message);return;}
 if(!confirm('Crear todas las fichas y relaciones propuestas? Revisa los textos si has cambiado nombres.'))return;
 locked(async()=>{const result=await saveGeneratedChain(db,campaignId,snapshot.revision,approved);reset();$('saved').replaceChildren();for(const ref of result.refs){const a=document.createElement('a');a.textContent='Abrir '+ref.kind+' · '+approved.steps.find(s=>s.id===ref.id)?.draft.values.name;a.href=entityLink(ref);const p=document.createElement('p');p.append(a);$('saved').append(p);}await load(campaignId);status('Conjunto guardado · revisión '+result.revision);});
};
await locked(async()=>{db=await openForjaDB();await load(new URLSearchParams(location.search).get('campaign'));});
