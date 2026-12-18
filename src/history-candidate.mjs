import {syncCampaignNavigation} from './forja-theme.mjs';
import {openForjaDB,readCandidateProfile,undoFichaOrganization} from './forja-db.mjs';
import {saveStory} from './story-service.mjs';
import {historyGraph,historyPosition,HISTORY_SIZE,HISTORY_TYPES,HISTORY_TYPE_LABELS} from './story-model.mjs';
import {renderStory} from './story-editor.mjs';
import {entityKey,resolveEntity} from './entities.mjs';
import {campaignDocument,relationsFor} from './entity-service.mjs';
const $=id=>document.getElementById(id),viewport=$('historyViewport'),stage=$('historyStage');
let db,snapshot,campaign,chapter,selected='',busy=false,dirty=false,drag=null,graph={nodes:[],edges:[],external:[]};
const cards=new Map(),status=t=>{const el=$('historyStatus');el.textContent=t;el.classList.toggle('history-status-visible',!/^Revisión /.test(t));};
let inspectorOpen=false,pan=null,modalStack=[],modalData=null,connectionDrag=null,connectionSource='',connectMode=false,linkDraft=null,createPosition=null;
const svgNS='http://www.w3.org/2000/svg';
const labels={available:'Disponible',locked:'Bloqueado',inProgress:'En curso',occurred:'Ocurrido',discarded:'Descartado'};
const params=new URLSearchParams(location.search);
function option(select,id,title){select.add(new Option(title,id));}
function allow(){if(busy||drag||connectionDrag)return false;if(dirty){status('Guarda o descarta los cambios del suceso primero.');return false;}return true;}
function zoom(){return Number($('historyZoom').value);}
function resize(){const z=zoom();$('historySpace').style.width=HISTORY_SIZE.width*z+'px';$('historySpace').style.height=HISTORY_SIZE.height*z+'px';stage.style.transform='scale('+z+')';}
function svgElement(tag,attrs={},value){const n=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(value!==undefined)n.textContent=value;return n;}
function anchor(n,side,offset=0){const w=HISTORY_SIZE.nodeWidth,h=HISTORY_SIZE.nodeHeight;return side==='left'?{x:n.x,y:n.y+h/2+offset,dx:-1,dy:0}:side==='right'?{x:n.x+w,y:n.y+h/2+offset,dx:1,dy:0}:side==='top'?{x:n.x+w/2+offset,y:n.y,dx:0,dy:-1}:{x:n.x+w/2+offset,y:n.y+h,dx:0,dy:1};}
function edgeAnchors(a,b,offset=0){const dx=b.x-a.x,dy=b.y-a.y;if(Math.abs(dx)>=Math.abs(dy)*1.5)return [anchor(a,dx>=0?'right':'left',offset),anchor(b,dx>=0?'left':'right',offset)];return [anchor(a,dy>=0?'bottom':'top',offset),anchor(b,dy>=0?'top':'bottom',offset)];}
function curve(a,b){const d=Math.max(32,Math.min(180,Math.hypot(b.x-a.x,b.y-a.y)*.45));return 'M '+a.x+' '+a.y+' C '+(a.x+a.dx*d)+' '+(a.y+a.dy*d)+' '+(b.x+b.dx*d)+' '+(b.y+b.dy*d)+' '+b.x+' '+b.y;}
function drawEdges(){
 const svg=$('historyEdges');svg.replaceChildren();
 const defs=svgElement('defs');for(const kind of ['requirement','relation']){const marker=svgElement('marker',{id:'history-arrow-'+kind,viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:6,markerHeight:6,orient:'auto-start-reverse'});marker.append(svgElement('path',{d:'M0 0 L10 5 L0 10 z',class:'history-arrow-'+kind}));defs.append(marker);}svg.append(defs);
 const map=new Map(graph.nodes.map(n=>[n.id,n])),pairCounts=new Map();const pairKey=e=>JSON.stringify([e.from,e.to].sort());for(const e of graph.edges){const key=pairKey(e);pairCounts.set(key,(pairCounts.get(key)||0)+1);}
 for(const e of graph.edges){const a=map.get(e.from),b=map.get(e.to);if(!a||!b)continue;const parallel=pairCounts.get(pairKey(e))>1;const [start,end]=edgeAnchors(a,b,parallel?(e.kind==='relation'?9:-9):0),d=curve(start,end);
  const path=svgElement('path',{d,class:'history-edge history-edge--'+e.kind,'marker-end':'url(#history-arrow-'+e.kind+')'});if(e.direction==='bidirectional')path.setAttribute('marker-start','url(#history-arrow-'+e.kind+')');
  const hit=svgElement('path',{d,class:'history-edge-hit',tabindex:'0',role:'button','aria-label':(e.kind==='requirement'?'Requisito':'Relación')+': '+a.title+' → '+b.title+(e.label?' · '+e.label:'')});hit.append(svgElement('title',{},(e.label|| (e.kind==='requirement'?'Requisito narrativo':'Relación libre'))+' · '+a.title+' → '+b.title));hit.onpointerdown=ev=>ev.stopPropagation();hit.onclick=ev=>{ev.stopPropagation();if(allow())openLink(e.from,e.to,e);};hit.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();if(allow())openLink(e.from,e.to,e);}};
  svg.append(path,hit);if(e.label){const label=svgElement('text',{x:(start.x+end.x)/2,y:(start.y+end.y)/2-8,class:'history-edge-label'},e.label);svg.append(label);}
 }
 if(connectionDrag){const a=connectionDrag.start,b=connectionDrag.point;svg.append(svgElement('path',{d:curve(a,{...b,dx:0,dy:0}),class:'history-edge-preview'}));}
}
function canvasPoint(e){const r=stage.getBoundingClientRect();return {x:(e.clientX-r.left)/zoom(),y:(e.clientY-r.top)/zoom()};}
function resetConnect(){connectMode=false;connectionSource='';$('historyConnect').setAttribute('aria-pressed','false');for(const b of cards.values())b.classList.remove('history-connecting');}
function chooseConnection(id){if(!allow())return;if(!connectionSource){connectionSource=id;connectMode=true;$('historyConnect').setAttribute('aria-pressed','true');cards.get(id)?.classList.add('history-connecting');status('Selecciona el suceso de destino.');return;}const from=connectionSource;resetConnect();if(from!==id)openLink(from,id);else status('Selecciona otro suceso para conectar.');}
function addPort(card,n,side){
 const p=document.createElement('button');p.type='button';p.className='history-port history-port--'+side;p.title='Arrastra para conectar';p.setAttribute('aria-label','Conectar '+n.title+' desde '+({left:'izquierda',right:'derecha',top:'arriba',bottom:'abajo'}[side]));p.dataset.portEvent=n.id;
 p.onpointerdown=e=>{if(e.button!==0||!allow())return;e.preventDefault();e.stopPropagation();resetConnect();connectionDrag={id:e.pointerId,from:n.id,start:anchor(n,side),point:canvasPoint(e),clientX:e.clientX,clientY:e.clientY,moved:false};p.setPointerCapture(e.pointerId);card.classList.add('history-connecting');drawEdges();};
 p.onpointermove=e=>{if(connectionDrag?.id!==e.pointerId)return;connectionDrag.point=canvasPoint(e);if(Math.hypot(e.clientX-connectionDrag.clientX,e.clientY-connectionDrag.clientY)>5)connectionDrag.moved=true;drawEdges();};
 p.onpointerup=e=>{if(connectionDrag?.id!==e.pointerId)return;e.stopPropagation();const d=connectionDrag;connectionDrag=null;card.classList.remove('history-connecting');drawEdges();const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.history-node')?.dataset.eventId;if(d.moved&&target&&target!==d.from)openLink(d.from,target);else if(!d.moved)chooseConnection(d.from);};
 const cancel=e=>{if(connectionDrag?.id===e.pointerId){connectionDrag=null;card.classList.remove('history-connecting');drawEdges();}};p.onpointercancel=cancel;p.onlostpointercapture=cancel;
 p.onclick=e=>{e.preventDefault();e.stopPropagation();if(e.detail===0&&!connectionDrag)chooseConnection(n.id);};
 card.append(p);
}
function selectEvent(id,open=inspectorOpen){
 selected=id;inspectorOpen=!!id&&open;$('historyDetails').hidden=!inspectorOpen;
 for(const [k,b] of cards){b.dataset.selected=String(k===selected);b.querySelector('.history-node-main')?.setAttribute('aria-pressed',String(k===selected));}
 const e=graph.nodes.find(n=>n.id===id);$('historyCenter').disabled=!e;$('historyEntity').hidden=!e;
 $('historySelection').textContent=e?e.title+' · '+(labels[e.status]||e.status):'Selecciona una tarjeta.';
 const ref=e?{campaignId:campaign.id,kind:'historyEvents',owner:'',id:e.id}:null;
 if(e)$('historyEntity').onclick=()=>openFicha(ref);
 renderStory($('historyEditor'),campaign,e?{ref,data:e}:null,save,()=>{dirty=true;status('Cambios sin guardar.');},()=>{if(confirm('¿Descartar cambios?')){dirty=false;selectEvent(id);status('Borrador descartado.');}},()=>{});
 if(e){compactEditor();drawInspectorLinks(e);}
 if(e){const external=graph.external.filter(x=>x.to===e.id&&x.kind==='requirement');if(external.length){const p=document.createElement('p');p.textContent='Requisitos de otros capítulos o no resueltos: '+external.map(x=>x.title).join(', ');$('historyEditor').append(p);}}
}
function drawInspectorLinks(event){
 const connections=graph.edges.filter(e=>e.from===event.id||e.to===event.id);const external=graph.external.filter(e=>e.kind==='relation'&&e.from===event.id);
 if(!connections.length&&!external.length)return;
 const box=element('details'),head=element('summary','Conexiones del tablero · '+(connections.length+external.length));box.className='history-choice-tree';box.append(head);
 for(const e of connections){const other=graph.nodes.find(n=>n.id===(e.from===event.id?e.to:e.from));if(!other)continue;const b=element('button',(e.direction==='bidirectional'?'↔':e.from===event.id?'→':'←')+' '+other.title+' · '+(e.kind==='requirement'?'Requisito':e.label||'Relación'));b.type='button';b.className='history-inspector-link';b.onclick=()=>openLink(e.from,e.to,e);box.append(b);}
 for(const e of external)box.append(element('p','Otro capítulo · '+e.title+(e.label?' · '+e.label:'')));
 $('historyEditor').append(box);
}
function render(){
 resetConnect();graph=historyGraph(campaign,chapter);cards.clear();$('historyNodes').replaceChildren();drawEdges();
 for(const n of graph.nodes){
  const b=document.createElement('div');b.className='history-node';b.setAttribute('role','group');b.dataset.eventId=n.id;b.dataset.state=n.status;b.style.left=n.x+'px';b.style.top=n.y+'px';
  const main=document.createElement('button');main.type='button';main.className='history-node-main';const t=document.createElement('strong');t.textContent=n.title;const s=document.createElement('small');s.textContent=(labels[n.status]||n.status)+' · '+(HISTORY_TYPE_LABELS[n.nodeType]||n.nodeType||'Suceso');main.append(t,s);b.dataset.nodeType=n.nodeType||'story';b.append(main);for(const side of ['left','right','top','bottom'])addPort(b,n,side);$('historyNodes').append(b);cards.set(n.id,b);
  main.onclick=()=>{if(connectMode){chooseConnection(n.id);return;}if(allow())selectEvent(n.id,true);};
  main.onkeydown=e=>{const delta={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-24],ArrowDown:[0,24]}[e.key];if(!delta)return;e.preventDefault();if(allow())save({action:'position',kind:'historyEvents',id:n.id,x:n.x+delta[0],y:n.y+delta[1]});};
  main.onpointerdown=e=>{if(e.button!==0||connectMode||!allow())return;selectEvent(n.id,true);drag={id:e.pointerId,node:n,card:b,startX:e.clientX,startY:e.clientY,x:n.x,y:n.y,moved:false};b.setPointerCapture(e.pointerId);};
  b.onpointermove=e=>{if(drag?.id!==e.pointerId)return;const d=drag,dx=(e.clientX-d.startX)/zoom(),dy=(e.clientY-d.startY)/zoom();if(!d.moved&&Math.hypot(dx,dy)<4)return;d.moved=true;Object.assign(n,historyPosition(d.x+dx,d.y+dy));b.style.left=n.x+'px';b.style.top=n.y+'px';drawEdges();};
  b.onpointerup=e=>{if(drag?.id!==e.pointerId)return;const d=drag;drag=null;if(b.hasPointerCapture(e.pointerId))b.releasePointerCapture(e.pointerId);if(d.moved)save({action:'position',kind:'historyEvents',id:n.id,x:n.x,y:n.y});};
  const cancel=e=>{if(drag?.id!==e.pointerId)return;const d=drag;drag=null;Object.assign(n,{x:d.x,y:d.y});b.style.left=n.x+'px';b.style.top=n.y+'px';drawEdges();};
  b.onpointercancel=cancel;b.onlostpointercapture=cancel;
 }
 if(!graph.nodes.some(n=>n.id===selected)){selected='';inspectorOpen=false;}
 selectEvent(selected);resize();
 $('historyChapterName').textContent=(campaign.history?.chapters||[]).find(c=>c.id===chapter)?.title||'Historia';
 $('historyNewEvent').disabled=!chapter;$('historyNewCuriosity').disabled=!chapter;$('historyConnect').disabled=graph.nodes.length<2;$('historyCenter').disabled=!selected;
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
 const ids=['historyCampaign','historyChapter','historyReload','historyNewChapter','historyNewEvent','historyNewCuriosity','historyConnect','historyUndo','historyZoom','historyCenter'];for(const id of ids)$(id).disabled=true;
 try{await fn();return true;}catch(e){status('Error: '+e.message);if(!dirty&&campaign)render();return false;}
 finally{busy=false;$('historyDetails').inert=false;$('historyViewport').inert=false;for(const id of ids)$(id).disabled=false;$('historyNewEvent').disabled=!chapter;$('historyNewCuriosity').disabled=!chapter;$('historyConnect').disabled=graph.nodes.length<2;$('historyCenter').disabled=!selected;}
}
async function save(op){
 if(op.action!=='edit'&&!allow()||busy)return;
 if(op.action==='edit'&&op.id!==selected)return;
 return await work(async()=>{
  const result=await saveStory(db,campaign.id,snapshot.revision,op),id=campaign.id;
  const targetChapter=result.ref.kind==='chapters'?result.ref.id:op.patch?.chapterId||chapter;
  if(op.action==='create'&&result.ref.kind==='historyEvents')inspectorOpen=true;
  await load(id,targetChapter,['link','unlink'].includes(op.action)?selected:result.ref.kind==='historyEvents'?result.ref.id:selected);
  if(op.action==='create'&&result.ref.kind==='historyEvents')centerEvent();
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
viewport.addEventListener('pointerdown',e=>{if(e.target.closest('.history-node,.history-edge-hit')||e.button!==0||!allow())return;if(connectMode){resetConnect();return;}inspectorOpen=false;$('historyDetails').hidden=true;pan={id:e.pointerId,x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};viewport.setPointerCapture(e.pointerId);viewport.classList.add('panning');});
viewport.addEventListener('pointermove',e=>{if(pan?.id===e.pointerId)viewport.scrollTo(pan.left+pan.x-e.clientX,pan.top+pan.y-e.clientY);});
function stopPan(e){if(pan?.id===e.pointerId){pan=null;viewport.classList.remove('panning');}}
viewport.addEventListener('pointerup',stopPan);viewport.addEventListener('pointercancel',stopPan);viewport.addEventListener('lostpointercapture',stopPan);
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#historySettings'))$('historySettings').open=false;});

function centerEvent(){const n=graph.nodes.find(n=>n.id===selected);if(n)viewport.scrollTo({left:Math.max(0,(n.x+110)*zoom()-viewport.clientWidth/2),top:Math.max(0,(n.y+54)*zoom()-viewport.clientHeight/2)});}
$('historyCenter').onclick=centerEvent;
$('historyNewChapter').onclick=()=>{if(!allow())return;const title=prompt('Título del capítulo','Nuevo capítulo');if(title?.trim())save({action:'create',kind:'chapters',title});};
$('historyNewEvent').onclick=()=>openCreate('story');$('historyNewCuriosity').onclick=()=>openCreate('curiosity');
$('historyConnect').onclick=()=>{if(!allow())return;if(connectMode){resetConnect();status('Conexión cancelada.');}else{connectMode=true;$('historyConnect').setAttribute('aria-pressed','true');status('Selecciona el suceso de origen y luego el de destino.');}};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&connectMode){resetConnect();status('Conexión cancelada.');}});
$('historyUndo').onclick=()=>{if(allow()&&confirm('¿Deshacer el último cambio narrativo?'))work(async()=>{await undoFichaOrganization(db,campaign.id,snapshot.revision,'story');await load(campaign.id,chapter,selected);status('Cambio restaurado · revisión '+snapshot.revision);});};
window.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue='';}});
function showError(id,message=''){const el=$(id);el.textContent=message;el.hidden=!message;}
function freeHistoryPosition(){
 const center=historyPosition((viewport.scrollLeft+viewport.clientWidth/2)/zoom()-HISTORY_SIZE.nodeWidth/2,(viewport.scrollTop+viewport.clientHeight/2)/zoom()-HISTORY_SIZE.nodeHeight/2);
 const free=p=>!graph.nodes.some(n=>Math.abs(p.x-n.x)<HISTORY_SIZE.nodeWidth+28&&Math.abs(p.y-n.y)<HISTORY_SIZE.nodeHeight+28);
 if(free(center))return center;
 for(let ring=1;ring<15;ring++)for(let y=-ring;y<=ring;y++)for(let x=-ring;x<=ring;x++){if(Math.max(Math.abs(x),Math.abs(y))!==ring)continue;const p=historyPosition(center.x+x*(HISTORY_SIZE.nodeWidth+30),center.y+y*(HISTORY_SIZE.nodeHeight+30));if(free(p))return p;}
 return center;
}
function openCreate(type){
 if(!allow()||!chapter)return;resetConnect();createPosition=freeHistoryPosition();$('historyCreateForm').reset();$('historyCreateType').replaceChildren();for(const k of HISTORY_TYPES)option($('historyCreateType'),k,HISTORY_TYPE_LABELS[k]);$('historyCreateType').value=type;$('historyCreateTitle').textContent=type==='curiosity'?'Nueva curiosidad':'Nuevo suceso';showError('historyCreateError');$('historyCreateDialog').showModal();$('historyCreateName').focus();
}
$('historyCreateType').onchange=()=>{$('historyCreateTitle').textContent=$('historyCreateType').value==='curiosity'?'Nueva curiosidad':'Nuevo suceso';};
for(const id of ['historyCreateClose','historyCreateCancel'])$(id).onclick=()=>{if(!busy)$('historyCreateDialog').close();};
$('historyCreateDialog').oncancel=e=>{if(busy)e.preventDefault();};
$('historyCreateForm').onsubmit=async e=>{e.preventDefault();if(!allow())return;const button=$('historyCreateSave');button.disabled=true;showError('historyCreateError');try{const ok=await save({action:'create',kind:'historyEvents',title:$('historyCreateName').value,description:$('historyCreateDescription').value,nodeType:$('historyCreateType').value,chapterId:chapter,...createPosition});if(ok)$('historyCreateDialog').close();else showError('historyCreateError',$('historyStatus').textContent);}finally{button.disabled=false;}};
function linkFields(){const requirement=$('historyLinkKind').value==='requirement';$('historyLinkFields').hidden=requirement;$('historyLinkHelp').textContent=requirement?'El suceso de destino necesita que el de origen haya ocurrido.':'Conecta los sucesos sin afectar al desbloqueo ni a los estados narrativos.';}
function openLink(from,to,existing=null){
 if(!allow()||from===to)return;const a=graph.nodes.find(n=>n.id===from),b=graph.nodes.find(n=>n.id===to);if(!a||!b)return;
 resetConnect();linkDraft={from,to,existing};$('historyLinkTitle').textContent=existing?'Editar conexión':'Conectar sucesos';$('historyLinkFrom').textContent=a.title;$('historyLinkTo').textContent=b.title;$('historyLinkKind').value=existing?.kind||'relation';$('historyLinkKind').disabled=!!existing;$('historyLinkLabel').value=existing?.label||'';$('historyLinkDirection').value=existing?.direction||'directed';$('historyLinkRemove').hidden=!existing;$('historyLinkSave').textContent=existing?'Guardar conexión':'Conectar';$('historyLinkSave').hidden=existing?.kind==='requirement';showError('historyLinkError');linkFields();$('historyLinkDialog').showModal();
}
$('historyLinkKind').onchange=linkFields;
for(const id of ['historyLinkClose','historyLinkCancel'])$(id).onclick=()=>{if(!busy)$('historyLinkDialog').close();};
$('historyLinkDialog').oncancel=e=>{if(busy)e.preventDefault();};
async function commitLink(action){
 if(!linkDraft||!allow())return;const kind=$('historyLinkKind').value,op={action,kind:'historyEvents',id:linkDraft.from,targetId:linkDraft.to,linkKind:kind,label:$('historyLinkLabel').value,direction:$('historyLinkDirection').value};
 $('historyLinkSave').disabled=true;$('historyLinkRemove').disabled=true;showError('historyLinkError');try{const ok=await save(op);if(ok)$('historyLinkDialog').close();else showError('historyLinkError',$('historyStatus').textContent);}finally{$('historyLinkSave').disabled=false;$('historyLinkRemove').disabled=false;}
}
$('historyLinkForm').onsubmit=e=>{e.preventDefault();commitLink('link');};
$('historyLinkRemove').onclick=()=>commitLink('unlink');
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
