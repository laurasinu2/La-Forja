import {syncCampaignNavigation} from './forja-theme.mjs';
import {openForjaDB,readCandidateProfile,undoFichaOrganization} from './forja-db.mjs';
import {saveStory} from './story-service.mjs';
import {historyGraph,historyPosition,HISTORY_SIZE} from './story-model.mjs';
import {renderStory} from './story-editor.mjs';
import {entityKey,resolveEntity} from './entities.mjs';
import {campaignDocument,relationsFor} from './entity-service.mjs';
const $=id=>document.getElementById(id),viewport=$('historyViewport'),stage=$('historyStage');
let db,snapshot,campaign,chapter,selected='',busy=false,dirty=false,drag=null,graph={nodes:[],edges:[],external:[]};
const cards=new Map(),status=t=>{const el=$('historyStatus');el.textContent=t;el.classList.toggle('history-status-visible',!/^Revisión /.test(t));};
let inspectorOpen=false,pan=null,modalStack=[],modalData=null;
const labels={available:'Disponible',locked:'Bloqueado',inProgress:'En curso',occurred:'Ocurrido',discarded:'Descartado'};
const params=new URLSearchParams(location.search);
function option(select,id,title){select.add(new Option(title,id));}
function allow(){if(busy||drag)return false;if(dirty){status('Guarda o descarta los cambios del suceso primero.');return false;}return true;}
function zoom(){return Number($('historyZoom').value);}
function resize(){const z=zoom();$('historySpace').style.width=HISTORY_SIZE.width*z+'px';$('historySpace').style.height=HISTORY_SIZE.height*z+'px';stage.style.transform='scale('+z+')';}
function drawEdges(){
 const svg=$('historyEdges');svg.replaceChildren();
 const map=new Map(graph.nodes.map(n=>[n.id,n]));
 for(const e of graph.edges){const a=map.get(e.from),b=map.get(e.to);if(!a||!b)continue;const x=a.x+220,y=a.y+54,X=b.x,Y=b.y+54,mid=(x+X)/2;
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d','M '+x+' '+y+' C '+mid+' '+y+' '+mid+' '+Y+' '+X+' '+Y);svg.append(path);
 }
}
function selectEvent(id,open=inspectorOpen){
 selected=id;inspectorOpen=!!id&&open;$('historyDetails').hidden=!inspectorOpen;
 for(const [k,b] of cards)b.setAttribute('aria-pressed',String(k===selected));
 const e=graph.nodes.find(n=>n.id===id);$('historyEntity').hidden=!e;
 $('historySelection').textContent=e?e.title+' · '+(labels[e.status]||e.status):'Selecciona una tarjeta.';
 const ref=e?{campaignId:campaign.id,kind:'historyEvents',owner:'',id:e.id}:null;
 if(e)$('historyEntity').onclick=()=>openFicha(ref);
 renderStory($('historyEditor'),campaign,e?{ref,data:e}:null,save,()=>{dirty=true;status('Cambios sin guardar.');},()=>{if(confirm('¿Descartar cambios?')){dirty=false;selectEvent(id);status('Borrador descartado.');}},()=>{});
 if(e)compactEditor();
 if(e){const external=graph.external.filter(x=>x.to===e.id);if(external.length){const p=document.createElement('p');p.textContent='Requisitos de otros capítulos o no resueltos: '+external.map(x=>x.title).join(', ');$('historyEditor').append(p);}}
}
function render(){
 graph=historyGraph(campaign,chapter);cards.clear();$('historyNodes').replaceChildren();drawEdges();
 for(const n of graph.nodes){
  const b=document.createElement('button');b.type='button';b.className='history-node';b.dataset.eventId=n.id;b.dataset.state=n.status;b.style.left=n.x+'px';b.style.top=n.y+'px';
  const t=document.createElement('strong');t.textContent=n.title;const s=document.createElement('small');s.textContent=(labels[n.status]||n.status)+' · '+(n.nodeType||'story');b.append(t,s);$('historyNodes').append(b);cards.set(n.id,b);
  b.onclick=()=>{if(allow())selectEvent(n.id,true);};
  b.onkeydown=e=>{const delta={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-24],ArrowDown:[0,24]}[e.key];if(!delta)return;e.preventDefault();if(allow())save({action:'position',kind:'historyEvents',id:n.id,x:n.x+delta[0],y:n.y+delta[1]});};
  b.onpointerdown=e=>{if(e.button!==0||!allow())return;selectEvent(n.id,true);drag={id:e.pointerId,node:n,card:b,startX:e.clientX,startY:e.clientY,x:n.x,y:n.y,moved:false};b.setPointerCapture(e.pointerId);};
  b.onpointermove=e=>{if(drag?.id!==e.pointerId)return;const d=drag,dx=(e.clientX-d.startX)/zoom(),dy=(e.clientY-d.startY)/zoom();if(!d.moved&&Math.hypot(dx,dy)<4)return;d.moved=true;Object.assign(n,historyPosition(d.x+dx,d.y+dy));b.style.left=n.x+'px';b.style.top=n.y+'px';drawEdges();};
  b.onpointerup=e=>{if(drag?.id!==e.pointerId)return;const d=drag;drag=null;if(b.hasPointerCapture(e.pointerId))b.releasePointerCapture(e.pointerId);if(d.moved)save({action:'position',kind:'historyEvents',id:n.id,x:n.x,y:n.y});};
  const cancel=e=>{if(drag?.id!==e.pointerId)return;const d=drag;drag=null;Object.assign(n,{x:d.x,y:d.y});b.style.left=n.x+'px';b.style.top=n.y+'px';drawEdges();};
  b.onpointercancel=cancel;b.onlostpointercapture=cancel;
 }
 if(!graph.nodes.some(n=>n.id===selected)){selected='';inspectorOpen=false;}
 selectEvent(selected);resize();
 $('historyChapterName').textContent=(campaign.history?.chapters||[]).find(c=>c.id===chapter)?.title||'Historia';
 $('historyNewEvent').disabled=!chapter;$('historyCenter').disabled=!selected;
}
async function load(campaignId,chapterId,eventId){
 db??=await openForjaDB();snapshot=await readCandidateProfile(db);
 const campaigns=snapshot.profile.campaigns;
 campaign=campaigns.find(c=>c.id===campaignId)||campaigns.find(c=>c.id===snapshot.profile.activeCampaignId)||campaigns[0];if(!campaign)throw Error('No hay campaña candidata');
 $('historyCampaign').replaceChildren();for(const c of campaigns)option($('historyCampaign'),c.id,c.campaignName||c.id);$('historyCampaign').value=campaign.id;syncCampaignNavigation(campaign.id,campaign.campaignName);
 const chapters=[...(campaign.history?.chapters||[])].sort((a,b)=>(a.order||0)-(b.order||0));chapter=chapters.some(c=>c.id===chapterId)?chapterId:chapters[0]?.id||'';
 $('historyChapter').replaceChildren();for(const c of chapters)option($('historyChapter'),c.id,c.title);$('historyChapter').value=chapter;
 selected=eventId||'';dirty=false;render();status('Revisión '+snapshot.revision+' · '+graph.nodes.length+' sucesos');
}
async function work(fn){
 if(busy)return;busy=true;$('historyDetails').inert=true;$('historyViewport').inert=true;
 const ids=['historyCampaign','historyChapter','historyReload','historyNewChapter','historyNewEvent','historyUndo','historyZoom','historyCenter'];for(const id of ids)$(id).disabled=true;
 try{await fn();}catch(e){status('Error: '+e.message);if(!dirty&&campaign)render();}
 finally{busy=false;$('historyDetails').inert=false;$('historyViewport').inert=false;for(const id of ids)$(id).disabled=false;$('historyNewEvent').disabled=!chapter;$('historyCenter').disabled=!selected;}
}
async function save(op){
 if(op.action!=='edit'&&!allow()||busy)return;
 if(op.action==='edit'&&op.id!==selected)return;
 await work(async()=>{
  const result=await saveStory(db,campaign.id,snapshot.revision,op),id=campaign.id;
  const targetChapter=result.ref.kind==='chapters'?result.ref.id:op.patch?.chapterId||chapter;
  if(op.action==='create'&&result.ref.kind==='historyEvents')inspectorOpen=true;
  await load(id,targetChapter,result.ref.kind==='historyEvents'?result.ref.id:selected);
  status('Guardado confirmado · revisión '+snapshot.revision);
 });
}
$('historyCampaign').onchange=()=>{if(!allow()){$('historyCampaign').value=campaign.id;return;}work(()=>load($('historyCampaign').value));};
$('historyChapter').onchange=()=>{if(!allow()){$('historyChapter').value=chapter;return;}chapter=$('historyChapter').value;selected='';inspectorOpen=false;$('historySettings').open=false;render();viewport.scrollTo(0,0);status('Revisión '+snapshot.revision+' · '+graph.nodes.length+' sucesos');};
$('historyReload').onclick=()=>{if(allow())work(()=>load(campaign?.id,chapter,selected));};
function changeZoom(delta){const s=$('historyZoom'),i=Math.max(0,Math.min(s.options.length-1,s.selectedIndex+delta));if(i===s.selectedIndex)return;const x=(viewport.scrollLeft+viewport.clientWidth/2)/zoom(),y=(viewport.scrollTop+viewport.clientHeight/2)/zoom();s.selectedIndex=i;resize();viewport.scrollTo(x*zoom()-viewport.clientWidth/2,y*zoom()-viewport.clientHeight/2);}
$('historyZoom').onchange=resize;
$('historyZoomIn').onclick=()=>changeZoom(1);$('historyZoomOut').onclick=()=>changeZoom(-1);
$('historyClose').onclick=()=>{if(allow()){inspectorOpen=false;$('historyDetails').hidden=true;}};
viewport.addEventListener('pointerdown',e=>{if(e.target.closest('.history-node')||e.button!==0||!allow())return;inspectorOpen=false;$('historyDetails').hidden=true;pan={id:e.pointerId,x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};viewport.setPointerCapture(e.pointerId);viewport.classList.add('panning');});
viewport.addEventListener('pointermove',e=>{if(pan?.id===e.pointerId)viewport.scrollTo(pan.left+pan.x-e.clientX,pan.top+pan.y-e.clientY);});
function stopPan(e){if(pan?.id===e.pointerId){pan=null;viewport.classList.remove('panning');}}
viewport.addEventListener('pointerup',stopPan);viewport.addEventListener('pointercancel',stopPan);viewport.addEventListener('lostpointercapture',stopPan);
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#historySettings'))$('historySettings').open=false;});

$('historyCenter').onclick=()=>{const n=graph.nodes.find(n=>n.id===selected);if(n)viewport.scrollTo({left:Math.max(0,(n.x+110)*zoom()-viewport.clientWidth/2),top:Math.max(0,(n.y+54)*zoom()-viewport.clientHeight/2)});};
$('historyNewChapter').onclick=()=>{if(!allow())return;const title=prompt('Título del capítulo','Nuevo capítulo');if(title?.trim())save({action:'create',kind:'chapters',title});};
$('historyNewEvent').onclick=()=>{if(!allow()||!chapter)return;const title=prompt('Título del suceso','Nuevo suceso');if(title?.trim())save({action:'create',kind:'historyEvents',title,chapterId:chapter});};
$('historyUndo').onclick=()=>{if(allow()&&confirm('¿Deshacer el último cambio narrativo?'))work(async()=>{await undoFichaOrganization(db,campaign.id,snapshot.revision,'story');await load(campaign.id,chapter,selected);status('Cambio restaurado · revisión '+snapshot.revision);});};
window.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue='';}});
function element(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;}
function compactEditor(){
 const host=$('historyEditor');
 for(const n of [...host.children].filter(n=>n.tagName==='H2'||n.tagName==='P'))n.hidden=true;
 for(const select of host.querySelectorAll('select[multiple]')){
  const label=select.getAttribute('aria-label'),wrap=element('details'),head=element('summary'),tree=element('div');
  wrap.className='history-choice-tree';wrap.dataset.choice=label;
  const opts=new Map([...select.options].map(o=>[o.value,o])),rendered=new Set();
  const update=()=>head.textContent=label+' · '+select.selectedOptions.length;
  update();wrap.append(head,tree);
  const old=select.parentElement;old.after(wrap);old.hidden=true;
  function branch(parent,title){const d=element('details'),s=element('summary',title);d.append(s);parent.append(d);return d;}
  function check(parent,id){const o=opts.get(id);if(!o||rendered.has(id))return;rendered.add(id);
   const l=element('label'),input=element('input');input.type='checkbox';input.checked=o.selected;input.dataset.ref=id;input.setAttribute('aria-label',o.textContent);
   input.onchange=()=>{o.selected=input.checked;select.dispatchEvent(new Event('change',{bubbles:true}));update();};
   l.append(input,document.createTextNode(o.textContent));parent.append(l);
  }
  function hierarchy(parent,rows,idOf,parentOf){
   const by=new Map(rows.map(r=>[idOf(r),r])),children=new Map();
   for(const r of rows){const p=parentOf(r);if(!children.has(p))children.set(p,[]);children.get(p).push(r);}
   const seen=new Set();
   function visit(r,host,depth){const id=idOf(r);if(seen.has(id))return;seen.add(id);const kids=children.get(id)||[];let container=host;
    if(kids.length&&depth<32){container=branch(host,r.name||r.title||id);check(container,id);for(const kid of kids)visit(kid,container,depth+1);}else check(container,id);
   }
   for(const r of rows)if(!by.has(parentOf(r)))visit(r,parent,0);
   for(const r of rows)if(!seen.has(idOf(r)))visit(r,parent,0);
  }
  if(label==='Fichas vinculadas'){
   const names={locations:'Localizaciones',organisations:'Organizaciones',creatures:'Criaturas',quests:'Misiones',things:'Elementos'};
   for(const [type,title] of Object.entries(names)){const rows=(campaign.entries||[]).filter(e=>e.type===type);if(rows.length)hierarchy(branch(tree,title),rows,r=>r.id,r=>r.parentId);}
  }else if(label==='Escenas vinculadas'){hierarchy(tree,campaign.atlas?.scenes||[],r=>r.id,r=>r.parentSceneId);}
  else if(label==='Marcadores vinculados'){
   for(const s of campaign.atlas?.scenes||[]){const ids=(s.markers||[]).map(m=>s.id+'::'+m.id).filter(id=>opts.has(id));if(ids.length){const d=branch(tree,s.name||s.id);for(const id of ids)check(d,id);}}
  }else if(label==='Sucesos necesarios'){
   for(const ch of campaign.history?.chapters||[]){const rows=(campaign.history?.events||[]).filter(e=>e.chapterId===ch.id&&opts.has(e.id));if(rows.length){const d=branch(tree,ch.title);for(const r of rows)check(d,r.id);}}
  }
  const remaining=[...opts.keys()].filter(id=>!rendered.has(id));if(remaining.length){const d=branch(tree,'Otros vínculos');for(const id of remaining)check(d,id);}
 }
}
function drawFicha(ref){
 const e=resolveEntity(modalData.registry,ref),host=$('historyFichaBody');host.replaceChildren();
 $('historyFichaBack').hidden=modalStack.length<2;$('historyFichaTitle').textContent=e?.label||'Ficha no disponible';if(!e)return;
 const data=e.data,description=data.description||data.notes||data.playerText;
 if(typeof description==='string'&&description.trim()){const p=element('p',description);p.className='history-ficha-description';host.append(p);}
 for(const [k,label] of [['type','Tipo'],['subtype','Clase'],['status','Estado']])if(typeof data[k]==='string'&&data[k])host.append(element('p',label+': '+data[k]));
 host.append(element('h3','Relaciones'));
 const links=relationsFor(modalData.document,ref);
 if(!links.length)host.append(element('p','Sin relaciones registradas.'));
 for(const r of links){const other=entityKey(r.from)===entityKey(ref)?r.to:r.from,target=resolveEntity(modalData.registry,other),row=element('article');
  const b=element('button',(target?.label||'Ficha no disponible')+' · '+r.type);b.type='button';b.disabled=!target;
  b.onclick=()=>{modalStack.push(other);drawFicha(other);};row.append(b);if(r.description)row.append(element('p',r.description));host.append(row);
 }
}
function openFicha(ref){
 try{modalData=campaignDocument(snapshot.profile,campaign.id);modalStack=[ref];drawFicha(ref);$('historyFichaModal').showModal();}catch(e){status('Error: '+e.message);}
}
$('historyFichaClose').onclick=()=>$('historyFichaModal').close();
$('historyFichaBack').onclick=()=>{if(modalStack.length>1){modalStack.pop();drawFicha(modalStack.at(-1));}};
$('historyFichaModal').addEventListener('close',()=>{modalStack=[];modalData=null;$('historyFichaBody').replaceChildren();});
await work(()=>load(params.get('campaign'),params.get('chapter'),params.get('event')));
