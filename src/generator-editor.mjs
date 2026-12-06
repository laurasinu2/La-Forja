import {syncCampaignNavigation} from './forja-theme.mjs';
import {openForjaDB,readCandidateProfile,undoGenerated,writeGeneratorTable,undoGeneratorTable} from './forja-db.mjs';
import {buildRegistry,entityKey} from './entities.mjs';
import {TEMPLATES,templateFor,editableTables,validateGeneratorTables,parseTableText,editGeneratorTable} from './generator-templates.mjs';
import {generateDraft,validateDraft} from './generator-engine.mjs';
import {generatorContext,planGenerated} from './generator-model.mjs';
import {generateChain,planChain,reviseChain,CHAIN_TYPES} from './generator-chain.mjs';
import {saveGenerated,saveGeneratedChain} from './generator-service.mjs';
import {entityLink} from './developer-model.mjs';
const $=id=>document.getElementById(id);
let db,snapshot,registry,campaignId,draft=null,batch=null,locks=[],busy=false,controls=new Map(),chainInputs=new Map(),acceptedContext={};
const status=s=>$('status').textContent=s;
let viewMode='single';
function paintMode(){
 const single=viewMode==='single';$('singleMode').setAttribute('aria-pressed',String(single));$('chainMode').setAttribute('aria-pressed',String(!single));$('singleControls').hidden=!single;$('chainControls').hidden=single;
 $('singlePreview').hidden=!draft;$('chainPanel').hidden=!batch;$('genEmpty').hidden=!!draft||!!batch;$('genEmptyHint').textContent=single?'Elige una plantilla y pulsa Generar.':'Elige un tipo de conjunto y pulsa Preparar conjunto.';
}
function switchMode(mode){if(busy||mode===viewMode)return;if(!allowDiscard()||!allowTableDiscard())return;if(tableDirty)drawTable();reset();viewMode=mode;paintMode();}
$('singleMode').onclick=()=>switchMode('single');$('chainMode').onclick=()=>switchMode('chain');
function contextCount(){const count=['location','organisation','scene'].filter(k=>$(k).value).length;$('genContextCount').textContent=count?'· '+count:'';}
function templateOptions(){
 const groups=[['Personajes y criaturas',['character','villain','creature']],['Lugares y exploración',['settlement','city','region','route','shop','tavern','castle','temple','dungeon','cave']],['Organizaciones',['organisation','family','army','religion']],['Objetos y tesoros',['loot','treasure','weapon','armour','potion','document']],['Historias y aventuras',['deity','rumor','news','mission','encounter','pursuit','puzzle','trap']]];
 const host=$('template'),seen=new Set();host.replaceChildren();
 for(const [name,ids] of groups){const g=document.createElement('optgroup');g.label=name;for(const id of ids){if(!TEMPLATES[id])continue;g.append(new Option(TEMPLATES[id].label,id));seen.add(id);}if(g.children.length)host.append(g);}
 const rest=Object.values(TEMPLATES).filter(t=>!seen.has(t.id));if(rest.length){const g=document.createElement('optgroup');g.label='Otras plantillas';for(const t of rest)g.append(new Option(t.label,t.id));host.append(g);}host.value='character';
}

const tableDoc=()=>snapshot?.profile.campaigns.find(c=>c.id===campaignId)?.forjaGeneratorTables;
const template=()=>templateFor($('template').value,tableDoc());
const tableChoices=editableTables();let tableSelection='',tableDirty=false;
function drawTable(){
 const id=$('tableField').value,choice=tableChoices.find(t=>JSON.stringify([t.templateId,t.key])===id);
 if(!choice)return;
 tableSelection=id;
 try{
  const custom=validateGeneratorTables(tableDoc()).tables.find(t=>t.templateId===choice.templateId&&t.key===choice.key);
  $('tableRows').value=(custom?.rows||choice.rows).map(r=>r.weight+' | '+r.value).join('\n');
  $('tableHint').textContent=custom?'Tabla personalizada de esta campaña.':'Tabla original de la plantilla.';
  $('tableRows').disabled=false;$('tableSave').disabled=false;$('tableRestore').disabled=!custom;
 }catch(e){$('tableRows').value='';$('tableHint').textContent='Formato anterior conservado: '+e.message;$('tableRows').disabled=true;$('tableSave').disabled=true;$('tableRestore').disabled=true;}
 tableDirty=false;
}
function allowTableDiscard(){return !tableDirty||confirm('¿Descartar cambios de tabla sin guardar?');}
function saveTable(restore){
 if(busy||!allowDiscard())return;
 try{
  const [templateId,key]=JSON.parse(tableSelection),rows=restore?null:parseTableText($('tableRows').value);
  editGeneratorTable(tableDoc(),templateId,key,rows);
  if(!confirm(restore?'¿Restaurar tabla original?':'¿Guardar tabla ponderada de esta campaña?'))return;
  locked(async()=>{await writeGeneratorTable(db,campaignId,snapshot.revision,templateId,key,rows);await load(campaignId);status('Tabla guardada · revisión '+snapshot.revision);});
 }catch(e){status('Error: '+e.message);}
}
function options(id,rows,selected=''){const e=$(id);e.replaceChildren();for(const [v,t] of rows)e.add(new Option(t,v));if(rows.some(r=>r[0]===selected))e.value=selected;}
function context(){
 const refs={};for(const k of ['location','organisation','scene'])refs[k]=registry.get($(k).value)?.ref??null;
 return generatorContext(registry,campaignId,refs);
}
function values(){return Object.fromEntries([...controls].map(([k,e])=>[k,e.value]));}
function rememberContext(){acceptedContext=Object.fromEntries(['location','organisation','scene'].map(id=>[id,$(id).value]));contextCount();}
function showChainLinks(){
 const host=$('chainLinks');host.replaceChildren();if(!batch)return;
 const title=document.createElement('p');title.textContent='Vínculos privados entre las fichas del conjunto';host.append(title);
 const names=new Map(batch.steps.map(s=>[s.id,chainInputs.get(s.id)?.get('name')?.value||s.draft.values.name]));
 const list=document.createElement('ul');
 for(const link of batch.links){const li=document.createElement('li');li.textContent=(names.get(link.from.id)||link.from.id)+' → '+link.type+' → '+(names.get(link.to.id)||link.to.id);list.append(li);}
 host.append(list);
}
function reset(){chainInputs.clear();batch=null;$('chainPanel').hidden=true;$('chainPreview').replaceChildren();$('chainLinks').replaceChildren();$('chainInfo').textContent='';draft=null;locks=[];controls.clear();$('fields').replaceChildren();$('save').disabled=true;$('context').textContent='';paintMode();}
function draw(){
 const oldLocks=new Set(locks);controls.clear();$('fields').replaceChildren();
 for(const f of template().fields){
  const block=document.createElement('article'),label=document.createElement('label'),input=document.createElement(f.key==='description'?'textarea':'input');block.className='gen-field'+(['name','description'].includes(f.key)?' gen-field-wide':'');label.textContent=f.label;input.value=draft.values[f.key];input.maxLength=f.max||500;label.append(input);block.append(label);controls.set(f.key,input);
  const lock=document.createElement('label'),cb=document.createElement('input'),icon=document.createElement('span');lock.className='gen-lock';lock.title='Conservar '+f.label+' al regenerar';cb.type='checkbox';cb.checked=oldLocks.has(f.key);cb.setAttribute('aria-label','Conservar '+f.label+' al regenerar');icon.setAttribute('aria-hidden','true');icon.textContent=cb.checked?'🔒':'🔓';lock.append(cb,icon);block.append(lock);cb.onchange=()=>{locks=cb.checked?[...new Set([...locks,f.key])]:locks.filter(k=>k!==f.key);icon.textContent=cb.checked?'🔒':'🔓';};$('fields').append(block);
  if(f.key==='name')input.addEventListener('input',()=>{$('previewTitle').textContent=input.value||'Ficha sin nombre';});
 }
 $('context').textContent='Contexto: '+[draft.context.locationLabel,draft.context.organisationLabel,registry.get($('scene').value)?.label].filter(Boolean).join(' · ');
 $('save').disabled=false;$('previewType').textContent=template().label;$('previewTitle').textContent=draft.values.name||'Ficha sin nombre';paintMode();
}
function generate(mode){
 if(busy)return;if(tableDirty){status('Guarda o descarta primero la tabla editada.');return;}
 if(batch&&!allowDiscard())return;
 try{
  const seed=mode==='new'||!$('seed').value.trim()?crypto.randomUUID():$('seed').value;
  const previous=draft?values():{};
  const next=generateDraft(template(),{seed,context:context(),previous,locked:locks,onlyEmpty:mode==='fill'});
  if(batch)reset();draft=next;$('seed').value=seed;draw();status('Borrador generado · no se ha guardado ningún dato.');
 }catch(e){status('Error: '+e.message);}
}
function contextOptions(){
 const rows=[...registry.values()].filter(e=>e.ref.campaignId===campaignId);
 for(const [id,kind] of [['location','entries'],['organisation','organisations'],['scene','scenes']]){
  options(id,[['','Sin vínculo'],...rows.filter(e=>e.ref.kind===kind&&(id!=='location'||e.data.type==='locations')).map(e=>[entityKey(e.ref),e.label]).sort((a,b)=>a[1].localeCompare(b[1],'es'))],$(id).value);
 }
 rememberContext();syncCampaignNavigation(campaignId,snapshot.profile.campaigns.find(c=>c.id===campaignId)?.campaignName);
}
async function load(id){
 snapshot=await readCandidateProfile(db);registry=buildRegistry(snapshot.profile);
 campaignId=snapshot.profile.campaigns.some(c=>c.id===id)?id:snapshot.profile.activeCampaignId;
 options('campaign',snapshot.profile.campaigns.map(c=>[c.id,c.campaignName||c.id]),campaignId);contextOptions();reset();drawTable();$('work').hidden=false;status('Revisión '+snapshot.revision+' · generación privada');
}
async function locked(fn){if(busy)return;busy=true;const toolbar=document.querySelector('.gen-toolbar');toolbar.inert=true;$('work').inert=true;try{await fn();}catch(e){status('Error: '+e.message);}finally{busy=false;toolbar.inert=false;$('work').inert=false;}}
function allowDiscard(){return (!draft&&!batch)||confirm('Descartar borrador sin guardar?');}
$('campaign').onchange=()=>{if(!allowDiscard()||!allowTableDiscard()){$('campaign').value=campaignId;return;}campaignId=$('campaign').value;contextOptions();reset();drawTable();$('saved').replaceChildren();};
options('tableField',tableChoices.map(t=>[JSON.stringify([t.templateId,t.key]),t.label]));
$('tableField').onchange=()=>{if(!allowTableDiscard()){$('tableField').value=tableSelection;return;}drawTable();};
$('tableRows').oninput=()=>{tableDirty=true;$('tableHint').textContent='Cambios de tabla sin guardar.';};
$('tableCancel').onclick=()=>{if(allowTableDiscard())drawTable();};$('tableSave').onclick=()=>saveTable(false);$('tableRestore').onclick=()=>saveTable(true);
$('tableUndo').onclick=()=>{if(!allowDiscard()||!allowTableDiscard()||!confirm('¿Deshacer la última edición de tabla?'))return;locked(async()=>{await undoGeneratorTable(db,campaignId,snapshot.revision);await load(campaignId);status('Tabla restaurada · revisión '+snapshot.revision);});};
let oldTemplate='character';templateOptions();
$('template').onchange=()=>{if(!allowDiscard()){$('template').value=oldTemplate;return;}oldTemplate=$('template').value;reset();};
for(const id of ['location','organisation','scene'])$(id).onchange=()=>{
 if(draft||batch){
  if(!allowDiscard()){$(id).value=acceptedContext[id]||'';return;}
  reset();status('Contexto cambiado. Genera un nuevo borrador o conjunto.');
 }
 rememberContext();
};
$('generate').onclick=()=>generate('new');$('same').onclick=()=>generate('same');$('fill').onclick=()=>generate('fill');
$('discard').onclick=()=>{if(allowDiscard())reset();};
$('refresh').onclick=()=>{if(allowDiscard()&&allowTableDiscard())locked(async()=>{await load(campaignId);$('saved').replaceChildren();});};
$('undo').onclick=()=>{if(allowDiscard()&&allowTableDiscard()&&confirm('Deshacer último guardado de generación?'))locked(async()=>{await undoGenerated(db,campaignId,snapshot.revision);await load(campaignId);$('saved').replaceChildren();});};
$('save').onclick=()=>{if(!draft||busy)return;if(tableDirty){status('Guarda o descarta primero la tabla editada.');return;}try{
 const approved=validateDraft(template(),{...draft,values:values()});planGenerated(snapshot.profile,campaignId,approved,crypto.randomUUID(),new Date().toISOString());
 if(!confirm('Crear esta ficha y sus vínculos en la campaña candidata?'))return;
 locked(async()=>{const result=await saveGenerated(db,campaignId,snapshot.revision,approved);reset();const a=document.createElement('a');a.textContent='Abrir ficha creada';a.href=entityLink(result.ref);$('saved').replaceChildren(a);await load(campaignId);status('Ficha guardada · revisión '+result.revision);});
 }catch(e){status('Error: '+e.message);}};
window.addEventListener('beforeunload',e=>{if(draft||batch||busy||tableDirty){e.preventDefault();e.returnValue='';}});
options('chainTheme',Object.entries(CHAIN_TYPES),'trade');
$('chainGenerate').onclick=()=>{
 if(busy||!allowDiscard())return;
 if(tableDirty){status('Guarda o descarta primero la tabla editada.');return;}
 try{
  const seed=$('chainSeed').value.trim()||crypto.randomUUID(),ctx=context();
  const next=generateChain(snapshot.profile,campaignId,{seed,context:ctx,existing:$('chainExisting').checked,theme:$('chainTheme').value},()=>crypto.randomUUID(),new Date().toISOString());
  planChain(snapshot.profile,campaignId,next,new Date().toISOString());
  reset();batch=next;$('chainSeed').value=seed;paintMode();
  $('chainInfo').textContent=CHAIN_TYPES[next.theme]+' · '+next.steps.length+' fichas nuevas'+($('chainExisting').checked?' · reutiliza '+ctx.locationLabel:'');
  for(const s of batch.steps){
   const row=document.createElement('details'),title=document.createElement('summary');title.textContent=templateFor(s.draft.templateId).label+' · '+s.draft.values.name;row.append(title);
   const fields=new Map();chainInputs.set(s.id,fields);
   for(const f of templateFor(s.draft.templateId).fields){const label=document.createElement('label'),input=document.createElement(f.key==='description'?'textarea':'input');label.textContent=f.label;input.setAttribute('aria-label',f.label);input.value=s.draft.values[f.key];input.maxLength=f.max||500;label.append(input);row.append(label);fields.set(f.key,input);if(f.key==='name')input.oninput=()=>{title.textContent=templateFor(s.draft.templateId).label+' · '+input.value;showChainLinks();};}
   $('chainPreview').append(row);
  }
  showChainLinks();
  status('Conjunto de '+batch.steps.length+' fichas preparado. Nada guardado.');
 }catch(e){status('Error: '+e.message);}
};
$('chainDiscard').onclick=()=>{if(allowDiscard())reset();};
$('chainSave').onclick=()=>{if(!batch||busy)return;if(tableDirty){status('Guarda o descarta primero la tabla editada.');return;}
 let approved;
 try{const edits=Object.fromEntries([...chainInputs].map(([id,fields])=>[id,Object.fromEntries([...fields].map(([k,input])=>[k,input.value]))]));approved=reviseChain(snapshot.profile,campaignId,batch,edits,new Date().toISOString());}
 catch(e){status('Error: '+e.message);return;}
 if(!confirm('Crear todas las fichas y relaciones propuestas? Revisa los textos si has cambiado nombres.'))return;
 locked(async()=>{const result=await saveGeneratedChain(db,campaignId,snapshot.revision,approved);reset();$('saved').replaceChildren();for(const ref of result.refs){const a=document.createElement('a');a.textContent='Abrir '+ref.kind+' · '+approved.steps.find(s=>s.id===ref.id)?.draft.values.name;a.href=entityLink(ref);const p=document.createElement('p');p.append(a);$('saved').append(p);}await load(campaignId);status('Conjunto guardado · revisión '+result.revision);});
};
await locked(async()=>{db=await openForjaDB();await load(new URLSearchParams(location.search).get('campaign'));});
