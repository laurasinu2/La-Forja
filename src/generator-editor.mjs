import {openForjaDB,readCandidateProfile,undoGenerated} from './forja-db.mjs';
import {buildRegistry,entityKey} from './entities.mjs';
import {TEMPLATES,templateFor} from './generator-templates.mjs';
import {generateDraft,validateDraft} from './generator-engine.mjs';
import {generatorContext,planGenerated} from './generator-model.mjs';
import {saveGenerated} from './generator-service.mjs';
import {entityLink} from './developer-model.mjs';
const $=id=>document.getElementById(id);
let db,snapshot,registry,campaignId,draft=null,locks=[],busy=false,controls=new Map();
const status=s=>$('status').textContent=s;
const template=()=>templateFor($('template').value);
function options(id,rows,selected=''){const e=$(id);e.replaceChildren();for(const [v,t] of rows)e.add(new Option(t,v));if(rows.some(r=>r[0]===selected))e.value=selected;}
function context(){
 const refs={};for(const k of ['location','organisation','scene'])refs[k]=registry.get($(k).value)?.ref??null;
 return generatorContext(registry,campaignId,refs);
}
function values(){return Object.fromEntries([...controls].map(([k,e])=>[k,e.value]));}
function reset(){draft=null;locks=[];controls.clear();$('fields').replaceChildren();$('save').disabled=true;$('context').textContent='';}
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
function allowDiscard(){return !draft||confirm('Descartar borrador sin guardar?');}
$('campaign').onchange=()=>{if(!allowDiscard()){$('campaign').value=campaignId;return;}campaignId=$('campaign').value;contextOptions();reset();$('saved').replaceChildren();};
let oldTemplate='character';options('template',Object.values(TEMPLATES).map(t=>[t.id,t.label]),oldTemplate);
$('template').onchange=()=>{if(!allowDiscard()){$('template').value=oldTemplate;return;}oldTemplate=$('template').value;reset();};
for(const id of ['location','organisation','scene'])$(id).onchange=()=>{if(draft){const old=draft.context[id];if(!allowDiscard()){$(id).value=old?entityKey(old):'';return;}reset();status('Contexto cambiado. Genera un nuevo borrador.');}};
$('generate').onclick=()=>generate('new');$('same').onclick=()=>generate('same');$('fill').onclick=()=>generate('fill');
$('discard').onclick=()=>{if(allowDiscard())reset();};
$('refresh').onclick=()=>{if(allowDiscard())locked(()=>load(campaignId));};
$('undo').onclick=()=>{if(allowDiscard()&&confirm('Deshacer último guardado de generación?'))locked(async()=>{await undoGenerated(db,campaignId,snapshot.revision);await load(campaignId);$('saved').replaceChildren();});};
$('save').onclick=()=>{if(!draft||busy)return;try{
 const approved=validateDraft(template(),{...draft,values:values()});planGenerated(snapshot.profile,campaignId,approved,crypto.randomUUID(),new Date().toISOString());
 if(!confirm('Crear esta ficha y sus vínculos en la campaña candidata?'))return;
 locked(async()=>{const result=await saveGenerated(db,campaignId,snapshot.revision,approved);reset();const a=document.createElement('a');a.textContent='Abrir ficha creada';a.href=entityLink(result.ref);$('saved').replaceChildren(a);await load(campaignId);status('Ficha guardada · revisión '+result.revision);});
 }catch(e){status('Error: '+e.message);}};
window.addEventListener('beforeunload',e=>{if(draft||busy){e.preventDefault();e.returnValue='';}});
await locked(async()=>{db=await openForjaDB();await load(new URLSearchParams(location.search).get('campaign'));});
