import {syncCampaignNavigation} from './forja-theme.mjs';
import {openForjaDB,readCandidateProfile,undoBoards,equal} from './forja-db.mjs';
import {entityKey,ENTITY_KINDS} from './entities.mjs';
import {boardSnapshot,saveBoards} from './board-service.mjs';
import {boardBackupChanged,chooseBoardsBackup,disconnectBoardsBackup,inspectBoardsBackup,startBoardsBackup} from './board-backup.mjs';
import {notebookTree} from './ficha-authoring.mjs';
import {CARD,LIMIT,newBoard,addNode,moveNode,removeNode,arrange,addEdge,centralRelation,importRelations,removeGroup,extent} from './boards.mjs';
const $=id=>document.getElementById(id),uid=()=>crypto.randomUUID(),svgNS='http://www.w3.org/2000/svg';
const labels={entries:'Cuaderno',scenes:'Atlas',markers:'Marcadores',markerSheets:'Fichas internas',missions:'Misiones',milestones:'Hitos',chapters:'Capítulos',historyEvents:'Historia',creatures:'Bestiario',creatureCategories:'Categorías',characters:'Personajes',organisations:'Organizaciones','organisation.members':'Miembros','organisation.hierarchyLevels':'Niveles','organisation.objects':'Objetos',players:'Jugadores',calendarEvents:'Calendario'};
let db,snapshot,state,doc,boardId,selected=null,additions=[],dirty=false,busy=false,drag=null,ignoreScroll=false;
let savedBoards,saveTimer,saveTask=null,editVersion=0,localError=null;
const board=()=>doc?.boards.find(b=>b.id===boardId),node=()=>board()?.nodes.find(n=>n.id===selected),label=ref=>state.registry.get(entityKey(ref))?.label||ref.id;
const status=s=>{$('status').textContent=s;};
const typeColors={entries:'#c7a46d',creatures:'#87ad72',characters:'#79a9cb',organisations:'#b39ad8',scenes:'#da9a64',missions:'#d87e8a',historyEvents:'#88b9b0',players:'#c6c47b'};
const typeColor=k=>typeColors[k]||'#929ba3';
const treeOpen=new Set();let treeLimit=150,edgeDrag=null,libraryScope='';
function openDialog(id){const d=$(id);if(!d.open)d.showModal();}
function closeDialogs(){for(const d of document.querySelectorAll('dialog[open]'))d.close();$('nodeMenu').hidden=true;}
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>$(b.dataset.close).close();
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#nodeMenu'))$('nodeMenu').hidden=true;if(!e.target.closest('#boardSettings'))$('boardSettings').open=false;if(!e.target.closest('#cloudSettings'))$('cloudSettings').open=false;});
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('nodeMenu').hidden=true;});
function openMenu(n,x,y){selected=n.id;updateSelection();const menu=$('nodeMenu');menu.hidden=false;menu.style.left=Math.max(4,Math.min(x,innerWidth-menu.offsetWidth-4))+'px';menu.style.top=Math.max(4,Math.min(y,innerHeight-menu.offsetHeight-4))+'px';menu.querySelector('button').focus();}
function editNode(group=false){if(!node())return;$('nodeMenu').hidden=true;drawInspector();openDialog('nodeDialog');if(group)$('nodeGroup').focus();}
function connectTo(id=''){if(!node())return;$('nodeMenu').hidden=true;drawInspector();$('target').value=id;$('edgeSource').textContent='Desde: '+label(node().ref);$('edgeLabel').value='';$('edgeDescription').value='';$('direction').checked=false;openDialog('edgeDialog');$('edgeLabel').focus();}
$('menuEdit').onclick=()=>editNode();$('menuGroup').onclick=()=>editNode(true);$('menuConnect').onclick=()=>connectTo();$('menuRemove').onclick=()=>$('removeNode').click();
$('groupsOpen').onclick=()=>{if(board()){drawInspector();openDialog('groupsDialog');}};
$('libraryToggle').onclick=()=>{const hidden=$('libraryBody').hidden=!$('libraryBody').hidden;$('workspace').classList.toggle('library-folded',hidden);$('libraryToggle').textContent=hidden?'›':'‹';$('libraryToggle').setAttribute('aria-label',hidden?'Expandir biblioteca':'Plegar biblioteca');};

function opt(el,v,t){const o=document.createElement('option');o.value=v;o.textContent=t;el.append(o);}
function button(host,t,fn){const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=()=>act(fn);host.append(b);return b;}
function text(host,t,tag='p'){const e=document.createElement(tag);e.textContent=t;host.append(e);return e;}
function act(fn){if(busy||!state)return;try{fn();}catch(e){status('Error: '+e.message);}}
function mark(delay=0){
 dirty=true;editVersion++;localError=null;$('saveBoards').disabled=false;status('Guardando en este dispositivo…');
 clearTimeout(saveTimer);saveTimer=setTimeout(()=>{if(!busy)flushLocal();},delay);
}
async function flushLocal(){
 clearTimeout(saveTimer);
 if(saveTask)return saveTask;
 if(!dirty)return true;
 saveTask=(async()=>{
  while(dirty){
   const version=editVersion,cid=state.campaign.id,docAtSave=structuredClone(doc),links=structuredClone(additions);
   try{
    let fresh,current,revision;
    for(let attempt=0;attempt<3;attempt++){
     fresh=await readCandidateProfile(db);current=boardSnapshot(fresh.profile,cid);
     if(!equal(current.boards,savedBoards))throw Error('Tramas ha cambiado en otra pestaña. No se sobrescribirá; conserva esta pestaña para recuperar tus cambios.');
     try{revision=await saveBoards(db,cid,fresh.revision,docAtSave,links);break;}catch(e){if(e.message!=='Revision conflict'||attempt===2)throw e;}
    }
    savedBoards=docAtSave;snapshot={...fresh,revision};state={...current,entities:structuredClone(current.entities)};
    state.entities.relations.push(...links);
    const committed=new Set(links.map(r=>r.id));additions=additions.filter(r=>!committed.has(r.id));
    dirty=version!==editVersion;localError=null;boardBackupChanged();
    if(!dirty)status('Guardado en este dispositivo · revisión '+revision);
   }catch(e){localError=e;status('No se ha guardado: '+e.message);return false;}
  }
  return true;
 })();
 try{return await saveTask;}finally{saveTask=null;$('saveBoards').disabled=!dirty;}
}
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
  const dot=document.createElement('span');dot.className='t-type-dot';dot.style.background=typeColor(n.ref.kind);dot.title=labels[n.ref.kind]||n.ref.kind;card.append(dot);
  text(card,label(n.ref),'strong');if(n.notes||group?.name)text(card,n.notes||group.name,'small');
  for(const side of ['top','right','bottom','left']){const port=document.createElement('span');port.className='t-port t-port-'+side;port.dataset.node=n.id;port.dataset.side=side;port.title='Arrastrar para conectar';card.append(port);
   port.onclick=e=>{e.preventDefault();e.stopPropagation();};port.onpointerdown=e=>{if(e.button!==0||busy)return;e.preventDefault();e.stopPropagation();selected=n.id;updateSelection();const p=point(e.clientX,e.clientY);edgeDrag={pointer:e.pointerId,from:n.id,x:p.x,y:p.y};port.setPointerCapture(e.pointerId);drawEdges();};
   port.onpointermove=e=>{if(edgeDrag?.pointer!==e.pointerId)return;const p=point(e.clientX,e.clientY);drawEdges();$('edges').append(svg('line',{x1:edgeDrag.x,y1:edgeDrag.y,x2:p.x,y2:p.y,class:'t-edge-preview'}));};
   port.onpointerup=e=>{if(edgeDrag?.pointer!==e.pointerId)return;e.stopPropagation();const d=edgeDrag;edgeDrag=null;const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.t-port');drawEdges();if(target&&target.dataset.node!==d.from){selected=d.from;connectTo(target.dataset.node);}};
   port.onpointercancel=()=>{edgeDrag=null;drawEdges();};port.onlostpointercapture=()=>{if(edgeDrag){edgeDrag=null;drawEdges();}};
  }
  card.oncontextmenu=e=>{e.preventDefault();if(!busy)openMenu(n,e.clientX,e.clientY);};
  card.ondblclick=()=>{selected=n.id;editNode();};
  card.onkeydown=e=>{if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){e.preventDefault();const r=card.getBoundingClientRect();openMenu(n,r.left,r.bottom);}};
  card.onclick=()=>{if($('edgeDialog').open)return;selected=n.id;updateSelection();};
  card.onpointerdown=e=>{if(e.button!==0||busy)return;e.stopPropagation();selected=n.id;updateSelection();const p=point(e.clientX,e.clientY);drag={type:'node',id:n.id,dx:p.x-n.x,dy:p.y-n.y,startX:e.clientX,startY:e.clientY,x:n.x,y:n.y,card,pointer:e.pointerId};card.setPointerCapture(e.pointerId);};
  $('nodes').append(card);
 }
 drawEdges();
 if(restore){ignoreScroll=true;v.scrollLeft=b.viewport.x;v.scrollTop=b.viewport.y;requestAnimationFrame(()=>{ignoreScroll=false;});}
}
function updateSelection(){for(const b of $('nodes').children)b.setAttribute('aria-pressed',String(b.dataset.id===selected));drawInspector();}
function drawLibrary(){
 const b=board(),kind=$('kind').value,q=$('search').value.trim().toLocaleLowerCase('es'),host=$('library');host.replaceChildren();
 if(libraryScope!==state.campaign.id){libraryScope=state.campaign.id;treeOpen.clear();treeLimit=150;}
 const existing=new Set(b.nodes.map(n=>entityKey(n.ref))),items=[...state.registry.values()].filter(e=>e.ref.campaignId===state.campaign.id&&(!kind||kind===e.ref.kind)),byKey=new Map(items.map(e=>[entityKey(e.ref),e]));let count=0;
 const matches=e=>!q||e.label.toLocaleLowerCase('es').includes(q);
 function leaf(parent,e){if(count>=treeLimit)return;count++;const key=entityKey(e.ref),row=document.createElement('div');row.className='t-library-row';const dot=document.createElement('span');dot.className='t-type-dot';dot.style.background=typeColor(e.ref.kind);row.append(dot);text(row,e.label,'span');row.title=e.label;row.dataset.entity=key;row.draggable=!existing.has(key);row.classList.toggle('on-board',existing.has(key));
  if(!existing.has(key)){row.tabIndex=0;row.setAttribute('role','button');row.setAttribute('aria-label','Colocar '+e.label);row.ondragstart=ev=>{ev.dataTransfer.setData('application/x-forja-entity',key);ev.dataTransfer.effectAllowed='copy';};row.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();const v=$('viewport'),z=b.viewport.zoom;act(()=>add(e.ref,v.scrollLeft/z+100,v.scrollTop/z+100));}};}parent.append(row);}
 function branch(parent,key,title,make){const d=document.createElement('details'),s=document.createElement('summary');s.textContent=title;d.append(s);d.open=!!q||treeOpen.has(key);if(d.open)make(d);
  s.onclick=ev=>{ev.preventDefault();if(q)return;if(treeOpen.has(key))treeOpen.delete(key);else treeOpen.add(key);drawLibrary();};parent.append(d);}
 const types={locations:'Localizaciones',organisations:'Organizaciones',creatures:'Criaturas',quests:'Misiones',things:'Elementos'};
 for(const k of ENTITY_KINDS){const rows=items.filter(e=>e.ref.kind===k);if(!rows.some(matches))continue;branch(host,k,labels[k]||k,root=>{
  if(k==='entries'){for(const [type,title] of Object.entries(types)){const list=notebookTree(state.campaign,type),visible=new Set();for(let i=list.length-1;i>=0;i--){const r=list[i],e=byKey.get(entityKey({campaignId:state.campaign.id,kind:'entries',owner:'',id:r.entry.id}));if(e&&(matches(e)||r.childIds.some(id=>visible.has(id))))visible.add(r.entry.id);}if(!visible.size)continue;
   branch(root,k+':'+type,title,parent=>{const stack=[];let skip=null;for(const r of list){if(skip!==null&&r.depth>skip)continue;skip=null;if(!visible.has(r.entry.id))continue;const e=byKey.get(entityKey({campaignId:state.campaign.id,kind:'entries',owner:'',id:r.entry.id}));if(!e)continue;while(stack.length&&stack.at(-1).depth>=r.depth)stack.pop();const dest=stack.at(-1)?.host||parent;
    if(r.childIds.length){const key=k+':'+type+':'+r.entry.id,d=document.createElement('details'),s=document.createElement('summary');s.textContent=e.label;d.append(s);d.open=!!q||treeOpen.has(key);s.onclick=ev=>{ev.preventDefault();if(q)return;if(treeOpen.has(key))treeOpen.delete(key);else treeOpen.add(key);drawLibrary();};dest.append(d);if(d.open){leaf(d,e);stack.push({depth:r.depth,host:d});}else skip=r.depth;}else leaf(dest,e);
   }});}
   for(const e of rows.filter(e=>!Object.hasOwn(types,e.data.type)&&matches(e)))leaf(root,e);
  }else if(['creatures','characters','markers','milestones','historyEvents'].includes(k)||k.startsWith('organisation.')){
   const groups=new Map();for(const e of rows.filter(matches)){const id=e.ref.owner||e.data.categoryId||e.data.chapterId||'',owner=items.find(r=>r.ref.id===id&&['creatureCategories','scenes','missions','chapters','organisations'].includes(r.ref.kind)),title=owner?.label||'Sin categoría';if(!groups.has(id))groups.set(id,{title,rows:[]});groups.get(id).rows.push(e);}
   for(const [id,g] of groups)branch(root,k+':'+id,g.title,d=>g.rows.forEach(e=>leaf(d,e)));
  }else rows.filter(matches).sort((a,b)=>a.label.localeCompare(b.label,'es')).forEach(e=>leaf(root,e));
 });}
 if(!host.children.length)text(host,'Sin coincidencias','small');if(count>=treeLimit)button(host,'Mostrar más',()=>{treeLimit+=150;drawLibrary();});
}
function drawInspector(){
 const b=board(),n=node(),legend=$('groupLegend');legend.replaceChildren();
 const mini=$('legend');mini.replaceChildren();for(const kind of new Set(b.nodes.map(n=>n.ref.kind))){const span=document.createElement('span'),dot=document.createElement('i');dot.className='t-type-dot';dot.style.background=typeColor(kind);span.append(dot,document.createTextNode(labels[kind]||kind));mini.append(span);}
 for(const g of b.groups){const row=document.createElement('div');row.className='t-legend-row';const sw=document.createElement('span');sw.className='t-swatch';sw.style.background=g.color;row.append(sw,document.createTextNode(g.name));
  button(row,'Editar',()=>{const name=prompt('Nombre del grupo',g.name);if(name===null)return;const color=prompt('Color hexadecimal',g.color);if(color===null)return;if(!name.trim()||name.trim().length>200||!/^#[0-9a-f]{6}$/i.test(color))throw Error('Nombre o color inválido');g.name=name.trim();g.color=color;mark();render();});
  button(row,'Quitar',()=>{if(confirm('Quitar este grupo de color?')){replaceBoard(removeGroup(b,g.id));render();}});legend.append(row);}
 $('inspector').hidden=!n;$('selection').textContent=n?label(n.ref):'Selecciona un nodo.';if(!n)return;
 $('nodeGroup').replaceChildren();opt($('nodeGroup'),'','Sin grupo');for(const g of b.groups)opt($('nodeGroup'),g.id,g.name);$('nodeGroup').value=n.groupId||'';
 $('notes').value=n.notes;const data=state.registry.get(entityKey(n.ref))?.data||{};$('original').replaceChildren();text($('original'),data.name||data.title||label(n.ref),'h3');if(typeof data.description==='string')text($('original'),data.description);if(typeof data.notes==='string'&&data.notes)text($('original'),data.notes);
 $('target').replaceChildren();opt($('target'),'','Selecciona destino');for(const other of b.nodes)if(other.id!==n.id)opt($('target'),other.id,label(other.ref));
 
 $('connections').replaceChildren();for(const e of b.edges.filter(e=>e.from===n.id||e.to===n.id)){
  const a=document.createElement('article'),other=b.nodes.find(x=>x.id===(e.from===n.id?e.to:e.from));
  text(a,e.label+' · '+label(other.ref));if(e.description)text(a,e.description,'small');
  if(e.ruleId)text(a,'Regla anterior conservada','small');
  if(e.relationId)text(a,[...state.entities.relations,...additions].some(r=>r.id===e.relationId)?'Relación central vinculada':'Relación central ya no disponible','small');
  button(a,'Quitar conexión',()=>{b.edges=b.edges.filter(x=>x.id!==e.id);additions=additions.filter(r=>doc.boards.some(b=>b.edges.some(x=>x.relationId===r.id)));mark();render();});
  $('connections').append(a);
 }
}
function render(restore=false){
 const b=board();$('board').replaceChildren();for(const x of doc.boards)opt($('board'),x.id,x.title);$('board').value=boardId||'';$('board').disabled=!doc.boards.length;
 for(const id of ['renameBoard','deleteBoard','arrange','importRelations'])$(id).disabled=!b||busy;
 $('workspace').hidden=!b;$('groupsOpen').disabled=!b;if(!b){$('legend').replaceChildren();return;}
 if(!node())selected=null;drawBoard(restore);drawLibrary();drawInspector();
}
function chooseBoard(id){$('boardSettings').open=false;closeDialogs();boardId=id;selected=null;render(true);}
function captureViewport(){const b=board(),v=$('viewport');if(!b)return;const x=v.scrollLeft,y=v.scrollTop;if(b.viewport.x!==x||b.viewport.y!==y){b.viewport.x=x;b.viewport.y=y;mark(250);}}
async function load(id,preferred){
 snapshot=await readCandidateProfile(db);const campaignId=id||snapshot.profile.activeCampaignId;
 state=boardSnapshot(snapshot.profile,campaignId);doc=state.boards;savedBoards=structuredClone(doc);additions=[];dirty=false;localError=null;
 $('campaign').replaceChildren();for(const c of snapshot.profile.campaigns)opt($('campaign'),c.id,c.campaignName||c.id);$('campaign').value=campaignId;$('campaign').disabled=false;syncCampaignNavigation(campaignId,state.campaign.campaignName);
 $('newBoard').disabled=false;$('undo').disabled=false;$('saveBoards').disabled=true;chooseBoard(doc.boards.some(b=>b.id===preferred)?preferred:doc.boards[0]?.id);status('Revisión '+snapshot.revision+' · '+doc.boards.length+' tableros · '+state.warnings.length+' avisos de vínculos previos.');
}
async function locked(fn){if(busy)return;busy=true;$('workspace').inert=true;$('campaign').disabled=true;$('board').disabled=true;try{if(dirty&&!await flushLocal())return;await fn();}catch(e){status('Error: '+e.message);}finally{busy=false;$('workspace').inert=false;$('campaign').disabled=!state;$('board').disabled=!doc?.boards.length;$('saveBoards').disabled=!dirty;}}
$('campaign').onchange=()=>{const id=$('campaign').value;$('campaign').value=state.campaign.id;if(busy)return;captureViewport();locked(()=>load(id));};
$('board').onchange=()=>act(()=>{captureViewport();chooseBoard($('board').value);});
$('newBoard').onclick=()=>act(()=>{const name=prompt('Nombre del tablero');if(name===null)return;const b=newBoard(uid(),name.trim());captureViewport();doc.boards.push(b);mark();chooseBoard(b.id);});
$('renameBoard').onclick=()=>act(()=>{const name=prompt('Nombre del tablero',board().title);if(name===null)return;if(!name.trim()||name.trim().length>200)throw Error('Nombre inválido');board().title=name.trim();mark();render();});
$('deleteBoard').onclick=()=>act(()=>{if(!confirm('Eliminar únicamente este tablero? Las fichas y relaciones centrales se conservan.'))return;doc.boards=doc.boards.filter(b=>b.id!==boardId);additions=additions.filter(r=>doc.boards.some(b=>b.edges.some(e=>e.relationId===r.id)));mark();chooseBoard(doc.boards[0]?.id);});
$('arrange').onclick=()=>act(()=>{if(confirm('Reordenar las posiciones de todas las fichas de este tablero?')){replaceBoard(arrange(board()));render();}});
$('importRelations').onclick=()=>act(()=>{replaceBoard(importRelations(board(),[...state.entities.relations,...additions],uid));render();});
$('kind').onchange=()=>act(drawLibrary);$('search').oninput=()=>act(()=>{treeLimit=150;drawLibrary();});
$('nodeGroup').onchange=()=>act(()=>{if(!node())return;node().groupId=$('nodeGroup').value||null;mark();drawBoard();});
$('notes').oninput=()=>act(()=>{if(!node())return;node().notes=$('notes').value;mark(250);drawBoard();});
$('removeNode').onclick=()=>act(()=>{if(confirm('Quitar solo del tablero?')){replaceBoard(removeNode(board(),selected));additions=additions.filter(r=>doc.boards.some(b=>b.edges.some(e=>e.relationId===r.id)));selected=null;closeDialogs();render();}});
$('groupForm').onsubmit=e=>{e.preventDefault();act(()=>{const name=$('groupName').value.trim();if(!name)throw Error('Nombre requerido');board().groups.push({id:uid(),name,color:$('groupColor').value});$('groupName').value='';mark();drawInspector();});};
$('edgeForm').onsubmit=e=>{e.preventDefault();act(()=>{const edge={id:uid(),from:selected,to:$('target').value,label:$('edgeLabel').value.trim(),description:$('edgeDescription').value,direction:$('direction').checked?'bidirectional':'directed',ruleId:null,relationId:null};if(!edge.label)throw Error('Nombre requerido');
 let relation=null;
 if($('publish').checked){relation=centralRelation(board(),edge,state.registry,uid());const same=[...state.entities.relations,...additions].find(r=>entityKey(r.from)===entityKey(relation.from)&&entityKey(r.to)===entityKey(relation.to)&&r.type===relation.type&&r.description===relation.description&&r.direction===relation.direction);if(same){edge.relationId=same.id;relation=null;}else edge.relationId=relation.id;}
 const next=addEdge(board(),edge);if(relation)additions.push(relation);replaceBoard(next);$('edgeLabel').value='';$('edgeDescription').value='';$('edgeDialog').close();render();});};
function zoom(delta){const b=board(),v=$('viewport'),old=b.viewport.zoom,next=Math.min(2,Math.max(.25,Math.round((old+delta)*100)/100));b.viewport.x=v.scrollLeft/old*next;b.viewport.y=v.scrollTop/old*next;b.viewport.zoom=next;mark();drawBoard(true);}
$('zoomIn').onclick=()=>act(()=>zoom(.15));$('zoomOut').onclick=()=>act(()=>zoom(-.15));$('center').onclick=()=>act(()=>{board().viewport.x=0;board().viewport.y=0;mark();drawBoard(true);});
const v=$('viewport');
v.ondragover=e=>{if(!busy&&board()){e.preventDefault();e.dataTransfer.dropEffect='copy';}};
v.ondrop=e=>{e.preventDefault();act(()=>{const item=state.registry.get(e.dataTransfer.getData('application/x-forja-entity'));if(!item||item.ref.campaignId!==state.campaign.id)throw Error('Ficha inválida');const p=point(e.clientX,e.clientY);add(item.ref,p.x,p.y);});};
v.onpointerdown=e=>{if(busy||!board()||e.button!==0||e.target.closest('.t-node') )return;drag={type:'pan',pointer:e.pointerId,startX:e.clientX,startY:e.clientY,x:v.scrollLeft,y:v.scrollTop};v.setPointerCapture(e.pointerId);};
v.onpointermove=e=>{if(edgeDrag||!drag||drag.pointer!==e.pointerId)return;if(drag.type==='pan'){v.scrollLeft=drag.x-(e.clientX-drag.startX);v.scrollTop=drag.y-(e.clientY-drag.startY);}else{const p=point(e.clientX,e.clientY);drag.x=p.x-drag.dx;drag.y=p.y-drag.dy;drag.card.style.left=drag.x+'px';drag.card.style.top=drag.y+'px';}};
function endDrag(e,cancel=false){if(edgeDrag||!drag||drag.pointer!==e.pointerId)return;const d=drag;drag=null;if(d.type==='node'){if(!cancel&&(Math.abs(e.clientX-d.startX)>3||Math.abs(e.clientY-d.startY)>3))act(()=>{replaceBoard(moveNode(board(),d.id,d.x,d.y));});render();}else captureViewport();}
v.onpointerup=e=>endDrag(e);v.onpointercancel=e=>endDrag(e,true);
v.onscroll=()=>{if(!ignoreScroll&&!busy&&board())captureViewport();};
v.onkeydown=e=>{if(!selected||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();act(()=>{const n=node(),d=e.shiftKey?50:20;replaceBoard(moveNode(board(),n.id,n.x+({ArrowLeft:-d,ArrowRight:d}[e.key]||0),n.y+({ArrowUp:-d,ArrowDown:d}[e.key]||0)));render();$('nodes').querySelector('[aria-pressed=true]')?.focus();});};
$('saveBoards').onclick=()=>{captureViewport();flushLocal();};
$('reload').onclick=()=>{captureViewport();locked(()=>load(state?.campaign.id,boardId));};
$('undo').onclick=()=>{if(confirm('Deshacer último guardado de Tramas?'))locked(async()=>{await undoBoards(db,state.campaign.id,snapshot.revision);boardBackupChanged();await load(state.campaign.id,boardId);});};
// Flush before internal navigation and when the page becomes hidden.
document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!a||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||a.target==='_blank'||!dirty)return;const url=new URL(a.href,location.href);if(url.origin!==location.origin)return;e.preventDefault();flushLocal().then(ok=>{if(ok)location.assign(url.href);});});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&dirty)flushLocal();});
window.addEventListener('beforeunload',e=>{if(dirty||busy||saveTask){flushLocal();e.preventDefault();e.returnValue='';}});
window.addEventListener('forja-boards-backup',e=>{$('cloudStatus').textContent=e.detail;});
$('cloudFolder').onclick=async()=>{try{await chooseBoardsBackup();$('cloudStatus').textContent='Carpeta autorizada · copia pendiente';}catch(e){if(e.name!=='AbortError')$('cloudStatus').textContent=e.message;}};
$('cloudDisconnect').onclick=async()=>{if(confirm('Desvincular la carpeta? Las copias existentes y los datos locales se conservan.')){await disconnectBoardsBackup();$('cloudStatus').textContent='Nube: sin carpeta';}};
startBoardsBackup();
opt($('kind'),'','Todas');for(const k of ENTITY_KINDS)opt($('kind'),k,labels[k]||k);
await locked(async()=>{db=await openForjaDB();await load(new URLSearchParams(location.search).get('campaign'));});
