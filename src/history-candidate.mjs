import {syncCampaignNavigation} from './forja-theme.mjs';
import {openForjaDB,readCandidateProfile,undoFichaOrganization} from './forja-db.mjs';
import {saveStory} from './story-service.mjs';
import {historyGraph,historyPosition,HISTORY_SIZE} from './story-model.mjs';
import {renderStory} from './story-editor.mjs';
import {entityLink} from './developer-model.mjs';
const $=id=>document.getElementById(id),viewport=$('historyViewport'),stage=$('historyStage');
let db,snapshot,campaign,chapter,selected='',busy=false,dirty=false,drag=null,graph={nodes:[],edges:[],external:[]};
const cards=new Map(),status=t=>$('historyStatus').textContent=t;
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
function selectEvent(id){
 selected=id;
 for(const [k,b] of cards)b.setAttribute('aria-pressed',String(k===selected));
 const e=graph.nodes.find(n=>n.id===id);$('historyEntity').hidden=!e;
 $('historySelection').textContent=e?e.title+' · '+(labels[e.status]||e.status):'Selecciona una tarjeta.';
 const ref=e?{campaignId:campaign.id,kind:'historyEvents',owner:'',id:e.id}:null;
 if(e)$('historyEntity').href=entityLink(ref);
 renderStory($('historyEditor'),campaign,e?{ref,data:e}:null,save,()=>{dirty=true;status('Cambios sin guardar.');},()=>{if(confirm('¿Descartar cambios?')){dirty=false;selectEvent(id);status('Borrador descartado.');}},()=>{});
 if(e){const external=graph.external.filter(x=>x.to===e.id);if(external.length){const p=document.createElement('p');p.textContent='Requisitos de otros capítulos o no resueltos: '+external.map(x=>x.title).join(', ');$('historyEditor').append(p);}}
}
function render(){
 graph=historyGraph(campaign,chapter);cards.clear();$('historyNodes').replaceChildren();drawEdges();
 for(const n of graph.nodes){
  const b=document.createElement('button');b.type='button';b.className='history-node';b.dataset.eventId=n.id;b.dataset.state=n.status;b.style.left=n.x+'px';b.style.top=n.y+'px';
  const t=document.createElement('strong');t.textContent=n.title;const s=document.createElement('small');s.textContent=(labels[n.status]||n.status)+' · '+(n.nodeType||'story');b.append(t,s);$('historyNodes').append(b);cards.set(n.id,b);
  b.onclick=()=>{if(allow())selectEvent(n.id);};
  b.onkeydown=e=>{const delta={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-24],ArrowDown:[0,24]}[e.key];if(!delta)return;e.preventDefault();if(allow())save({action:'position',kind:'historyEvents',id:n.id,x:n.x+delta[0],y:n.y+delta[1]});};
  b.onpointerdown=e=>{if(e.button!==0||!allow())return;selectEvent(n.id);drag={id:e.pointerId,node:n,card:b,startX:e.clientX,startY:e.clientY,x:n.x,y:n.y,moved:false};b.setPointerCapture(e.pointerId);};
  b.onpointermove=e=>{if(drag?.id!==e.pointerId)return;const d=drag,dx=(e.clientX-d.startX)/zoom(),dy=(e.clientY-d.startY)/zoom();if(!d.moved&&Math.hypot(dx,dy)<4)return;d.moved=true;Object.assign(n,historyPosition(d.x+dx,d.y+dy));b.style.left=n.x+'px';b.style.top=n.y+'px';drawEdges();};
  b.onpointerup=e=>{if(drag?.id!==e.pointerId)return;const d=drag;drag=null;if(b.hasPointerCapture(e.pointerId))b.releasePointerCapture(e.pointerId);if(d.moved)save({action:'position',kind:'historyEvents',id:n.id,x:n.x,y:n.y});};
  const cancel=e=>{if(drag?.id!==e.pointerId)return;const d=drag;drag=null;Object.assign(n,{x:d.x,y:d.y});b.style.left=n.x+'px';b.style.top=n.y+'px';drawEdges();};
  b.onpointercancel=cancel;b.onlostpointercapture=cancel;
 }
 if(!graph.nodes.some(n=>n.id===selected))selected=graph.nodes[0]?.id||'';
 selectEvent(selected);resize();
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
  await load(id,targetChapter,result.ref.kind==='historyEvents'?result.ref.id:selected);
  status('Guardado confirmado · revisión '+snapshot.revision);
 });
}
$('historyCampaign').onchange=()=>{if(!allow()){$('historyCampaign').value=campaign.id;return;}work(()=>load($('historyCampaign').value));};
$('historyChapter').onchange=()=>{if(!allow()){$('historyChapter').value=chapter;return;}chapter=$('historyChapter').value;selected='';render();viewport.scrollTo(0,0);status('Revisión '+snapshot.revision+' · '+graph.nodes.length+' sucesos');};
$('historyReload').onclick=()=>{if(allow())work(()=>load(campaign?.id,chapter,selected));};
$('historyZoom').onchange=resize;
$('historyCenter').onclick=()=>{const n=graph.nodes.find(n=>n.id===selected);if(n)viewport.scrollTo({left:Math.max(0,(n.x+110)*zoom()-viewport.clientWidth/2),top:Math.max(0,(n.y+54)*zoom()-viewport.clientHeight/2)});};
$('historyNewChapter').onclick=()=>{if(!allow())return;const title=prompt('Título del capítulo','Nuevo capítulo');if(title?.trim())save({action:'create',kind:'chapters',title});};
$('historyNewEvent').onclick=()=>{if(!allow()||!chapter)return;const title=prompt('Título del suceso','Nuevo suceso');if(title?.trim())save({action:'create',kind:'historyEvents',title,chapterId:chapter});};
$('historyUndo').onclick=()=>{if(allow()&&confirm('¿Deshacer el último cambio narrativo?'))work(async()=>{await undoFichaOrganization(db,campaign.id,snapshot.revision,'story');await load(campaign.id,chapter,selected);status('Cambio restaurado · revisión '+snapshot.revision);});};
window.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue='';}});
await work(()=>load(params.get('campaign'),params.get('chapter'),params.get('event')));
