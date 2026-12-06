import {syncCampaignNavigation} from './forja-theme.mjs';
import {openForjaDB,readCandidateProfile,undoBoards} from './forja-db.mjs';
import {entityKey,ENTITY_KINDS} from './entities.mjs';
import {boardSnapshot,saveBoards} from './board-service.mjs';
import {CARD,newBoard,addNode,moveNode,removeNode,arrange,addEdge,centralRelation,importRelations,removeGroup,extent} from './boards.mjs';
const $=id=>document.getElementById(id),uid=()=>crypto.randomUUID(),svgNS='http://www.w3.org/2000/svg';
const labels={entries:'Cuaderno',scenes:'Atlas',markers:'Marcadores',markerSheets:'Fichas internas',missions:'Misiones',milestones:'Hitos',chapters:'Capítulos',historyEvents:'Historia',creatures:'Bestiario',creatureCategories:'Categorías',characters:'Personajes',organisations:'Organizaciones','organisation.members':'Miembros','organisation.hierarchyLevels':'Niveles','organisation.objects':'Objetos',players:'Jugadores',calendarEvents:'Calendario'};
let db,snapshot,state,doc,boardId,selected=null,additions=[],dirty=false,busy=false,drag=null,ignoreScroll=false;
const board=()=>doc?.boards.find(b=>b.id===boardId),node=()=>board()?.nodes.find(n=>n.id===selected),label=ref=>state.registry.get(entityKey(ref))?.label||ref.id;
const status=s=>$('status').textContent=s;
function opt(el,v,t){const o=document.createElement('option');o.value=v;o.textContent=t;el.append(o);}
function button(host,t,fn){const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=()=>act(fn);host.append(b);return b;}
function text(host,t,tag='p'){const e=document.createElement(tag);e.textContent=t;host.append(e);return e;}
function act(fn){if(busy||!state)return;try{fn();}catch(e){status('Error: '+e.message);}}
function mark(){dirty=true;$('saveBoards').disabled=busy;status('Cambios sin guardar · revisión '+snapshot.revision);}
function replaceBoard(b){const i=doc.boards.findIndex(x=>x.id===b.id);doc.boards[i]=b;mark();}
function point(clientX,clientY){const v=$('viewport'),r=v.getBoundingClientRect(),z=board().viewport.zoom;return{x:(v.scrollLeft+clientX-r.left-v.clientLeft)/z,y:(v.scrollTop+clientY-r.top-v.clientTop)/z};}
function add(ref,x,y){const id=uid();replaceBoard(addNode(board(),ref,id,x,y));selected=id;render();}
function svg(tag,attrs={},value){const e=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(value!==undefined)e.textContent=value;return e;}
function drawEdges(){
 const b=board(),host=$('edges');host.replaceChildren();
 const defs=svg('defs'),arrow=svg('marker',{id:'t-arrow',viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:7,markerHeight:7,orient:'auto-start-reverse'});arrow.append(svg('path',{d:'M0 0 L10 5 L0 10 z',fill:'currentColor'}));defs.append(arrow);host.append(defs);
 const map=new Map(b.nodes.map(n=>[n.id,n]));
 for(const e of b.edges){
  const a=map.get(e.from),z=map.get(e.to);if(!a||!z)continue;
  const ax=a.x+CARD.width/2,ay=a.y+CARD.height/2,bx=z.x+CARD.width/2,by=z.y+CARD.height/2,dx=bx-ax,dy=by-ay;
  const t=1/Math.max(Math.abs(dx)/(CARD.width/2+3),Math.abs(dy)/(CARD.height/2+3),1),x1=ax+dx*t,y1=ay+dy*t,x2=bx-dx*t,y2=by-dy*t;
  const path=svg('line',{x1,y1,x2,y2,class:'t-edge','marker-end':'url(#t-arrow)'});if(e.direction==='bidirectional')path.setAttribute('marker-start','url(#t-arrow)');host.append(path,svg('text',{x:(x1+x2)/2,y:(y1+y2)/2-5,class:'t-edge-label'},e.label+(e.ruleId?' ⚑':'')));
 }
}
function drawBoard(restore=false){
 const b=board(),v=$('viewport'),surface=$('surface'),space=$('spacer'),size=extent(b),zoom=b.viewport.zoom;
 surface.style.width=size.width+'px';surface.style.height=size.height+'px';surface.style.transform='scale('+zoom+')';space.style.width=size.width*zoom+'px';space.style.height=size.height*zoom+'px';$('zoomLabel').textContent=Math.round(zoom*100)+'%';
 $('nodes').replaceChildren();for(const n of b.nodes){
  const card=document.createElement('button');card.type='button';card.className='t-node';card.dataset.id=n.id;card.style.left=n.x+'px';card.style.top=n.y+'px';card.setAttribute('aria-pressed',String(n.id===selected));card.title=label(n.ref);
  const group=b.groups.find(g=>g.id===n.groupId);if(group)card.style.setProperty('--node-color',group.color);
  text(card,labels[n.ref.kind]||n.ref.kind,'small');text(card,label(n.ref),'strong');text(card,n.notes||group?.name||'Ficha vinculada','small');
  card.onclick=()=>{selected=n.id;updateSelection();};
  card.onpointerdown=e=>{if(e.button!==0||busy)return;e.stopPropagation();selected=n.id;updateSelection();const p=point(e.clientX,e.clientY);drag={type:'node',id:n.id,dx:p.x-n.x,dy:p.y-n.y,startX:e.clientX,startY:e.clientY,x:n.x,y:n.y,card,pointer:e.pointerId};card.setPointerCapture(e.pointerId);};
  $('nodes').append(card);
 }
 drawEdges();
 if(restore){ignoreScroll=true;v.scrollLeft=b.viewport.x;v.scrollTop=b.viewport.y;requestAnimationFrame(()=>{ignoreScroll=false;});}
}
function updateSelection(){for(const b of $('nodes').children)b.setAttribute('aria-pressed',String(b.dataset.id===selected));drawInspector();}
function drawLibrary(){
 const b=board(),kind=$('kind').value,q=$('search').value.toLocaleLowerCase('es'),host=$('library');host.replaceChildren();
 const existing=new Set(b.nodes.map(n=>entityKey(n.ref)));
 for(const e of state.registry.values()){
  if(e.ref.campaignId!==state.campaign.id||(kind&&kind!==e.ref.kind)||!e.label.toLocaleLowerCase('es').includes(q))continue;
  const key=entityKey(e.ref),row=document.createElement('div');row.className='t-library-row';text(row,e.label,'strong');text(row,labels[e.ref.kind]||e.ref.kind,'small');
  if(existing.has(key))text(row,'En tablero','small');else{
   row.draggable=true;row.ondragstart=ev=>{ev.dataTransfer.setData('application/x-forja-entity',key);ev.dataTransfer.effectAllowed='copy';};
   button(row,'Añadir',()=>{const v=$('viewport'),z=b.viewport.zoom;add(e.ref,v.scrollLeft/z+40,v.scrollTop/z+40);});
  }host.append(row);
 }
}
function drawInspector(){
 const b=board(),n=node(),legend=$('legend');legend.replaceChildren();
 for(const g of b.groups){const row=document.createElement('div');row.className='t-legend-row';const sw=document.createElement('span');sw.className='t-swatch';sw.style.background=g.color;row.append(sw,document.createTextNode(g.name));
  button(row,'Editar',()=>{const name=prompt('Nombre del grupo',g.name);if(name===null)return;const color=prompt('Color hexadecimal',g.color);if(color===null)return;if(!name.trim()||name.trim().length>200||!/^#[0-9a-f]{6}$/i.test(color))throw Error('Nombre o color inválido');g.name=name.trim();g.color=color;mark();render();});
  button(row,'Quitar',()=>{if(confirm('Quitar este grupo de color?')){replaceBoard(removeGroup(b,g.id));render();}});legend.append(row);}
 $('inspector').hidden=!n;$('selection').textContent=n?label(n.ref):'Selecciona un nodo.';if(!n)return;
 $('nodeGroup').replaceChildren();opt($('nodeGroup'),'','Sin grupo');for(const g of b.groups)opt($('nodeGroup'),g.id,g.name);$('nodeGroup').value=n.groupId||'';
 $('notes').value=n.notes;$('original').textContent=JSON.stringify(state.registry.get(entityKey(n.ref))?.data??{},null,2);
 $('target').replaceChildren();opt($('target'),'','Selecciona destino');for(const other of b.nodes)if(other.id!==n.id)opt($('target'),other.id,label(other.ref));
 $('rule').replaceChildren();opt($('rule'),'','Sin regla');for(const r of state.rules)opt($('rule'),r.id,r.title);
 $('connections').replaceChildren();for(const e of b.edges.filter(e=>e.from===n.id||e.to===n.id)){
  const a=document.createElement('article'),other=b.nodes.find(x=>x.id===(e.from===n.id?e.to:e.from));
  text(a,e.label+' · '+label(other.ref));if(e.description)text(a,e.description,'small');
  if(e.ruleId)text(a,'Regla: '+(state.rules.find(r=>r.id===e.ruleId)?.title||'No disponible'),'small');
  if(e.relationId)text(a,[...state.entities.relations,...additions].some(r=>r.id===e.relationId)?'Relación central vinculada':'Relación central ya no disponible','small');
  button(a,'Quitar conexión',()=>{b.edges=b.edges.filter(x=>x.id!==e.id);additions=additions.filter(r=>doc.boards.some(b=>b.edges.some(x=>x.relationId===r.id)));mark();render();});
  $('connections').append(a);
 }
}
function render(restore=false){
 const b=board();$('board').replaceChildren();for(const x of doc.boards)opt($('board'),x.id,x.title);$('board').value=boardId||'';$('board').disabled=!doc.boards.length;
 for(const id of ['renameBoard','deleteBoard','arrange','importRelations'])$(id).disabled=!b||busy;
 $('workspace').hidden=!b;if(!b)return;
 if(!node())selected=null;drawBoard(restore);drawLibrary();drawInspector();
}
function chooseBoard(id){boardId=id;selected=null;render(true);}
function captureViewport(){const b=board(),v=$('viewport');if(!b)return;const x=v.scrollLeft,y=v.scrollTop;if(b.viewport.x!==x||b.viewport.y!==y){b.viewport.x=x;b.viewport.y=y;mark();}}
async function load(id,preferred){
 snapshot=await readCandidateProfile(db);const campaignId=id||snapshot.profile.activeCampaignId;
 state=boardSnapshot(snapshot.profile,campaignId);doc=state.boards;additions=[];dirty=false;
 $('campaign').replaceChildren();for(const c of snapshot.profile.campaigns)opt($('campaign'),c.id,c.campaignName||c.id);$('campaign').value=campaignId;$('campaign').disabled=false;syncCampaignNavigation(campaignId,state.campaign.campaignName);
 $('newBoard').disabled=false;$('undo').disabled=false;$('saveBoards').disabled=true;chooseBoard(doc.boards.some(b=>b.id===preferred)?preferred:doc.boards[0]?.id);status('Revisión '+snapshot.revision+' · '+doc.boards.length+' tableros · '+state.warnings.length+' avisos de vínculos previos.');
}
async function locked(fn){if(busy)return;busy=true;$('workspace').inert=true;$('campaign').disabled=true;$('board').disabled=true;try{await fn();}catch(e){status('Error: '+e.message);}finally{busy=false;$('workspace').inert=false;$('campaign').disabled=!state;$('board').disabled=!doc?.boards.length;$('saveBoards').disabled=!dirty;}}
$('campaign').onchange=()=>{if(dirty&&!confirm('Descartar cambios sin guardar?')){$('campaign').value=state.campaign.id;return;}locked(()=>load($('campaign').value));};
$('board').onchange=()=>act(()=>{captureViewport();chooseBoard($('board').value);});
$('newBoard').onclick=()=>act(()=>{const name=prompt('Nombre del tablero');if(name===null)return;const b=newBoard(uid(),name.trim());captureViewport();doc.boards.push(b);mark();chooseBoard(b.id);});
$('renameBoard').onclick=()=>act(()=>{const name=prompt('Nombre del tablero',board().title);if(name===null)return;if(!name.trim()||name.trim().length>200)throw Error('Nombre inválido');board().title=name.trim();mark();render();});
$('deleteBoard').onclick=()=>act(()=>{if(!confirm('Eliminar únicamente este tablero? Las fichas y relaciones centrales se conservan.'))return;doc.boards=doc.boards.filter(b=>b.id!==boardId);additions=additions.filter(r=>doc.boards.some(b=>b.edges.some(e=>e.relationId===r.id)));mark();chooseBoard(doc.boards[0]?.id);});
$('arrange').onclick=()=>act(()=>{if(confirm('Reordenar las posiciones de todas las fichas de este tablero?')){replaceBoard(arrange(board()));render();}});
$('importRelations').onclick=()=>act(()=>{replaceBoard(importRelations(board(),[...state.entities.relations,...additions],uid));render();});
$('kind').onchange=()=>act(drawLibrary);$('search').oninput=()=>act(drawLibrary);
$('nodeGroup').onchange=()=>act(()=>{if(!node())return;node().groupId=$('nodeGroup').value||null;mark();drawBoard();});
$('notes').oninput=()=>act(()=>{if(!node())return;node().notes=$('notes').value;mark();drawBoard();});
$('removeNode').onclick=()=>act(()=>{if(confirm('Quitar solo del tablero?')){replaceBoard(removeNode(board(),selected));additions=additions.filter(r=>doc.boards.some(b=>b.edges.some(e=>e.relationId===r.id)));selected=null;render();}});
$('groupForm').onsubmit=e=>{e.preventDefault();act(()=>{const name=$('groupName').value.trim();if(!name)throw Error('Nombre requerido');board().groups.push({id:uid(),name,color:$('groupColor').value});$('groupName').value='';mark();drawInspector();});};
$('edgeForm').onsubmit=e=>{e.preventDefault();act(()=>{const edge={id:uid(),from:selected,to:$('target').value,label:$('edgeLabel').value.trim(),description:$('edgeDescription').value,direction:$('direction').value,ruleId:$('rule').value||null,relationId:null};if(!edge.label)throw Error('Nombre requerido');
 let relation=null;
 if($('publish').checked){relation=centralRelation(board(),edge,state.registry,uid());const same=[...state.entities.relations,...additions].find(r=>entityKey(r.from)===entityKey(relation.from)&&entityKey(r.to)===entityKey(relation.to)&&r.type===relation.type&&r.description===relation.description&&r.direction===relation.direction);if(same){edge.relationId=same.id;relation=null;}else edge.relationId=relation.id;}
 const next=addEdge(board(),edge);if(relation)additions.push(relation);replaceBoard(next);$('edgeLabel').value='';$('edgeDescription').value='';render();});};
function zoom(delta){const b=board(),v=$('viewport'),old=b.viewport.zoom,next=Math.min(2,Math.max(.25,Math.round((old+delta)*100)/100));b.viewport.x=v.scrollLeft/old*next;b.viewport.y=v.scrollTop/old*next;b.viewport.zoom=next;mark();drawBoard(true);}
$('zoomIn').onclick=()=>act(()=>zoom(.15));$('zoomOut').onclick=()=>act(()=>zoom(-.15));$('center').onclick=()=>act(()=>{board().viewport.x=0;board().viewport.y=0;mark();drawBoard(true);});
const v=$('viewport');
v.ondragover=e=>{if(!busy&&board()){e.preventDefault();e.dataTransfer.dropEffect='copy';}};
v.ondrop=e=>{e.preventDefault();act(()=>{const item=state.registry.get(e.dataTransfer.getData('application/x-forja-entity'));if(!item||item.ref.campaignId!==state.campaign.id)throw Error('Ficha inválida');const p=point(e.clientX,e.clientY);add(item.ref,p.x,p.y);});};
v.onpointerdown=e=>{if(busy||!board()||e.button!==0||e.target.closest('.t-node')||e.target===v)return;drag={type:'pan',pointer:e.pointerId,startX:e.clientX,startY:e.clientY,x:v.scrollLeft,y:v.scrollTop};v.setPointerCapture(e.pointerId);};
v.onpointermove=e=>{if(!drag||drag.pointer!==e.pointerId)return;if(drag.type==='pan'){v.scrollLeft=drag.x-(e.clientX-drag.startX);v.scrollTop=drag.y-(e.clientY-drag.startY);}else{const p=point(e.clientX,e.clientY);drag.x=p.x-drag.dx;drag.y=p.y-drag.dy;drag.card.style.left=drag.x+'px';drag.card.style.top=drag.y+'px';}};
function endDrag(e,cancel=false){if(!drag||drag.pointer!==e.pointerId)return;const d=drag;drag=null;if(d.type==='node'){if(!cancel&&(Math.abs(e.clientX-d.startX)>3||Math.abs(e.clientY-d.startY)>3))act(()=>{replaceBoard(moveNode(board(),d.id,d.x,d.y));});render();}else captureViewport();}
v.onpointerup=e=>endDrag(e);v.onpointercancel=e=>endDrag(e,true);
v.onscroll=()=>{if(!ignoreScroll&&!busy&&board())captureViewport();};
v.onkeydown=e=>{if(!selected||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();act(()=>{const n=node(),d=e.shiftKey?50:20;replaceBoard(moveNode(board(),n.id,n.x+({ArrowLeft:-d,ArrowRight:d}[e.key]||0),n.y+({ArrowUp:-d,ArrowDown:d}[e.key]||0)));render();$('nodes').querySelector('[aria-pressed=true]')?.focus();});};
$('saveBoards').onclick=()=>{captureViewport();locked(async()=>{const revision=await saveBoards(db,state.campaign.id,snapshot.revision,doc,additions);await load(state.campaign.id,boardId);status('Guardado confirmado · revisión '+revision);});};
$('reload').onclick=()=>{if(!dirty||confirm('Descartar cambios?'))locked(()=>load(state?.campaign.id,boardId));};
$('undo').onclick=()=>{if(!dirty&&confirm('Deshacer último guardado de Tramas?'))locked(async()=>{await undoBoards(db,state.campaign.id,snapshot.revision);await load(state.campaign.id,boardId);});};
window.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue='';}});
opt($('kind'),'','Todas');for(const k of ENTITY_KINDS)opt($('kind'),k,labels[k]||k);
await locked(async()=>{db=await openForjaDB();await load(new URLSearchParams(location.search).get('campaign'));});
