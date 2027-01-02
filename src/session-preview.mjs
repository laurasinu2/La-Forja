import {markerWheel} from './marker-wheel.mjs?v=drop-life-1';
import {packDialog,packMembers,layoutPack,radius as packRadius} from './variant-pack.mjs';
import {markerHealth} from './marker-health.mjs';
import {variantSource,portableLink} from './bestiary-variants.mjs';
import {cycle,cycleKey,mapVersion,allowedByCycle,moons,seasons,skies} from './world-cycle.mjs';
import {editCycle} from './world-cycle-editor.mjs';
import {weatherLayer} from './world-weather.mjs';
import {walkPosition} from './walk-path.mjs';
import {dayLength,routePoints,routineSignature} from './daily-routes.mjs';
import {openRoutine,routineText} from './routine-editor.mjs';
import {openSchedule} from './atlas-schedule.mjs?v=routines-1';
import {markerMissions,createMissionTracker} from './mission-tracker.mjs?v=mission-track-1';
import {paintArea} from './light-area.mjs';
import {partyFrame,outsideParty} from './party-view.mjs';
import {lifeRecord,lifeTarget,worldSheet,sheetXP,fightingEnemy} from './marker-life.mjs?v=combat-life-1';
import {dmChest,notifyParty} from './chest-dm.mjs';
import {hpColor} from './party-items.mjs';
import {playerForMarker} from './session-battle-model.mjs';
import {reputationKey,reputation,changeReputation,reputationRing,signedReputation} from './reputation.mjs';
import {writeNarrativeCampaign,updateRecord as saveTreasure} from './forja-db.mjs';
import {treasureSources,showTreasure} from './atlas-treasure.mjs';
import {markerPortraitId,createPortraitCache} from './atlas-portraits.mjs?v=portrait-1';
import {bindTreePicker,flattenNodes,sceneNodes,sourceNodes,notebookNodes,historyNodes,worldNodes,group,leaf,encodeRef,noRef} from './atlas-pickers.mjs?v=oracle-1';
import {syncCampaignNavigation} from './forja-theme.mjs?v=oracle-1';
import {openForjaDB,readCandidateProfile,readCandidateMedia,undoAtlas} from './forja-db.mjs';
import {clockForCampaign,clockDate,daySeconds} from './campaign-clock.mjs';
import {markerRequirements,markerCards,positionedMarkers,chooseScene} from './session-model.mjs';
import {campaignDocument} from './entity-service.mjs';
import {markerHours,hours} from './marker-hours.mjs';
import {entityKey} from './entities.mjs';
import {appearanceMarkers} from './agenda.mjs?v=light-visibility-1';
import {scenePath,sceneRequirements,normalPoint,groupMarkers,atlasDocument,fogSegment,isPlayerToken,isFollowingPlayer,tokenIsPublic} from './atlas-model.mjs?v=light-visibility-1';
import {OBJECT_TYPES,drawObjects,validObject} from './atlas-objects.mjs';
import {MARKER_TYPES,canCreateMarkerSheet,WORLD_LINK_KINDS,hasLocalCreatureData,canReparentScene} from './atlas-authoring.mjs?v=marker-panel-1';
import {saveAtlas,createAtlasRecord,replaceAtlasImage} from './atlas-service.mjs?v=compact-turns-1';
import {animationsFor,animationKey,animationTarget,animationFor,animationFrame,animationWorld,animationMoving} from './atlas-animations.mjs';
import {lightingFor,ambient,lightPosition,lightFalloff,lightReach,DEFAULT_LIGHT_FALLOFF,REFERENCE_DARKNESS,radiusFromPointer,FLICKER_LEVELS,flickerLevel,flickerFactor} from './lighting.mjs?v=live-drag-1';
import {renderLighting,fogMask} from './lighting-render.mjs?v=light7';
import {createBattleDesk} from './session-battle.mjs?v=drop-life-1';
import {createPlayDesk} from './play-desk.mjs?v=mission-style-1';
import {lightIcon,icons} from './light-icons.mjs';
import {createProjection} from './projection-controller.mjs?v=twilight-1';
const $=id=>document.getElementById(id);
let battleDesk=null,missionTracker=null;
let lighting=null,db,snapshot,campaign,scene,agendaState,url=null,request=0,selected=null,busy=false,placing=null,pan=null,zoom=1,visible=[],tokens=[];
let markerMenu=null,contextMarkerId=null,markerClickPending=null,markerMovePreview=null,markerClickBlockedUntil=0;
const viewport=$('mapViewport'),stage=$('stage'),img=$('map');
const weather=weatherLayer(img);
$('worldCycle').onclick=()=>{
 if(busy||!scene)return;
 playDesk?.pause();
 editCycle(campaign,scene,value=>changeLighting(d=>{d.worldCycle=value}));
};
const portraitCache=createPortraitCache(id=>readCandidateMedia(db,id));
const status=s=>$('status').textContent=s;
const developerAtlas=new URLSearchParams(location.search).get('mode')==='desarrollador';document.body.dataset.atlasMode=developerAtlas?'desarrollador':'partida';
const sceneBranches=new Set(),layerBranches=new Map();let sceneTreeCampaign='';
function drawSceneTree(){
 const host=$('sceneTree');host.replaceChildren();if(!campaign)return;
 if(sceneTreeCampaign!==campaign.id){sceneTreeCampaign=campaign.id;sceneBranches.clear();layerBranches.clear();}
 const rows=campaign.atlas?.scenes||[],ids=new Map(rows.map(s=>[s.id,s])),children=new Map(),seen=new Set(),ancestors=new Set();
 let current=scene;while(current&&!ancestors.has(current.id)){ancestors.add(current.id);current=ids.get(current.parentSceneId);}
 for(const s of rows){const key=ids.has(s.parentSceneId)?s.parentSceneId:'';if(!children.has(key))children.set(key,[]);children.get(key).push(s);}
 function visit(s,parent,depth){if(seen.has(s.id))return;seen.add(s.id);const kids=children.get(s.id)||[],line=document.createElement('div');line.className='atlas-scene-row';line.style.paddingInlineStart=Math.min(depth,12)*10+'px';
  const expanded=sceneBranches.has(s.id)||ancestors.has(s.id);
  if(kids.length){const fold=button(line,expanded?'▾':'▸',()=>{if(expanded){sceneBranches.delete(s.id);if(ancestors.has(s.id)){sceneBranches.add('closed:'+s.id);}}else{sceneBranches.delete('closed:'+s.id);sceneBranches.add(s.id);}drawSceneTree();});fold.className='atlas-tree-fold';fold.setAttribute('aria-label',(expanded?'Plegar ':'Expandir ')+(s.name||s.id));fold.setAttribute('aria-expanded',String(expanded&&!sceneBranches.has('closed:'+s.id)));fold.textContent=expanded&&!sceneBranches.has('closed:'+s.id)?'▾':'▸';fold.onclick=()=>{if(busy)return;const open=expanded&&!sceneBranches.has('closed:'+s.id);if(open){sceneBranches.delete(s.id);sceneBranches.add('closed:'+s.id);}else{sceneBranches.delete('closed:'+s.id);sceneBranches.add(s.id);}drawSceneTree();};}
  const b=button(line,s.name||s.id,()=>{for(const p of scenePath(campaign,s.id))sceneBranches.delete('closed:'+p.id);navigate(s.id);});b.className='atlas-scene-choice';b.dataset.scene=s.id;b.setAttribute('aria-current',String(s.id===scene?.id));b.title=s.name||s.id;parent.append(line);
  if(expanded&&!sceneBranches.has('closed:'+s.id)&&depth<40)for(const kid of kids)visit(kid,parent,depth+1);
 }
 for(const s of children.get('')||[])visit(s,host,0);
 // Unreachable cycles/invalid hierarchies remain accessible via the jump selector.
 if(!rows.length)text(host,'Sin escenas');
}
const markerVisibilityOptions=[['dm','Solo DM','⊘'],['visible','Visible','◉'],['lit','Con luz','☀']];
function markerVisibilityMode(m){const mode=m?.token?.visibility??m?.visibility;return mode==='lit'?'lit':['visible','discovered'].includes(mode)?'visible':'dm';}
function markerVisibilityLabel(m){return markerVisibilityOptions.find(([mode])=>mode===markerVisibilityMode(m))[1];}
function nextMarkerVisibility(m){const i=markerVisibilityOptions.findIndex(([mode])=>mode===markerVisibilityMode(m));return markerVisibilityOptions[(i+1)%3][0];}
function markerIsPublic(m){return markerVisibilityMode(m)!=='dm';}
function markerCanProject(m){if(m.daily?.away||m.daily?.blocked||!allowedByCycle(campaign,scene,m))return false;return !!(markerIsPublic(m)&&(m.token||m.appearanceId?m.token||m.appearanceActive:!markerRequirements(campaign,m,scene.id).length));}
async function changeMarkerVisibility(m,value=nextMarkerVisibility(m)){
 if(!m||busy)return false;
 if(activeTool==='linkedSheetPanel'){await closeLinkedSheet(()=>changeMarkerVisibility(m,value));return false;}
 if(value!=='dm'&&lifeRecord(campaign,scene.id,lifeTarget(m))?.dead){status('Primero marca la ficha como viva.');return false}
 if(value!=='dm')projection?.enableMarkers();
 return operate(m.token?{type:'tokenVisibility',id:m.token.id,visibility:value}:m.appearanceId?{type:'appearanceVisibility',id:m.appearanceId,visibility:value}:{type:'editMarker',markerId:m.id,patch:{visibility:value}});
}
function markerDestination(m){return m?.targetSceneId?(campaign?.atlas?.scenes||[]).find(s=>s.id===m.targetSceneId)||null:null;}
const pointCategories={note:'Notas',world:'Mundo',city:'Ciudades',shop:'Tiendas',tavern:'Tabernas',castle:'Castillos',tower:'Torres',ruins:'Ruinas',dungeon:'Mazmorras',road:'Caminos',port:'Puertos',temple:'Templos',camp:'Campamentos',treasure:'Tesoros',danger:'Peligros',combat:'Combates',creature:'Criaturas',npc:'Personajes',merchant:'Comerciantes',secret:'Secretos',mission:'Misiones',chest:'Cofres',portal:'Portales',poi:'Puntos de interés',place:'Lugares'};
function pointRow(m){
 const row=document.createElement('div');row.className='atlas-point-row';row.dataset.public=String(markerIsPublic(m));row.dataset.visibilityMode=markerVisibilityMode(m);
 const destination=markerDestination(m),name=m.name||m.alias||'Marcador';
 const item=markerButton(m,false);item.className='atlas-point-open';item.replaceChildren();
 const icon=document.createElement('span');icon.className='atlas-point-icon';icon.setAttribute('aria-hidden','true');icon.textContent=m.targetSceneId?'↗':m.token?(isPlayerToken(m.token)?'♟':'●'):String(m.icon||MARKER_TYPES[m.category]||'●').slice(0,6);
 const imageId=markerPortraitId(campaign,m);if(imageId&&!m.targetSceneId){const display=portrait=>{if(portrait&&icon.isConnected){icon.style.backgroundImage='url("'+portrait.src+'")';icon.textContent='';icon.dataset.portrait='true';}};const cached=portraitCache.peek(imageId);if(cached){icon.style.backgroundImage='url("'+cached.src+'")';icon.textContent='';icon.dataset.portrait='true';}else portraitCache.get(imageId).then(display);}
 const copy=document.createElement('span');copy.className='atlas-point-copy';const title=document.createElement('strong');title.textContent=destination?.name||name;const meta=document.createElement('small');meta.textContent=[item.dataset.dead==='true'?'Muerto':null,destination&&destination.name!==name?name:m.token?(isPlayerToken(m.token)?'Jugador':'Ficha móvil'):null,m.appearanceState?(m.appearanceActive?'Presente':'Ausente'):null,markerVisibilityLabel(m)].filter(Boolean).join(' · ');copy.append(title,meta);item.append(icon,copy);row.append(item);
 if(destination){const go=button(row,'↗',()=>{if(markerRequirements(campaign,m,scene.id).length)select(m);else navigate(destination.id);});go.className='atlas-point-go';go.title='Abrir '+(destination.name||'escena');go.setAttribute('aria-label',go.title);}
 const eye=button(row,markerVisibilityOptions.find(([mode])=>mode===markerVisibilityMode(m))[2],()=>changeMarkerVisibility(m));eye.className='atlas-point-visibility';eye.dataset.visibilityMode=markerVisibilityMode(m);eye.title=markerVisibilityLabel(m)+' · Clic para cambiar';eye.setAttribute('aria-label',eye.title+' · '+name);
 return row;
}
function layerGroups(all){
 const host=$('marker-list'),groups=new Map();host.replaceChildren();
 for(const m of all){const key=m.targetSceneId?'access':m.category||'other';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(m);}
 const entries=[...groups].sort(([a],[b])=>a==='access'?-1:b==='access'?1:(pointCategories[a]||a).localeCompare(pointCategories[b]||b,'es'));
 for(const [category,items] of entries){
  const d=document.createElement('details'),head=document.createElement('summary');d.className='atlas-point-group';
  const symbol=document.createElement('span');symbol.className='atlas-point-group-icon';symbol.textContent=category==='access'?'↗':MARKER_TYPES[category]||'●';symbol.setAttribute('aria-hidden','true');
  const label=document.createElement('strong');label.textContent=category==='access'?'Accesos a escenas':pointCategories[category]||(category==='other'?'Otros':category);
  const count=document.createElement('small');count.textContent=String(items.length);head.append(symbol,label,count);d.append(head);
  const key=JSON.stringify([campaign.id,scene.id,category]);d.open=layerBranches.has(key)?layerBranches.get(key):all.length<=20||items.some(m=>m.id===selected);d.ontoggle=()=>{if(d.isConnected)layerBranches.set(key,d.open);};
  const rows=document.createElement('div');rows.className='atlas-point-rows';for(const m of items)rows.append(pointRow(m));d.append(rows);host.append(d);
 }
 if(!all.length)text(host,'No hay marcadores en esta escena.');
 $('atlasMarkerCount').textContent=String(all.length);
}
function renderTokenList(){
 const host=$('token-list');host.replaceChildren();$('atlasTokenCount').textContent=String(tokens.length);
 for(const m of tokens)host.append(pointRow(m));if(!tokens.length)text(host,'No hay fichas móviles en esta escena.');
}
function rail(id,body,flag,foldText,expandText){const b=$(id);b.onclick=()=>{const hidden=$(body).hidden=!$(body).hidden;$('workspace').classList.toggle(flag,hidden);b.textContent=hidden?expandText:foldText;b.setAttribute('aria-expanded',String(!hidden));b.setAttribute('aria-label',(hidden?'Expandir ':'Plegar ')+(flag==='scenes-folded'?'escenas':'capas'));};b.setAttribute('aria-expanded','true');}
rail('sceneRailToggle','sceneRailBody','scenes-folded','‹','›');rail('layerRailToggle','atlasRightBody','layers-folded','›','‹');
const toolTitles={linkedSheetPanel:'Ficha',sheet:'Marcador',mapLists:'Puntos del mapa',authorPanel:'Editar Atlas',objectsPanel:'Dibujos',fogPanel:'Niebla',lightingPanel:'Iluminación',animationPanel:'Animaciones',playPanel:'Mesa de partida',projectPanel:'Proyección',battlePanel:'Combate'};
const toolButtons={authorPanel:'authorToggle',objectsPanel:'objectsToggle',fogPanel:'fogToggle',mapLists:'pointsToggle',animationPanel:'animationToggle',playPanel:'playSidebar',projectPanel:'projectOpen',battlePanel:'playCombatOpen'};
let activeTool='',lightTab='lights',authorTab='scene';
let animationSelecting=false,animationSelection=new Map(),animationDrafts=new Map(),animationGroup=false,animationDraftKey='',animationSceneKey='',animationRaf=0,animationPaintAt=0,animationPositions=new Map(),animationPositionTime=null;
function switchLightTab(tab){lightTab=tab;if((activeTool!=='lightingPanel'||tab!=='vision')&&$('visionPreview').checked){$('visionPreview').checked=false;stage.dataset.visionPreview='false';}for(const p of document.querySelectorAll('[data-light-pane]'))p.hidden=p.dataset.lightPane!==tab;for(const b of document.querySelectorAll('[data-light-tab]'))b.setAttribute('aria-pressed',String(b.dataset.lightTab===tab));$('lightingToggle').setAttribute('aria-expanded',String(activeTool==='lightingPanel'&&tab!=='ambient'));$('ambientToggle').setAttribute('aria-expanded',String(activeTool==='lightingPanel'&&tab==='ambient'));$('atlasToolTitle').textContent=tab==='ambient'&&activeTool==='lightingPanel'?'Ambiente':toolTitles[activeTool]||'Herramientas';drawLightingHandles();paintLight();}
function switchAuthorTab(tab){if(placing&&activeTool==='authorPanel'&&tab!==authorTab)cancelPlace();authorTab=tab;for(const p of document.querySelectorAll('[data-author-pane]'))p.hidden=p.dataset.authorPane!==tab;for(const b of document.querySelectorAll('[data-author-tab]'))b.setAttribute('aria-pressed',String(b.dataset.authorTab===tab));}
function setTool(id='',tab=null){
 if(activeTool==='linkedSheetPanel'&&id!=='linkedSheetPanel'&&!closingLinkedSheet){closeLinkedSheet(()=>setTool(id,tab));return false;}
 if(placing&&(id!==activeTool||id==='lightingPanel'&&tab&&tab!==lightTab))cancelPlace();
 if(activeTool==='animationPanel'&&id!=='animationPanel'){animationSelecting=false;$('animationSelect').setAttribute('aria-pressed','false');}activeTool=id;$('workspace').dataset.tool=id;
 for(const key of Object.keys(toolTitles)){const el=$(key);el.hidden=key!==id;if(el.tagName==='DETAILS')el.open=key===id;}
 $('workspace').dataset.sheet=id==='sheet'?'open':'closed';$('workspace').dataset.desk=id==='playPanel'?'open':'closed';
 $('atlasRightBody').hidden=!id;$('workspace').classList.toggle('layers-folded',!id);$('layerRailToggle').textContent=id?'›':'‹';$('layerRailToggle').setAttribute('aria-expanded',String(!!id));$('atlasToolTitle').textContent=toolTitles[id]||'Herramientas';
 for(const [key,buttonId] of Object.entries(toolButtons))$(buttonId)?.setAttribute('aria-expanded',String(key===id));
 if(id==='authorPanel')switchAuthorTab(tab||authorTab);if(id==='animationPanel')renderAnimationPanel();
 switchLightTab(id==='lightingPanel'?(tab||lightTab):lightTab);
 if(id)$('atlasRightBody').scrollTop=0;if(!stage.hidden){drawMarkers();drawAnimationRoutes();requestAnimationFrame(()=>resizeMap(true));}return true;
}
function toggleTool(id,tab=null){if(busy)return;setTool(activeTool===id&&(!tab||tab===(id==='lightingPanel'?lightTab:authorTab))?'':id,tab);}
$('layerRailToggle').onclick=()=>toggleTool(activeTool||'mapLists');
$('atlasMarkerShortcut').onclick=()=>{if(busy)return;setTool('authorPanel','marker');requestAnimationFrame(()=>{const form=$('markerCreate');(form.querySelector('[data-create-marker-mode][aria-pressed=true]')||form.querySelector('button'))?.focus();});};
$('pointsToggle').onclick=()=>toggleTool('mapLists');$('animationToggle').onclick=()=>{if(busy)return;if(activeTool==='animationPanel')setTool('');else{setTool('animationPanel');animationSelecting=true;$('animationSelect').setAttribute('aria-pressed','true');drawMarkers();}};
$('ambientToggle').onclick=()=>toggleTool('lightingPanel','ambient');
for(const b of document.querySelectorAll('[data-light-tab]'))b.onclick=()=>switchLightTab(b.dataset.lightTab);
for(const b of document.querySelectorAll('[data-author-tab]'))b.onclick=()=>switchAuthorTab(b.dataset.authorTab);
let projection,playDesk,loadedImageId=null,fogGesture=null,fogFrame=0,lightDraft=null,dragLight=null,dragToken=null,remoteDrags=new Map(),draggingMapPoint=false,lightPlacementPreview=null,lightGesture=null,lightAnimation=0,lightFrame=0;
const views=new Map(),viewKey=()=>JSON.stringify([campaign?.id,scene?.id]);
function button(host,label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{if(!busy)fn();};host.append(b);return b;}
function text(host,value){const p=document.createElement('p');p.textContent=value;host.append(p);}
function options(el,items,selected,label){el.replaceChildren();for(const item of items){const o=document.createElement('option');o.value=item.id;o.textContent=label(item);el.append(o);}el.value=selected||'';el.disabled=!items.length||busy;}
function release(){loadedImageId=null;if(url){URL.revokeObjectURL(url);url=null;}img.removeAttribute('src');}
function close(){selected=null;if(activeTool==='sheet')setTool('');$('sheet').hidden=true;$('workspace').dataset.sheet='closed';$('cards').hidden=true;for(const b of $('markers').children)b.setAttribute('aria-pressed','false');requestAnimationFrame(()=>resizeMap(true));}
// The same Cuaderno editor lives in the docked right rail.
let closingLinkedSheet=false,linkedSheetChanged=false,linkedSheetRevision=null,linkedMarkerId=null,linkedSheetMapView=null;
function fichaUrl(kind,id,owner=''){
 return './forja-entities.html?'+new URLSearchParams({campaign:campaign.id,entity:entityKey({campaignId:campaign.id,kind,owner,id}),sheet:'1',embed:'atlas',v:'atlas-sheet-10',...(developerAtlas?{}:{mode:'partida',scene:scene.id})});
}
async function closeLinkedSheet(after){
 if(closingLinkedSheet||busy)return false;
 const frame=$('linkedSheetFrame');
 try{if(frame.contentWindow?.forjaCanCloseSheet?.()===false)return false;}catch{}
 const priorView=linkedSheetMapView;linkedSheetMapView=null;closingLinkedSheet=true;frame.onload=null;frame.removeAttribute('src');delete frame.dataset.sheetQuery;setTool('');$('playControls').inert=false;linkedMarkerId=null;
 try{
  if(linkedSheetChanged){await locked(()=>load(campaign.id,scene?.id));}
  linkedSheetChanged=false;linkedSheetRevision=null;if(priorView&&!stage.hidden){zoom=priorView.zoom;requestAnimationFrame(()=>resizeMap(false,priorView.center));}
 }finally{closingLinkedSheet=false;}
 after?.();return true;
}
function openLinkedSheet(href,title){
 if(busy||!campaign)return;
 if(activeTool==='linkedSheetPanel'){closeLinkedSheet(()=>openLinkedSheet(href,title));return;}
 playDesk?.pause();rememberView();linkedSheetMapView={zoom,center:centerRatio()};zoom=1;linkedSheetChanged=false;linkedSheetRevision=snapshot.revision;linkedMarkerId=selected;
 $('linkedSheetTitle').textContent=title;const frame=$('linkedSheetFrame'),message=$('linkedSheetLoading');frame.title=title;frame.dataset.sheetQuery=new URL(href,location.href).search;frame.style.visibility='hidden';message.hidden=false;message.textContent='Cargando ficha…';
 frame.onload=()=>{if(activeTool!=='linkedSheetPanel')return;try{const doc=frame.contentDocument;if(doc?.documentElement?.dataset.atlasSheet==='true'||doc?.body?.dataset.atlasEmbed==='true'){frame.style.visibility='visible';message.hidden=true;return;}}catch{}message.textContent='No se pudo cargar la ficha en el lateral. Cierra y vuelve a abrir el marcador.';};
 setTool('linkedSheetPanel');frame.src=href;$('playControls').inert=true;requestAnimationFrame(()=>resizeMap(false));
}
$('linkedSheetClose').onclick=()=>closeLinkedSheet();
$('linkedSheetBack').onclick=()=>{const id=linkedMarkerId;closeLinkedSheet(()=>{const m=[...visible,...tokens].find(m=>m.id===id);if(m)select(m);});};
window.addEventListener('message',ev=>{
 const frame=$('linkedSheetFrame');if(activeTool!=='linkedSheetPanel'||ev.origin!==location.origin||ev.source!==frame.contentWindow)return;
 const data=ev.data;if(data?.type==='forja-sheet-revision'&&Number.isSafeInteger(data.revision)){if(data.revision!==linkedSheetRevision){linkedSheetChanged=true;const source=ev.source;readCandidateProfile(db).then(next=>{if(activeTool!=='linkedSheetPanel'||source!==frame.contentWindow||next.revision<data.revision)return;const replacement=next.profile.campaigns.find(c=>c.id===campaign.id),nextScene=replacement?.atlas?.scenes?.find(s=>s.id===scene.id);if(replacement&&nextScene){snapshot=next;campaign=replacement;scene=nextScene;lighting=lightingFor(scene);linkedSheetRevision=data.revision;}}).catch(err=>status('No se pudo actualizar la ficha: '+err.message));}return;}
 if(data?.type==='forja-sheet-present'&&linkedSheetRevision===snapshot.revision&&typeof data.entity==='string'){
  let ref;try{ref=JSON.parse(data.entity);}catch{return;}
  if(!Array.isArray(ref)||ref[0]!==campaign.id)return;
  const presentationKey=JSON.stringify([ref[1],ref[2],ref[3]]);
  if(data.kind==='image'&&!projection?.showImage(presentationKey))status('No se pudo proyectar la imagen. Comprueba los permisos de ventanas emergentes.');
  if(data.kind==='merchant'&&!projection?.showMerchant(presentationKey))status('No se pudo mostrar la tabla de venta. Comprueba la conexión de proyección.');
 }else if(data?.type==='forja-sheet-present')status('Espera a que se sincronicen los cambios de la ficha y vuelve a pulsar Mostrar.');
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&activeTool==='linkedSheetPanel'){e.preventDefault();closeLinkedSheet();}});
function sheetLink(host,title,kind,id,owner=''){
 const a=document.createElement('a');a.textContent=title;a.href=fichaUrl(kind,id,owner);
 a.onclick=e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();openLinkedSheet(a.href,title);};host.append(a);return a;
}
function section(title,data,kind='',id='',owner=''){
 const e=document.createElement('article');e.className='atlas-linked-card';const h=document.createElement('h3');h.textContent=title;e.append(h);
 if(kind&&id){sheetLink(e,'Abrir ficha',kind,id,owner);const key=JSON.stringify([kind,owner,id]);if(data.imageId)button(e,'Mostrar imagen',()=>{if(confirm('¿Mostrar la imagen completa a los jugadores?'))projection?.showImage(key);});if(Array.isArray(data.vendorItems)&&data.vendorItems.length)button(e,'Mostrar ventas',()=>{if(confirm('¿Mostrar los artículos, precios y descripciones a los jugadores?'))projection?.showMerchant(key);});}
 else {const description=data.description||data.notes||data.summary;if(description){const p=document.createElement('p');p.textContent=String(description);e.append(p);}}
 return e;
}
function clearMarkerClick(){if(markerClickPending){clearTimeout(markerClickPending.timer);markerClickPending=null;}}
function markerPlaceOperation(m){return m.appearanceId?{type:'place',appearanceId:m.appearanceId}:{type:'place',markerId:m.id};}
function applyMarkerMovePreview(){
 if(!markerMovePreview)return;
 const b=[...$('markers').children].find(x=>x.dataset.markerId===markerMovePreview.id);
 if(b){b.dataset.movePreview='true';b.style.left=markerMovePreview.position.x*100+'%';b.style.top=markerMovePreview.position.y*100+'%';}
}
function clearMarkerMovePreview(){
 if(!markerMovePreview)return;
 const p=markerMovePreview;markerMovePreview=null;
 const b=[...$('markers').children].find(x=>x.dataset.markerId===p.id);
 if(b){delete b.dataset.movePreview;b.style.left=p.origin.x*100+'%';b.style.top=p.origin.y*100+'%';}
}
function startMarkerMove(m){
 clearMarkerClick();if(busy||placing||stage.hidden||m.token||animationSelecting||battleDesk?.selecting())return;
 if(activeTool==='linkedSheetPanel'){closeLinkedSheet(()=>startMarkerMove(m));return;}
 const current=visible.find(x=>x.id===m.id);if(!current||animationFor(scene,markerAnimationRef(current)))return;
 closeMarkerMenu();beginPlace(markerPlaceOperation(current),current.name||'Marcador');
 if(!placing)return;
 markerMovePreview={id:current.id,origin:{x:current.x,y:current.y},position:{x:current.x,y:current.y}};
 $('placeHint').textContent='Mueve '+(current.name||'el marcador')+' · clic para colocar · Esc para cancelar';
 drawMarkers();
}
function updateMarkerMovePreview(e){
 if(!markerMovePreview||busy)return false;
 const r=img.getBoundingClientRect();
 if(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom){markerMovePreview.position=normalPoint(r,e.clientX,e.clientY);applyMarkerMovePreview();}
 return true;
}
function cancelPlace(){clearMarkerMovePreview();const previousLight=lightGesture;lightGesture=null;if(previousLight&&viewport.hasPointerCapture(previousLight.pointerId))viewport.releasePointerCapture(previousLight.pointerId);if(lightPlacementPreview){lightPlacementPreview=null;drawLightPlacementGuide();queueFogPaint();}if(placing?.type==='animationPath')$('animationFinish').hidden=true;const previous=fogGesture;fogGesture=null;if(previous&&viewport.hasPointerCapture(previous.pointerId))viewport.releasePointerCapture(previous.pointerId);if(previous)queueFogPaint();placing=null;viewport.dataset.place='false';$('cancelPlace').hidden=true;$('placeHint').textContent='';syncPanelPlacement();drawLightingHandles();drawAnimationRoutes();}
function beginPlace(op,label){if(op.type==='lightPoint'&&!label.includes('arrastra'))label+=' · clic para colocar o arrastra para ajustar el radio';playDesk?.pause();if($('visionPreview').checked){$('visionPreview').checked=false;stage.dataset.visionPreview='false';}cancelPlace();if(stage.hidden){status('La escena necesita una imagen de fondo para colocar fichas.');return;}placing=op;viewport.dataset.place='true';syncPanelPlacement();drawLightingHandles();$('cancelPlace').hidden=false;$('placeHint').textContent='Pulsa sobre el mapa: '+label;}
function placeVariant(m){
 if(stage.hidden||!Number.isFinite(m.x)||!Number.isFinite(m.y)){status('Coloca primero el original en el mapa.');return;}
 const source=variantSource(campaign,m);if(!source)return;
 const resume=!developerAtlas&&!$('playPause').disabled;
 playDesk?.pause();
 const sid=scene.id,cid=campaign.id,name=m.name||m.alias||source.name||'Criatura';
 const link=portableLink(campaign,m);
 const op=link?{type:'createMarker',category:link.category,entryId:link.primaryEntryId,internalSheetId:link.internalSheetId,worldRefType:link.worldRefType,worldRefId:link.worldRefId,visibility:'dm'}:{type:'duplicateMarker',sourceId:m.id};
 function plan(count){
  const rect=img.getBoundingClientRect(),positions=currentAnimationPositions();
  const actual=new Map();
  for(const node of $('markers').querySelectorAll('[data-marker-id]')){
   const b=node.getBoundingClientRect();
   if(b.width&&b.height)actual.set(node.dataset.markerId,{x:(b.left+b.width/2-rect.left)/rect.width,y:(b.top+b.height/2-rect.top)/rect.height,r:Math.max(b.width,b.height)/2});
  }
  const point=item=>{
   const pos=actual.get(item.id)||positions.get(animationKey(markerAnimationRef(item)))||item;
   return {x:pos.x,y:pos.y,r:Math.max(packRadius(item),pos.r||0)};
  };
  const origin=point(m),size=link?21:origin.r;
  const occupied=[...(scene.markers||[]),...visible,...tokens].filter(x=>x.id!==m.id).map(point);
  return {spots:layoutPack(origin,count,rect.width,rect.height,occupied,size),size,side:rect.left+origin.x*rect.width>innerWidth/2?'left':'right'};
 }
 packDialog({name,initial:m.worldCreatureOverrides?.difficultyKey||source.forjaScale?.difficulty,players:campaign.players||[],stage,plan,
  async save(spots,difficulty){
   if(busy||scene.id!==sid||campaign.id!==cid)throw Error('El Atlas ha cambiado. Vuelve a abrir el marcador.');
   const pack=packMembers((scene.markers||[]).map(x=>x.name),name,spots);
   const ok=await sessionTransact((db,id,rev)=>createAtlasRecord(db,id,rev,{...op,variant:true,id:pack[0].id,sceneId:sid,difficulty,pack}));
   if(!ok)throw Error('No se pudo confirmar el grupo. Comprueba el Atlas.');
   status('Variantes creadas · '+pack.length+' · Solo DM');
  },
  finish(){if(resume&&!document.hidden&&!$('playStart').disabled)$('playStart').click();}
 });
}
function variantCard(m){
 const local=m.worldCreatureOverrides,base=variantSource(campaign,m),s=local.stats;
 const dialog=document.createElement('dialog');dialog.className='variant-card';
 const add=(tag,copy)=>{const n=document.createElement(tag);n.textContent=copy;dialog.append(n);return n};
 add('small','FICHA TEMPORAL · '+local.difficulty);
 add('h2',m.name);add('p',(local.type||base?.type||'')+' · '+local.profile);
 const battle=campaign.forjaCombat;
 const unit=battle?.active&&battle.sceneId===scene.id?battle.participants.find(p=>p.markerId===m.id):null;
 add('strong','PG '+(markerIsDead(m)?0:unit?.hp??s.hp)+' / '+(unit?.maxHp??s.maxhp)+'    ·    CA '+(unit?.ac??s.ac)+'    ·    '+s.xp+' PX');
 add('p',local.actions);
 for(const k of ['abilities','combatStyle','reactions','nonAggression'])if(base?.[k])add('p',base[k]);
 add('small','Solo en este marcador. Se elimina al retirarlo del Atlas.');
 add('button','Cerrar').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();
}
function openMarkerCard(m){
 if(!m||busy||closingLinkedSheet)return;
 if(activeTool==='linkedSheetPanel'){
  if(linkedMarkerId===m.id)return;
  closeLinkedSheet(()=>openMarkerCard(m));return;
 }
 if(m.category==='note'){openMapNote(m);return;}
 if(m.worldCreatureOverrides?.temporary){variantCard(m);return;}
 const player=m.token?.playerId&&(campaign.players||[]).find(p=>p.id===m.token.playerId);
 if(player){selected=m.id;openLinkedSheet(fichaUrl('players',player.id),player.characterName||player.name||m.name);return;}
 const cards=markerCards(campaign,m),kinds={'Ficha interna':'markerSheets','Personaje':'characters','Criatura':'creatures','Organización':'organisations','Cuaderno':'entries','Misión':'missions'};
 // Respect the designated main sheet; when there are several without a main
 // sheet, use the marker's own editor rather than opening a list of links.
 const primary=m.sheetMode==='internal'?cards.find(c=>c.kind==='Ficha interna'&&c.id===m.internalSheetId):m.sheetMode==='notebook'?cards.find(c=>c.kind==='Cuaderno'&&c.id===m.primaryEntryId):cards.find(c=>c.id===m.internalSheetId&&c.kind==='Ficha interna')||cards.find(c=>c.id===m.primaryEntryId&&c.kind==='Cuaderno');
 const card=primary||(cards.length===1?cards[0]:null),title=m.name||m.alias||'Marcador';
 if(card&&kinds[card.kind]){selected=m.id;openLinkedSheet(fichaUrl(kinds[card.kind],card.id,card.ref?.owner||''),card.data.name||card.data.title||title);return;}
 if(m.appearanceRef){const item=agendaState?.registry.get(entityKey(m.appearanceRef));if(item){selected=m.id;openLinkedSheet(fichaUrl(item.ref.kind,item.ref.id,item.ref.owner||''),item.label||item.data.name||title);return;}}
 if(!m.token&&!m.appearanceId){selected=m.id;openLinkedSheet(fichaUrl('markers',m.id,scene.id),title);return;}
 // Mobile tokens without an associated record still have their native controls.
 select(m);$('cards').hidden=false;
}
function select(m){
 if(activeTool==='linkedSheetPanel'){closeLinkedSheet(()=>select(m));return;}
 
 cancelPlace();selected=m.id;setTool('sheet');$('sheet').hidden=false;$('workspace').dataset.sheet='open';$('sheet-title').textContent=m.name||m.alias||'Marcador';
 const kind=m.token?(isPlayerToken(m.token)?'Jugador':'Ficha móvil'):m.appearanceId?'Aparición programada':markerLabels[m.category]||m.category||'Punto del mapa';
 $('sheet-meta').textContent=[kind,markerVisibilityLabel(m)].filter(Boolean).join(' · ');
 $('sheet').dataset.markerKind=m.token?'token':m.appearanceId?'appearance':'static';
 const portrait=$('sheetPortrait');portrait.style.removeProperty('background-image');portrait.dataset.portrait='false';portrait.textContent=m.icon||MARKER_TYPES[m.category]||'●';
 const imageId=markerPortraitId(campaign,m);
 if(imageId){const paint=p=>{if(p&&selected===m.id){portrait.style.backgroundImage='url("'+p.src+'")';portrait.dataset.portrait='true';portrait.textContent='';}};const cached=portraitCache.peek(imageId);if(cached)paint(cached);else portraitCache.get(imageId).then(paint);}
 const req=$('requirements'),actions=$('markerActions');req.replaceChildren();actions.replaceChildren();
 for(const r of markerRequirements(campaign,m,scene.id))text(req,'Bloqueado: '+r.title+' ('+r.status+')');
 const quick=document.createElement('div');quick.className='atlas-inspector-quick';actions.append(quick);
 const route=animationFor(scene,markerAnimationRef(m));
 if(m.targetSceneId){const target=markerDestination(m);if(target)button(quick,'↗ Ir a '+(target.name||'escena'),()=>navigate(target.id));}
 if(m.appearanceId)button(quick,'⌖ Colocar aparición',()=>beginPlace({type:'place',appearanceId:m.appearanceId},m.name));
 else if(m.token){
  if(isPlayerToken(m.token)){const player=(campaign.players||[]).find(p=>p.id===m.token.playerId);text(actions,isFollowingPlayer(m.token)?'Jugador · acompaña al grupo':'Jugador · permanece en esta escena');if(player)sheetLink(actions,'Abrir ficha de '+(player.characterName||player.name),'players',player.id);}
  button(quick,'✎ Editar ficha móvil',()=>editMobileToken(m.token));button(quick,'⌖ Mover ficha',()=>beginPlace({type:'token',token:m.token},m.name));button(quick,'☀ Iluminación',()=>tokenLightMenu(m.token));button(actions,'Retirar ficha móvil',()=>{if(confirm('¿Retirar únicamente esta ficha móvil?'))operate({type:'removeToken',id:m.token.id});}).className='atlas-inspector-remove';
 }else{
  button(quick,'⌖ Mover',()=>beginPlace({type:'place',markerId:m.id},m.name||'Marcador'));
  button(quick,'▣ Duplicar',()=>{const name=prompt('Nombre de la copia',(m.name||'Marcador')+' (copia)');if(!name?.trim())return;beginPlace({type:'duplicateMarker',id:crypto.randomUUID(),sourceId:m.id,sceneId:scene.id,name},'colocar copia privada');});
  if(variantSource(campaign,m))button(quick,'✦ Duplicar con variante',()=>placeVariant(m));
  markerEditForm(actions,m);
  const related=document.createElement('details');related.className='atlas-inspector-extra';const summary=document.createElement('summary');summary.textContent='Más acciones';related.append(summary);const inner=document.createElement('div');inner.className='atlas-inspector-extra-actions';related.append(inner);actions.append(related);
  sheetLink(inner,'Gestionar ficha del marcador','markers',m.id,scene.id);
  if(canCreateMarkerSheet(m))button(inner,'Crear ficha interna',()=>{const name=prompt('Nombre de la nueva ficha interna',m.name||'Ficha');if(name?.trim())createRecord({type:'createMarkerSheet',id:crypto.randomUUID(),sceneId:scene.id,markerId:m.id,name});});
  if(m.internalSheetId&&(campaign.atlas?.markerSheets||[]).some(s=>s.id===m.internalSheetId))sheetLink(inner,'Editar ficha interna','markerSheets',m.internalSheetId);
  if(m.unlockEventId||campaign.forjaNarrative?.unlocks?.some(u=>u.ref?.kind==='markers'&&u.ref.owner===scene.id&&u.ref.id===m.id)){button(inner,'Desbloquear marcador',()=>{if(confirm('¿Ignorar el requisito propio del marcador?'))operate({type:'unlock',markerId:m.id,value:true});});button(inner,'Restaurar requisito',()=>operate({type:'unlock',markerId:m.id,value:null}));}
  const remove=button(actions,'Eliminar del Atlas',()=>removeMapMarker(m));remove.className='atlas-inspector-remove';remove.title='Solo elimina este marcador, no la ficha original';quick.after(remove);
 }
 if(route){const group=document.createElement('section');group.className='atlas-inspector-route';text(group,animationDescription(route));button(group,route.paused?'Reanudar recorrido':'Pausar recorrido',()=>toggleAnimatedRoute(route));button(group,'Editar recorrido',()=>editAnimationRoute(route));actions.append(group);}
 const cards=markerCards(campaign,m);
 if(m.appearanceRef){const item=agendaState?.registry.get(entityKey(m.appearanceRef));if(item)cards.push({kind:'Ficha vinculada',id:item.ref.id,data:item.data,ref:item.ref});}
 $('open-card').textContent=cards.length?'▤ Abrir ficha vinculada':m.token?'▤ Ver datos de la ficha':'▤ Abrir ficha del marcador';
 $('cards').replaceChildren();$('cards').hidden=true;
 $('cards').append(section(m.token?'Ficha móvil':'Datos del marcador',m.token||m));
 for(const c of cards){const kind=({'Ficha interna':'markerSheets','Personaje':'characters','Criatura':'creatures','Organización':'organisations','Cuaderno':'entries','Misión':'missions'})[c.kind]||(m.appearanceRef?.id===c.id?m.appearanceRef.kind:'');$('cards').append(section(c.kind+' · '+(c.data.name||c.data.title||c.id),c.data,kind,c.id,c.ref?.owner||''));}
 for(const b of $('markers').children)b.setAttribute('aria-pressed',String(b.dataset.markerId===selected));
 requestAnimationFrame(()=>resizeMap(true));
}
async function removeMapMarker(m){
 if(!scene||busy||m.token||m.appearanceId||!scene.markers?.some(x=>x.id===m.id))return;
 if(!confirm('¿Eliminar «'+(m.name||'Marcador')+'» de esta escena? La ficha original, sus imágenes y las demás apariciones se conservarán. Puedes deshacer esta acción desde el Atlas.'))return;
 const ok=await operate({type:'removeMarker',markerId:m.id});if(ok){closeMarkerMenu();setTool('mapLists');status('Marcador eliminado del Atlas · ficha original conservada.');}
}
function applyMarkerPortrait(b,m,locked){
 const imageId=markerPortraitId(campaign,m);if(!imageId)return;
 function paint(portrait){if(!portrait)return;b.dataset.portrait='true';b.style.setProperty('--portrait-size',Math.max(28,Math.min(104,42*(Number.isFinite(m.mapSize)?Math.max(.25,m.mapSize):1)))+'px');b.style.backgroundImage='url("'+portrait.src+'")';const ring=b.querySelector('.dm-reputation');b.textContent=locked?'🔒':'';if(ring)b.append(ring);}
 const cached=portraitCache.peek(imageId);if(cached)paint(cached);
 else portraitCache.get(imageId).then(portrait=>{if(b.isConnected)paint(portrait);});
}
function markerIsDead(m){
 return lifeRecord(campaign,scene.id,lifeTarget(m))?.dead===true;
}
function markerButton(m,positioned){
 const b=document.createElement('button');b.type='button';b.dataset.markerId=m.id;if(m.category==='note')b.dataset.note='true';b.dataset.projectionVisible=String(!!markerCanProject(m));b.dataset.visibilityMode=markerVisibilityMode(m);b.dataset.contextOpen=String(contextMarkerId===m.id);const animationRef=markerAnimationRef(m),route=m.daily?null:animationFor(scene,animationRef);if(positioned){b.dataset.battleSelected=String(!!battleDesk?.selected(m));b.dataset.battleTurn=String(!!battleDesk?.isTurn(m));b.dataset.animationKey=animationKey(animationRef);b.dataset.animated=String(!!route);b.dataset.animationSelected=String(animationSelection.has(animationKey(animationRef)));if(route)b.dataset.routePaused=String(route.paused);}
 const locked=!m.token&&!m.appearanceId&&markerRequirements(campaign,m,scene.id).length>0,name=m.name||m.alias||'Marcador';
 if(positioned&&m.daily?.walk&&!m.daily.away){b.dataset.walk='1';b._dailyWalk=m.daily.walk}
 const destination=markerDestination(m),isAccess=!!m.targetSceneId,canMovePoint=positioned&&!m.token&&!route;
 const dead=markerIsDead(m);
 if(dead)b.dataset.dead='true';
 b.title=name+(dead?' · Muerto':'')+(destination?' · Abrir '+(destination.name||'escena'):isAccess?' · Destino no encontrado':'')+(locked?' · Bloqueado':'')+(markerCanProject(m)?(markerVisibilityMode(m)==='lit'?' · Visible con luz':' · Visible para jugadores'):' · Oculto para jugadores')+(isPlayerToken(m.token)?(isFollowingPlayer(m.token)?' · Jugador, sigue al grupo':' · Jugador'):'')+(positioned?(m.token?' · Clic derecho: opciones de ficha':' · Clic derecho: opciones'):'')+(canMovePoint?' · Doble clic o arrastrar: mover':'');b.setAttribute('aria-label',b.title);
 if(positioned){b.className='f-marker'+(m.token?' a-token':'')+(isAccess?' a-scene-access':'');b.dataset.sceneAccess=destination?'linked':isAccess?'missing':'none';b.dataset.locked=String(locked);b.style.left=m.x*100+'%';b.style.top=m.y*100+'%';if(m.token){b.dataset.playerToken=String(isPlayerToken(m.token));b.dataset.followParty=String(isFollowingPlayer(m.token));b.style.setProperty('--token-color',m.token.color);const carried=lighting?.lights.filter(l=>l.tokenId===m.token.id)||[],lamp=carried.find(l=>l.enabled)||carried[0];b.dataset.hasLight=String(!!lamp);if(lamp){b.dataset.lamp=lightIcon(lamp);b.dataset.lampOn=String(lamp.enabled);}const combat=campaign.forjaCombat;b.dataset.turn=String(!!combat?.active&&combat.sceneId===scene.id&&combat.participants.some(p=>p.id===combat.currentId&&p.tokenId===m.token.id));}if(!m.token&&Number.isFinite(m.mapSize)){const scale=Math.min(8,Math.max(.25,m.mapSize));b.style.fontSize=Math.max(12,Math.min(96,18*scale))+'px';}b.textContent=locked?'🔒':String(m.icon||(isAccess?'↗':'●')).slice(0,8);b.setAttribute('aria-pressed',String(selected===m.id||linkedMarkerId===m.id));applyMarkerPortrait(b,m,locked);}
 else b.textContent=(dead?'☠ ':'')+(locked?'🔒 ':'')+name+(m.appearanceState?' · '+(m.appearanceActive?'Presente':'Ausente')+' · '+m.appearanceState:'');
 const key=positioned&&markerReputationKey(m);
 if(key)reputationRing(b,reputation(campaign,key),campaign.forjaReputationLog?.[key]?.at(-1));
 if(m.daily){
  b.dataset.away=String(m.daily.away);
  const info=()=>openMapNote({...m,noteText:routineText(campaign,m)},b);
  if(m.daily.away||!m.daily.home){
   b.title=name+' · '+(m.daily.away?'Ausente':'Presente')+' · Consultar rutina';
   b.setAttribute('aria-label',b.title);
   b.onclick=e=>{e.stopPropagation();if(!busy&&!placing)info()};
   b.oncontextmenu=e=>{e.preventDefault();if(!busy&&!placing){if(m.daily.home)openMarkerMenu(m,e.clientX,e.clientY);else info()}};
   return b;
  }
 }
 let moved=false;if(positioned&&!route&&!animationSelecting&&!battleDesk?.selecting()){
  b.style.touchAction='none';b.style.cursor='grab';let drag=null;
  b.onpointerdown=e=>{if(e.button!==0||e.ctrlKey||e.metaKey||busy||placing||draggingMapPoint||activeTool==='linkedSheetPanel')return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};draggingMapPoint=true;moved=false;b.setPointerCapture(e.pointerId);};
  const dragPosition=(e,g)=>{const r=img.getBoundingClientRect();return m.token?normalPoint(r,e.clientX,e.clientY):{x:Math.max(0,Math.min(1,m.x+(e.clientX-g.x)/r.width)),y:Math.max(0,Math.min(1,m.y+(e.clientY-g.y)/r.height))};};
  b.onpointermove=e=>{if(!drag||drag.id!==e.pointerId||busy)return;if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5&&!moved)return;moved=true;clearMarkerClick();b.dataset.pointDragging='true';
   const p=dragPosition(e,drag);b.style.left=p.x*100+'%';b.style.top=p.y*100+'%';if(m.token){dragToken={id:m.token.id,position:p};queueFogPaint();projection?.previewToken(dragToken);}
  };
  b.onpointerup=e=>{if(!drag||drag.id!==e.pointerId)return;const g=drag;drag=null;draggingMapPoint=false;delete b.dataset.pointDragging;
   if(moved){const p=dragPosition(e,g);if(m.token){
    // loadLighting clears the preview once the saved coordinates are available.
    const drop=dragToken={id:m.token.id,position:p};
    b.style.left=p.x*100+'%';b.style.top=p.y*100+'%';
    queueFogPaint();projection?.previewToken(drop);
    void operate({type:'token',token:{...m.token,...p}},{tokenDrop:true}).finally(()=>{
     if(dragToken===drop){dragToken=null;projection?.previewToken(null);drawMarkers()}
    });
   }else void operate({...markerPlaceOperation(m),position:p});}
  };
  b.onpointercancel=()=>{drag=null;draggingMapPoint=false;delete b.dataset.pointDragging;moved=false;if(m.token){dragToken=null;projection?.previewToken(null);queueFogPaint();}b.style.left=m.x*100+'%';b.style.top=m.y*100+'%';};
  b.onlostpointercapture=()=>{if(drag)b.onpointercancel();};
 }
 const activate=()=>{if(busy||placing)return;if(positioned&&isAccess){if(destination&&!locked)navigate(destination.id);else select(m);return;}if(positioned&&route&&!developerAtlas&&(route.paused||animationMoving(route,currentAnimationTime(),daySeconds(clockForCampaign(campaign).settings)))){if(activeTool==='linkedSheetPanel')closeLinkedSheet(()=>toggleAnimatedRoute(route));else toggleAnimatedRoute(route);return;}if(positioned)openMarkerCard(m);else select(m);};
 b.onclick=e=>{
  if(moved){moved=false;return;}if(busy||placing||performance.now()<markerClickBlockedUntil)return;if(positioned&&battleDesk?.markerClick(m,e))return;
  if(animationSelecting){chooseAnimationTarget(animationRef,!!(e.ctrlKey||e.metaKey));return;}
  if(route&&activeTool==='animationPanel'&&developerAtlas){editAnimationRoute(route);return;}
  if(positioned&&m.category==='note'){clearMarkerClick();openMapNote(m,b);return;}
  if(canMovePoint&&e.detail>0&&!e.ctrlKey&&!e.metaKey){
   if(e.detail>=2||markerClickPending?.id===m.id){clearMarkerClick();startMarkerMove(m);return;}
   clearMarkerClick();const cid=campaign.id,sid=scene.id;
   markerClickPending={id:m.id,timer:setTimeout(()=>{markerClickPending=null;if(campaign?.id===cid&&scene?.id===sid)activate();},350)};
   return;
  }
  clearMarkerClick();activate();
 };
 if(canMovePoint&&m.category!=='note')b.ondblclick=e=>{e.preventDefault();e.stopPropagation();if(!busy&&!placing&&!animationSelecting&&!battleDesk?.selecting()){clearMarkerClick();startMarkerMove(m);}};
 b.oncontextmenu=e=>{e.preventDefault();clearMarkerClick();if(!busy&&!placing)openMarkerMenu(m,e.clientX,e.clientY);};return b;
}
function paintLight(){
 if(!scene||!lighting||stage.hidden)return;
 const preview=$('visionPreview').checked,doc=lightDraft||lighting,world=developerAtlas?{campaign,scene}:animationWorld(campaign,scene,currentAnimationTime(),currentAnimationPositions());
 const lightToken=dragToken||remoteDrags.size;
 const renderCampaign=lightToken?{...world.campaign,forjaAtlas:{...world.campaign.forjaAtlas,tokens:(world.campaign.forjaAtlas?.tokens||[]).map(t=>{const d=dragToken?.id===t.id?dragToken:remoteDrags.get(t.id);return d?{...t,...d.position}:t})}}:world.campaign;
 const sourceLights=lightPlacementPreview?[...doc.lights.filter(l=>l.id!==lightPlacementPreview.id),lightPlacementPreview]:doc.lights;
 const renderDoc={...doc,liveSeconds:doc.mode==='clock'?currentAnimationTime():undefined,enabled:doc.enabled||!!lightPlacementPreview,lights:sourceLights.map(l=>({...l,...(!developerAtlas?world.positions?.get(animationKey({kind:'light',id:l.id})):null),...(dragLight?.id===l.id?dragLight.position:null)}))};
 renderLighting($('lightingCanvas'),renderCampaign,scene,{...renderDoc,applyFog:false},preview,performance.now(),$('observer').value||null,null,activeTool==='lightingPanel'&&lightTab==='walls');
 const canvas=$('fogCanvas'),w=$('lightingCanvas').width,h=$('lightingCanvas').height;
 if(!w||!h)return;if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 const ctx=canvas.getContext('2d');ctx.clearRect(0,0,w,h);paintObjects(w,h);
 if(preview?doc.applyFog:(activeTool==='fogPanel'||fogGesture)&&$('fogShow').checked){ctx.globalAlpha=preview?1:(activeTool==='fogPanel'?Number($('fogOpacity').value)/100:(Number.isFinite(scene.fogOpacity)?Math.max(0,Math.min(1,scene.fogOpacity)):.45));const draft=fogGesture?{...scene,fogStrokes:[...(scene.fogStrokes||[]),...fogGesture.points.map(p=>({...p,mode:fogGesture.mode,radius:fogGesture.radius}))]}:scene;ctx.drawImage(fogMask(draft,w,h),0,0);ctx.globalAlpha=1;}
 scheduleLightAnimation();
}
function scheduleLightAnimation(){if(lightAnimation||document.hidden||stage.hidden||!(lightDraft||lighting)?.enabled||!(lightDraft||lighting).lights.some(l=>l.enabled&&flickerLevel(l)!=='off'))return;lightAnimation=requestAnimationFrame(t=>{lightAnimation=0;if(t-lightFrame>70){lightFrame=t;paintLight();}else scheduleLightAnimation();});}
function paintObjects(w,h){
 const canvas=$('objectsCanvas');if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 const ctx=canvas.getContext('2d');ctx.clearRect(0,0,w,h);
 // Preview is conservative: no annotations appear in the private vision preview.
 if(!$('visionPreview').checked&&$('objectsShow').checked)drawObjects(ctx,scene,w,h);
}
const drawingGlyphs={text:'T',line:'╱',arrow:'↗',rect:'▭',circle:'◯'};
function syncPanelPlacement(){
 const draw=placing?.type==='objectPoint',brush=placing?.type==='fogPoint',zone=placing?.type==='fogZonePoint';
 for(const b of document.querySelectorAll('[data-draw-kind]'))b.setAttribute('aria-pressed',String(!!draw&&placing.kind===b.dataset.drawKind));
 $('drawingHint').textContent=draw?(placing.kind==='text'?'Pulsa en el mapa para colocar el texto.':placing.a?'Pulsa el segundo punto de la forma.':'Pulsa el primer punto de la forma.'):'Elige una herramienta y pulsa en el mapa.';
 $('fogReveal').setAttribute('aria-pressed',String(!!brush&&placing.mode==='reveal'));
 $('fogHide').setAttribute('aria-pressed',String(!!brush&&placing.mode==='hide'));
 $('fogZone').setAttribute('aria-pressed',String(!!zone));
 $('fogBrushHint').textContent=brush?(placing.mode==='reveal'?'Arrastra sobre el mapa para revelar.':'Arrastra sobre el mapa para cubrir.'):zone?(placing.a?'Selecciona la esquina opuesta.':'Selecciona la primera esquina de la zona.'):'Elige un pincel y arrastra sobre el mapa.';
 for(const b of document.querySelectorAll('[data-cancel-placement]'))b.hidden=b.dataset.cancelPlacement==='objects'?!draw:!brush&&!zone;
}
for(const b of document.querySelectorAll('[data-cancel-placement]'))b.onclick=cancelPlace;
function atlasListHeader(row,glyph,title,status,active){
 const head=document.createElement('header');head.className='atlas-list-head';
 const icon=document.createElement('span');icon.className='atlas-list-icon';icon.textContent=glyph;icon.setAttribute('aria-hidden','true');
 const copy=document.createElement('div'),name=document.createElement('strong'),badge=document.createElement('span');name.textContent=title;badge.textContent=status;badge.className='atlas-list-badge';badge.dataset.active=String(active);copy.append(name,badge);head.append(icon,copy);row.append(head);
}
function filterObjectList(){
 const q=$('objectSearch').value.toLocaleLowerCase('es').trim(),rows=[...$('objectList').children];let hits=0;
 for(const row of rows){row.hidden=!!q&&!row.dataset.search.includes(q);if(!row.hidden)hits++;}
 $('objectEmpty').hidden=hits>0;$('objectEmpty').textContent=rows.length?'No hay coincidencias.':'Todavía no hay dibujos.';
}
function loadObjects(){
 const host=$('objectList');host.replaceChildren();const objects=scene?.objects||[];
 for(const b of document.querySelectorAll('[data-draw-kind]'))b.disabled=!scene;
 $('objectCount').textContent=objects.length;$('objectSearch').hidden=objects.length<6;if($('objectSearch').hidden)$('objectSearch').value='';
 for(const o of objects){
  const row=document.createElement('article');row.className='atlas-list-row';const title=o.kind==='text'?(o.text||'Texto'):(OBJECT_TYPES[o.kind]||o.kind||'Dibujo'),authorized=o.visibleToPlayers===true;
  row.dataset.search=(title+' '+(OBJECT_TYPES[o.kind]||'')+' '+(authorized?'Visible autorizado':'Privado')).toLocaleLowerCase('es');
  atlasListHeader(row,drawingGlyphs[o.kind]||'◇',title,authorized?'Autorizado para proyectar':'Solo DM',authorized);
  const actions=document.createElement('div');actions.className='atlas-list-actions';row.append(actions);
  if(validObject(o))button(actions,authorized?'Ocultar':'Autorizar',()=>{if(authorized)operate({type:'objects',action:'visibility',id:o.id,value:false});else lightDialog('Autorizar dibujo',[],()=>operate({type:'objects',action:'visibility',id:o.id,value:true}),{description:'El dibujo se podrá mostrar al activar los dibujos autorizados en el proyector.',saveLabel:'Autorizar'});});
  if(o.kind==='text')button(actions,'Editar',()=>lightDialog('Editar texto',[{key:'name',label:'Texto',value:o.text||'',maxlength:500}],({name})=>operate({type:'objects',action:'text',id:o.id,value:name.trim()}),{saveLabel:'Guardar'}));
  const remove=button(actions,'Eliminar',()=>lightDialog('Eliminar dibujo',[],()=>operate({type:'objects',action:'remove',id:o.id}),{description:'Puedes deshacer el último cambio del Atlas.',saveLabel:'Eliminar',danger:true}));remove.className='atlas-danger-action';host.append(row);
 }
 filterObjectList();
}
$('objectSearch').oninput=filterObjectList;
$('objectsToggle').onclick=()=>toggleTool('objectsPanel');
$('objectsShow').onchange=paintLight;
function startDrawing(kind){
 if(!scene||busy||!Object.hasOwn(OBJECT_TYPES,kind))return;
 const place=label=>{$('objectsShow').checked=true;beginPlace({type:'objectPoint',id:crypto.randomUUID(),kind,label},kind==='text'?'posición del texto':'primer extremo de la forma');paintLight();};
 if(kind==='text'){cancelPlace();lightDialog('Texto en el mapa',[{key:'name',label:'Texto',value:'',maxlength:500}],({name})=>place(name.trim()),{description:'Se creará como dibujo privado del DM.',saveLabel:'Colocar texto'});}else place('');
}
for(const b of document.querySelectorAll('[data-draw-kind]'))b.onclick=()=>startDrawing(b.dataset.drawKind);
function queueFogPaint(){if(!fogFrame)fogFrame=requestAnimationFrame(()=>{fogFrame=0;paintLight();});}
const locator=document.createElement('button');
locator.type='button';locator.className='party-locator';locator.hidden=true;
viewport.parentElement.append(locator);
function partyPoints(){
 const nodes=$('markers').querySelectorAll('[data-player-token="true"]');
 return Array.from(nodes,b=>({x:parseFloat(b.style.left)/100,y:parseFloat(b.style.top)/100,
  name:tokens.find(m=>m.id===b.dataset.markerId)?.name||'Jugador'}));
}
let locatorFrame=0;
function queueLocator(){
 if(!locatorFrame)locatorFrame=requestAnimationFrame(()=>{
  locatorFrame=0;
  const view=viewport.getBoundingClientRect();
  const missing=stage.hidden||!view.width||!view.height?[]:outsideParty(partyPoints(),img.getBoundingClientRect(),view);
  locator.hidden=!missing.length;if(!missing.length)return;
  const first=missing[0],group=missing.length>1;
  locator.textContent=group?'⌖ Ver grupo ('+missing.length+')':first.arrow+' '+first.name;
  locator.title='Centrar la vista · '+missing.map(p=>p.name).join(', ');
  const parent=viewport.parentElement.getBoundingClientRect();
  locator.style.left=view.left-parent.left+view.width*(group ? .5 : .5+first.dx*.28)+'px';
  locator.style.top=view.top-parent.top+view.height/2+(group?1:first.dy)*Math.max(0,view.height/2-46)+'px';
 });
}
viewport.addEventListener('scroll',queueLocator,{passive:true});
locator.onclick=()=>{
 if(!busy&&!stage.hidden)resizeMap(false,null,partyPoints());
};
function paintPlayerDrag(draft,id=draft?.id){
 if(draft)remoteDrags.set(id,draft);else remoteDrags.delete(id);
 if(!id||dragToken?.id===id)return;
 const pos=draft?.position||tokens.find(m=>m.token.id===id);
 const el=Array.from($('markers').querySelectorAll('[data-player-token="true"]')).find(b=>b.dataset.markerId==='token:'+id);
 if(el&&pos){el.style.left=pos.x*100+'%';el.style.top=pos.y*100+'%'}
 queueFogPaint();queueLocator();
}
function drawMarkers(){
 queueLocator();
 const host=$('markers');host.replaceChildren();$('lightingHandles').replaceChildren();if(stage.hidden)return;
 const rect=img.getBoundingClientRect();if(!rect.width||!rect.height)return;paintLight();
 const positions=currentAnimationPositions(),now=currentAnimationTime();
 const all=visible.map(m=>{
  if(!developerAtlas&&m.daily?.walk&&!m.daily.away){
   const w=m.daily.walk;
   return {...m,...(walkPosition(w,now,dayLength(campaign))||w.path.at(-1))};
  }
  return {...m,...(!developerAtlas&&!m.daily?positions.get(animationKey(markerAnimationRef(m))):null)};
 }),individual=[],normal=[];
 for(const m of all){
  const separate=m.daily||m.category==='note'||markerIsDead(m)||m.targetSceneId||markerMovePreview?.id===m.id||animationFor(scene,markerAnimationRef(m));
  (separate?individual:normal).push(m);
 }
 const groups=$('groupMarkers').checked&&!animationSelecting&&!battleDesk?.selecting()&&!(!developerAtlas&&(campaign.forjaCombat?.active||battleDesk?.preparing()))?[...groupMarkers(normal,rect.width,rect.height),...individual.map(m=>({x:m.x,y:m.y,items:[m]}))]:all.map(m=>({x:m.x,y:m.y,items:[m]}));
 for(const g of groups){
  if(g.items.length===1){host.append(markerButton(g.items[0],true));continue;}
  const b=document.createElement('button');b.type='button';b.className='f-marker a-cluster';b.style.left=g.x*100+'%';b.style.top=g.y*100+'%';b.textContent=String(g.items.length);b.dataset.projectionVisible=g.items.every(markerCanProject)?'true':g.items.some(markerCanProject)?'mixed':'false';b.title=g.items.length+' marcadores cercanos · '+g.items.filter(markerCanProject).length+' visibles';b.setAttribute('aria-label',b.title);
  b.onclick=()=>{if(busy||placing)return;setTool('mapLists');const list=$('cluster-list');list.replaceChildren();text(list,'Marcadores agrupados:');for(const m of g.items)list.append(markerButton(m,false));button(list,'Cerrar grupo',()=>list.replaceChildren());list.scrollIntoView({block:'nearest'});};b.oncontextmenu=e=>{e.preventDefault();b.click();};host.append(b);
 }
 for(const m of tokens)host.append(markerButton({...m,...(remoteDrags.has(m.token.id)?remoteDrags.get(m.token.id).position:!developerAtlas?positions.get(animationKey(markerAnimationRef(m))):null)},true));applyMarkerMovePreview();drawLightingHandles();drawAnimationRoutes();scheduleAnimationFrame();
}
function centerRatio(){return {x:stage.offsetWidth<=viewport.clientWidth ? .5 :Math.min(1,Math.max(0,(viewport.scrollLeft+viewport.clientWidth/2)/stage.offsetWidth)),y:stage.offsetHeight<=viewport.clientHeight ? .5 :Math.min(1,Math.max(0,(viewport.scrollTop+viewport.clientHeight/2)/stage.offsetHeight))};}
function resizeMap(preserve=false,center=null,party=[]){
 if(stage.hidden||!img.naturalWidth)return;const p=center||(preserve?centerRatio():{x:.5,y:.5});
 const fit=Math.min(viewport.clientWidth-16,(viewport.clientHeight-16)*img.naturalWidth/img.naturalHeight,img.naturalWidth);
 const frame=partyFrame(party,viewport.clientWidth,viewport.clientHeight,fit,fit*img.naturalHeight/img.naturalWidth,zoom);
 if(frame)zoom=frame.zoom;
 const focus=frame?.center||p;
 const width=Math.max(1,fit*zoom),height=width*img.naturalHeight/img.naturalWidth;
 // Lock the coordinate plane to the actual image; SVG/canvas never determine its height.
 stage.style.width=width+'px';stage.style.height=height+'px';img.style.width=width+'px';img.style.height=height+'px';$('zoomLabel').textContent=Math.round(zoom*100)+'%';
 viewport.scrollLeft=focus.x*stage.offsetWidth-viewport.clientWidth/2;viewport.scrollTop=focus.y*stage.offsetHeight-viewport.clientHeight/2;drawMarkers();
}
function rememberView(){if(scene&&!stage.hidden)views.set(viewKey(),{zoom,center:centerRatio()});}
// A following player travels with the active Atlas in either DM mode.
// Without a following player, standalone developer browsing stays independent.
function developerSceneKey(campaignId){return 'forja.atlas.developerScene:'+campaignId;}
function rememberedDeveloperScene(campaignId){try{return localStorage.getItem(developerSceneKey(campaignId));}catch{return null;}}
function rememberAtlasLocation(c, current){
 if(developerAtlas){try{if(current)localStorage.setItem(developerSceneKey(c.id),current.id);else localStorage.removeItem(developerSceneKey(c.id));}catch{}}
 // Keep the address bar in sync, without adding one history entry per portal.
 try{const address=new URL(location.href);address.searchParams.set('campaign',c.id);if(current)address.searchParams.set('scene',current.id);else address.searchParams.delete('scene');if(address.href!==location.href)history.replaceState(history.state,'',address.href);}catch(e){console.warn('No se pudo actualizar la dirección del Atlas',e);}
}
function sceneForOpen(c,requested,restore=false){
 const exists=id=>!!id&&(c.atlas?.scenes||[]).some(s=>s.id===id);
 const hasFollowingPlayers=(c.forjaAtlas?.tokens||[]).some(isFollowingPlayer);
 const remembered=developerAtlas&&!hasFollowingPlayers?rememberedDeveloperScene(c.id):c.atlas?.currentSceneId;
 // A reload resumes the saved scene, even for an old address that points
 // somewhere else. Explicit links on a fresh navigation still work.
 const preferred=restore&&exists(remembered)?remembered:exists(requested)?requested:exists(remembered)?remembered:null;
 return chooseScene(c,preferred);
}
async function navigate(id){
 if(busy||!campaign)return;if(activeTool==='linkedSheetPanel'){closeLinkedSheet(()=>navigate(id));return;}
 if(!campaign.atlas?.scenes?.some(s=>s.id===id))return;if(id!==scene?.id&&playDesk&&!playDesk.canLeave()){$('scene').value=scene?.id||'';return;}
 rememberView();const from=scene?.id;
 const followers=(campaign.forjaAtlas?.tokens||[]).filter(isFollowingPlayer),moving=followers.filter(t=>t.sceneId!==id);
 if(developerAtlas&&!followers.length){await locked(()=>renderScene(id));return;}
 if(!moving.length&&campaign.atlas.currentSceneId===id){if(id!==from)await locked(()=>renderScene(id));else rememberAtlasLocation(campaign,scene);return;}
 const campaignId=campaign.id,ok=await locked(async()=>{
  const op=moving.length?{type:'travelParty',sceneId:id,fromSceneId:from}:{type:'navigate',sceneId:id};
  await saveAtlas(db,campaignId,snapshot.revision,op);await load(campaignId,id);
  status((moving.length?moving.length+' '+(moving.length===1?'ficha de jugador trasladada':'fichas de jugadores trasladadas'):'Escena guardada')+' · '+(scene?.name||'Escena'));
 });
 if(!ok)$('scene').value=from||'';
}
function sceneTools(){
 const missing=(campaign.forjaAtlas?.tokens||[]).filter(t=>isFollowingPlayer(t)&&t.sceneId!==scene.id);const bring=$('bringPartyHere');bring.hidden=!missing.length;bring.textContent=missing.length===1?'↪ Traer jugador':'↪ Traer grupo';bring.title=missing.map(t=>t.name).join(', ');
 $('atlasSceneTitle').textContent=scene.name||'Atlas';drawSceneTree();
 const path=scenePath(campaign,scene.id),host=$('breadcrumbs');host.replaceChildren();
 for(const s of path){button(host,s.name||s.id,()=>navigate(s.id));}
 $('parent').disabled=path.length<2;$('sceneState').textContent=(scene.discovered?'Descubierta':'No descubierta')+' · '+(sceneRequirements(campaign,scene.id).length?'Bloqueada: '+sceneRequirements(campaign,scene.id).map(r=>r.title).join(', '):'Sin bloqueos pendientes');
 $('discover').textContent=scene.discovered?'Marcar no descubierta':'Descubrir escena';
}
let routineState='';
function refreshPoints(live){
 routineState=JSON.stringify(routineSignature(live,scene.id));
 let dynamic=[];
 try{if(agendaState)dynamic=appearanceMarkers(campaign,agendaState.document.appearances,scene.id).map(m=>({...m,name:agendaState.registry.get(entityKey(m.appearanceRef))?.label||'Aparición'}));}catch(e){status('Apariciones no disponibles: '+e.message);}
 const ids=new Set((scene.markers||[]).map(m=>m.id));dynamic=dynamic.filter(m=>!ids.has(m.id));
 const rules=developerAtlas?new Map():markerHours(campaign,scene.id);
 const stationed=routePoints(live,scene,true);
 const all=[...stationed,...dynamic];
 visible=positionedMarkers({...scene,markers:[...stationed.filter(m=>m.daily||rules.get(m.id)?.active!==false),...dynamic.filter(m=>m.appearanceActive)]}).filter(m=>developerAtlas||allowedByCycle(campaign,scene,m));
 return all;
}
// Only switch the active stop at the exact campaign minute. Never write an
// estimated time into the campaign or expose a future event to the player.
function routineClock(){
 if(developerAtlas||!campaign?.forjaDailyRoutes?.length||!campaign.forjaTime)return campaign;
 const seconds=currentAnimationTime();
 if(!Number.isFinite(seconds)||seconds===campaign.forjaTime.seconds)return campaign;
 return {...campaign,forjaTime:{...campaign.forjaTime,seconds}};
}
setInterval(()=>{
 if(!campaign?.forjaDailyRoutes?.length||!scene||developerAtlas||busy||document.hidden||stage.hidden||placing||draggingMapPoint)return;
 const live=routineClock();
 if(JSON.stringify(routineSignature(live,scene.id))===routineState)return;
 if(markerMenu?.classList.contains('map-note'))closeMarkerMenu();
 layerGroups(refreshPoints(live));drawMarkers();projection?.refreshLighting?.();
},250);
async function renderScene(id,keepSelected=null,entering=false){
 locator.hidden=true;
 clearMarkerClick();const token=++request;const previousTool=activeTool;const oldScene=scene?.id;const cardsOpen=!$('cards').hidden;scene=chooseScene(campaign,id);rememberAtlasLocation(campaign,scene);resetAnimationScope();syncCampaignNavigation(campaign.id,campaign.campaignName,scene?.id);if(oldScene!==scene?.id){closeMarkerMenu();projection?.beforeScene();}const mapImage=mapVersion(campaign,scene);const reuse=mapImage&&loadedImageId===mapImage&&url&&img.complete&&img.naturalWidth;cancelPlace();close();if(!reuse)release();stage.hidden=true;$('map-empty').hidden=false;
 loadAuthor();loadObjects();
 for(const id of ['markers','marker-list','token-list','cluster-list'])$(id).replaceChildren();
 if(!scene){$('fogStatus').dataset.revealed='false';$('fogStats').textContent='';$('fogZoneCount').textContent='0';for(const id of ['fogReveal','fogHide','fogRadius','fogOpacity','fogOpacitySave','fogZone','fogAll','fogReset'])$(id).disabled=true; $('bringPartyHere').hidden=true;$('lightingHandles').replaceChildren();$('atlasSceneTitle').textContent='Atlas';drawSceneTree();$('atlasMarkerCount').textContent='0';$('atlasTokenCount').textContent='0';$('fogZones').replaceChildren();$('fogStatus').textContent='Selecciona una escena.';lighting=null;$('lightingStatus').textContent='Selecciona una escena.';for(const id of ['lightList','wallList','visionList'])$(id).replaceChildren();$('map-empty').textContent='Campaña sin escenas.';$('breadcrumbs').replaceChildren();$('sceneState').textContent='';return;}
 $('scene').value=scene.id;sceneTools();loadLighting();loadFog();renderAnimationPanel();$('map-empty').textContent='Cargando mapa…';
 const view=views.get(viewKey());zoom=view?.zoom||1;
 const all=refreshPoints(campaign);
 tokens=atlasDocument(campaign).tokens.filter(t=>t.sceneId===scene.id).map(t=>({id:'token:'+t.id,name:t.name,x:t.x,y:t.y,icon:t.name.slice(0,2).toUpperCase(),category:isPlayerToken(t)?'Jugador':'Ficha móvil',visibility:t.visibility||'dm',token:t}));
 layerGroups(all);renderTokenList();
 if(keepSelected){const m=[...all,...tokens].find(m=>m.id===keepSelected);if(m){if(previousTool==='sheet'){select(m);$('cards').hidden=!cardsOpen;}else selected=m.id;}}
 playDesk?.render();battleDesk?.render();missionTracker?.render();
 if(!mapImage){projection?.update();$('map-empty').textContent='Esta escena no tiene imagen de fondo.';return;}
 if(reuse){stage.hidden=false;$('map-empty').hidden=true;resizeMap(false,view?.center,entering||oldScene!==scene.id?tokens.filter(m=>isPlayerToken(m.token)):[]);projection?.update();return;}
 try{
  const image=await readCandidateMedia(db,mapImage);if(token!==request)return;
  if(!image?.blob)throw Error('No se encontró la imagen de esta escena');
  url=URL.createObjectURL(image.blob);loadedImageId=mapImage;
  img.alt='Mapa de '+scene.name;img.src=url;
  try{await img.decode();}catch(first){
   if(token!==request)return;
   // Some browser storage-backed Blob URLs fail to decode. Rebuild only this
   // image in memory, without changing its stored bytes or media metadata.
   const bytes=await image.blob.arrayBuffer();if(token!==request)return;
   URL.revokeObjectURL(url);
   url=URL.createObjectURL(new Blob([bytes],{type:image.blob.type||image.index?.type||scene.imageType||'application/octet-stream'}));
   img.src=url;await img.decode();
  }
  if(token!==request)return;
  stage.hidden=false;$('map-empty').hidden=true;resizeMap(false,view?.center,entering||oldScene!==scene.id?tokens.filter(m=>isPlayerToken(m.token)):[]);projection?.update();
 }catch(e){if(token===request){release();stage.hidden=true;$('map-empty').hidden=false;$('map-empty').textContent='No se pudo mostrar la imagen: '+e.message;throw e;}}
}
async function selectCampaign(id,sceneId,keepSelected,restore=false){
 const previousCampaign=campaign?.id;campaign=snapshot.profile.campaigns.find(c=>c.id===id)||snapshot.profile.campaigns[0];
 const entering=previousCampaign!==campaign.id;
 let warning='';
 if(entering){
  portraitCache.clear();projection?.beforeScene();
  const target=sceneForOpen(campaign,sceneId,restore);
  if(target&&(campaign.forjaAtlas?.tokens||[]).some(t=>isFollowingPlayer(t)&&t.sceneId!==target.id)){
   try{
    await saveAtlas(db,campaign.id,snapshot.revision,{type:'travelParty',sceneId:target.id,fromSceneId:campaign.atlas.currentSceneId});
    snapshot=await readCandidateProfile(db);
    campaign=snapshot.profile.campaigns.find(c=>c.id===campaign.id);
   }catch(e){warning='No se pudo trasladar al grupo. '+e.message;}
  }
 }
 try{agendaState=campaignDocument(snapshot.profile,campaign.id);}catch(e){agendaState=null;console.warn('Appearance data invalid',e);}
 $('campaign').value=campaign.id;const scenes=campaign.atlas?.scenes||[];options($('scene'),scenes,sceneForOpen(campaign,sceneId,restore)?.id,s=>s.name||s.id);
 try{const d=clockDate(clockForCampaign(campaign));$('session-time').textContent='Día '+d.day+' · '+String(d.hour).padStart(2,'0')+':'+String(d.minute).padStart(2,'0');$('time-pointer').style.left=d.fraction*100+'%';}
 catch(e){$('session-time').textContent='Reloj no disponible';}
 await renderScene($('scene').value,keepSelected,entering);
 if(warning)status(warning);
 return warning;
}
async function load(id,sceneId,keepSelected,restore=false){
 db??=await openForjaDB();snapshot=await readCandidateProfile(db);
 options($('campaign'),snapshot.profile.campaigns,id||snapshot.profile.activeCampaignId,c=>c.campaignName||c.id);
 if(await selectCampaign($('campaign').value,sceneId,keepSelected,restore))return;
 status('Revisión '+snapshot.revision+' · Atlas privado de DM.');
}
async function locked(fn,projectionOptions={}){
 if(activeTool==='linkedSheetPanel'&&!closingLinkedSheet){status('Cierra la ficha antes de modificar el Atlas.');return false;}if(busy)return;busy=true;projection?.beforeWrite(projectionOptions);$('projectPanel').inert=true;$('playControls').inert=true;$('playPanel').inert=true;$('workspace').inert=true;$('atlasTools').inert=true;document.querySelector('.atlas-topline').inert=true;document.querySelector('.atlas-controlbar-new').inert=true;$('lightingPanel').inert=true;$('fogPanel').inert=true;$('authorPanel').inert=true;$('objectsPanel').inert=true;$('campaign').disabled=true;$('scene').disabled=true;
 try{await fn();return true;}catch(e){console.error('Atlas:',e);projection?.beforeScene();status('Error: '+e.message);return false;}finally{busy=false;$('projectPanel').inert=false;$('playControls').inert=false;$('playPanel').inert=false;$('workspace').inert=false;$('atlasTools').inert=false;document.querySelector('.atlas-topline').inert=false;document.querySelector('.atlas-controlbar-new').inert=false;$('lightingPanel').inert=false;$('fogPanel').inert=false;$('authorPanel').inert=false;$('objectsPanel').inert=false;$('campaign').disabled=!snapshot;$('scene').disabled=!scene;playDesk?.render();battleDesk?.render();missionTracker?.render();projection?.afterWrite();}
}
async function operate(op,{tokenDrop=false}={}){
 if(!scene||busy)return;if(activeTool==='linkedSheetPanel'){status('Cierra la ficha antes de modificar el mapa.');return false;}const id=campaign.id,sid=scene.id,selection=selected;rememberView();
 const ok=await locked(async()=>{const revision=await saveAtlas(db,id,snapshot.revision,{...op,sceneId:sid});await load(id,sid,selection);status('Guardado confirmado · revisión '+revision);},{tokenDrop:tokenDrop&&op.type==='token'});if(!ok){projection?.previewToken(null);dragLight=null;dragToken=null;lightDraft=null;if(lighting)syncAmbientControls();drawMarkers();}return ok;
}
$('campaign').onchange=()=>{if(activeTool==='linkedSheetPanel'){const id=$('campaign').value;$('campaign').value=campaign.id;closeLinkedSheet(()=>{ $('campaign').value=id;$('campaign').onchange();});return;}if(playDesk&&!playDesk.canLeave()){$('campaign').value=campaign.id;return;}playDesk?.pause();rememberView();locked(()=>selectCampaign($('campaign').value));};
$('scene').onchange=()=>navigate($('scene').value);
$('parent').onclick=()=>{if(scene?.parentSceneId)navigate(scene.parentSceneId);};
$('bringPartyHere').onclick=()=>{if(scene)navigate(scene.id);};
$('rememberScene').hidden=!developerAtlas;$('rememberScene').textContent='Establecer escena inicial de partida';$('rememberScene').onclick=()=>operate({type:'navigate'});
$('discover').onclick=()=>{if(scene&&confirm(scene.discovered?'Marcar esta escena como no descubierta?':'Marcar esta escena como descubierta?'))operate({type:'discover',value:!scene.discovered});};
$('unlockScene').onclick=()=>{if(scene&&confirm('Ignorar el requisito propio de esta escena? Los ancestros mantienen sus requisitos.'))operate({type:'unlock',value:true});};
$('restoreScene').onclick=()=>operate({type:'unlock',value:null});
$('undoAtlas').onclick=()=>{playDesk?.pause();if(campaign&&confirm('Deshacer último guardado de Atlas de esta campaña?')){rememberView();locked(async()=>{await undoAtlas(db,campaign.id,snapshot.revision);await load(campaign.id,scene?.id);});}};
$('close').onclick=close;$('open-card').onclick=()=>{const m=[...visible,...tokens].find(x=>x.id===selected)||scene?.markers?.find(x=>x.id===selected);if(m&&(!m.token||m.token.playerId)){openMarkerCard(m);return;}const links=$('cards').querySelectorAll('a');if(links.length===1){links[0].click();return;}$('cards').hidden=!$('cards').hidden;};
$('refresh').onclick=()=>{playDesk?.pause();rememberView();locked(()=>load(campaign?.id,scene?.id,selected));};
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch(e){status('Pantalla completa no disponible: '+e.message);}};
function changeZoom(next){if(busy||stage.hidden)return;const center=centerRatio();zoom=Math.max(.5,Math.min(4,next));resizeMap(false,center);}
$('zoomIn').onclick=()=>changeZoom(zoom+.25);$('zoomOut').onclick=()=>changeZoom(zoom-.25);$('fit').onclick=()=>{zoom=1;resizeMap();};
$('groupMarkers').onchange=()=>{if(!busy){$('cluster-list').replaceChildren();drawMarkers();}};
function editMobileToken(token=null){
 if(!scene||busy)return;
 const d=document.createElement('dialog');d.className='f-panel atlas-edit-dialog party-token-dialog';d.setAttribute('aria-label',token?'Editar ficha móvil':'Nueva ficha móvil');
 const form=document.createElement('form'),h=document.createElement('h2');h.textContent=token?'Editar ficha móvil':'Nueva ficha móvil';form.append(h);
 const addField=(label,input)=>{const l=document.createElement('label');l.textContent=label;l.append(input);form.append(l);return l;};
 const kind=document.createElement('select');kind.add(new Option('Ficha móvil normal','normal'));kind.add(new Option('Jugador sin ficha vinculada','player'));
 const used=new Set((campaign.forjaAtlas?.tokens||[]).filter(t=>t.id!==token?.id&&t.playerId).map(t=>t.playerId));
 const players=campaign.players||[];for(const p of players){const opt=new Option((p.characterName||p.name||'Jugador')+(used.has(p.id)?' · ya tiene ficha móvil':''),'linked:'+p.id);opt.disabled=used.has(p.id);kind.add(opt);}
 if(token?.playerId&&!players.some(p=>p.id===token.playerId))kind.add(new Option('Jugador vinculado no disponible','linked:'+token.playerId));
 kind.value=token?.playerId?'linked:'+token.playerId:isPlayerToken(token)?'player':'normal';addField('Representa a',kind);
 const name=document.createElement('input');name.required=true;name.maxLength=100;name.value=token?.name||'';name.placeholder='Nombre del marcador';addField('Nombre en el mapa',name);
 const color=document.createElement('input');color.type='color';color.value=token?.color||'#668e82';addField('Color',color);
 const follow=document.createElement('input');follow.type='checkbox';follow.checked=token?isFollowingPlayer(token):false;const followLabel=addField('Acompañar al grupo al cambiar de escena',follow);followLabel.className='party-follow-label';
 const help=document.createElement('p');help.className='muted party-follow-hint';form.append(help);
 function selectedPlayer(){return kind.value.startsWith('linked:')?players.find(p=>p.id===kind.value.slice(7)):null;}
 function sync(changed=false){const player=kind.value!=='normal',p=selectedPlayer();followLabel.hidden=!player;if(!player)follow.checked=false;else if(changed)follow.checked=true;if(changed&&p){name.value=(p.characterName||p.name||'Jugador').slice(0,100);}help.textContent=player?(follow.checked?'Esta ficha acompañará al DM al cambiar de escena, tanto en partida como en desarrollador. Sus luces móviles viajarán con ella.':'Esta ficha se queda en su escena hasta que la muevas o actives el seguimiento.'):'Las fichas móviles normales permanecen en la escena donde las colocas.';}
 kind.onchange=()=>sync(true);follow.onchange=()=>sync();sync();
 const actions=document.createElement('div');actions.className='f-row';const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancelar';cancel.onclick=()=>d.close();const save=document.createElement('button');save.type='submit';save.className='f-primary';save.textContent=token?'Guardar ficha móvil':'Colocar en mapa';actions.append(cancel,save);const error=document.createElement('p');error.setAttribute('role','alert');form.append(actions,error);
 form.onsubmit=e=>{e.preventDefault();const p=selectedPlayer(),player=kind.value!=='normal';if(kind.value.startsWith('linked:')&&(!p||used.has(p.id))){error.textContent='Selecciona una ficha de jugador disponible.';return;}if(!name.value.trim()){error.textContent='Introduce el nombre del marcador.';return;}if(player&&follow.checked&&token&&animationFor(scene,{kind:'token',id:token.id})){error.textContent='Quita el recorrido de animación antes de activar el seguimiento entre escenas.';return;}const next={...(token||{id:crypto.randomUUID(),sceneId:scene.id}),name:name.value.trim(),color:color.value,tokenType:player?'player':'normal',playerId:p?.id||null,followScenes:player&&follow.checked};d.close();if(token)operate({type:'token',token:next});else beginPlace({type:'token',token:next},next.name);};
 d.append(form);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
}
$('tokenNew').onclick=()=>editMobileToken();
$('cancelPlace').onclick=cancelPlace;
viewport.onpointerdown=e=>{
 if(busy||stage.hidden||e.button!==0||e.target===viewport)return;
 const dropOnMarker=!!markerMovePreview&&!!e.target.closest('#markers .f-marker');if(e.target.closest('button')&&!dropOnMarker)return;
 if(placing){if(e.target!==img&&e.target!==stage&&!dropOnMarker)return;const position=normalPoint(img.getBoundingClientRect(),e.clientX,e.clientY),op=placing;if(markerMovePreview){e.preventDefault();markerClickBlockedUntil=performance.now()+350;cancelPlace();void operate({...op,position});return;}if(op.type==='animationPath'){appendAnimationPoint(position);return;}if(op.type==='objectPoint'){if(op.kind!=='text'&&!op.a){op.a=position;$('placeHint').textContent='Pulsa el segundo extremo';syncPanelPlacement();return;}const a=op.a||position,object={id:op.id,kind:op.kind,x1:a.x,y1:a.y,x2:position.x,y2:position.y,text:op.label};if(!validObject(object)){status('Forma demasiado pequeña o inválida');return;}cancelPlace();operate({type:'objects',action:'add',object});return;}if(op.type==='createMarker'||op.type==='duplicateMarker'){cancelPlace();const {sceneFile,...draft}=op;createRecord({...draft,position},sceneFile||null);return;}if(op.type==='fogPoint'){if(fogGesture)return;if((scene.fogStrokes||[]).length>=8000){cancelPlace();status('Límite de trazos alcanzado.');return;}const r=img.getBoundingClientRect();fogGesture={pointerId:e.pointerId,mode:op.mode,radius:op.radius,points:[position],width:r.width,height:r.height,limit:8000-(scene.fogStrokes||[]).length};viewport.setPointerCapture(e.pointerId);queueFogPaint();return;}if(op.type==='fogZonePoint'){if(!op.a){op.a=position;$('placeHint').textContent='Pulsa el segundo extremo de la zona';syncPanelPlacement();return;}cancelPlace();operate({type:'fog',action:'zone',id:op.id,name:op.name,a:op.a,b:position});return;}if(op.type==='lightPoint'||op.type==='lightResize'){
  if(lightGesture)return;const origin=op.type==='lightResize'?op.center:position;lightGesture={pointerId:e.pointerId,x:e.clientX,y:e.clientY,origin,light:op.light,resize:op.type==='lightResize',moved:false};viewport.setPointerCapture(e.pointerId);updateLightGesture(e);return;
 }if(op.type==='wallPoint'){if(!op.a){op.a=position;$('placeHint').textContent='Pulsa el segundo extremo del obstáculo';drawLightingHandles();return;}if(Math.hypot(position.x-op.a.x,position.y-op.a.y)<.001){status('Selecciona otro extremo del obstáculo.');return;}cancelPlace();changeLighting(d=>d.walls.push({...op.wall,a:op.a,b:position}));return;}if(op.type==='token')operate({...op,token:{...op.token,...position}});else operate({...op,position});return;}
 pan={id:e.pointerId,x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};viewport.setPointerCapture(e.pointerId);viewport.dataset.pan='true';
};
function extendFog(e){const g=fogGesture;if(!g||g.pointerId!==e.pointerId)return false;try{const p=normalPoint(img.getBoundingClientRect(),e.clientX,e.clientY);g.points.push(...fogSegment(g.points.at(-1),p,g.radius,g.width,g.height,g.limit-g.points.length));queueFogPaint();return true;}catch(err){cancelPlace();status(err.message);return false;}}
function updateLightGesture(e){
 const g=lightGesture;if(!g||g.pointerId!==e.pointerId)return;
 const rect=img.getBoundingClientRect();g.moved=g.moved||Math.hypot(e.clientX-g.x,e.clientY-g.y)>=5;
 const radius=g.resize||g.moved?radiusFromPointer(rect,g.origin,e.clientX,e.clientY):g.light.radius;
 lightPlacementPreview={...g.light,tokenId:null,...g.origin,radius};drawLightPlacementGuide();queueFogPaint();
 $('placeHint').textContent='Radio '+(Math.round(radius*1000)/10)+'% · alcance total '+(Math.round(lightReach(lightPlacementPreview)*1000)/10)+'% · suelta para guardar';
}
viewport.onpointermove=e=>{if(updateMarkerMovePreview(e))return;if(lightGesture?.pointerId===e.pointerId){updateLightGesture(e);return;}if((placing?.type==='lightPoint'||placing?.type==='lightResize')&&!busy){const rect=img.getBoundingClientRect();if(e.clientX>=rect.left&&e.clientX<=rect.right&&e.clientY>=rect.top&&e.clientY<=rect.bottom){const origin=placing.type==='lightResize'?placing.center:normalPoint(rect,e.clientX,e.clientY);lightPlacementPreview={...placing.light,tokenId:null,...origin,...(placing.type==='lightResize'?{radius:radiusFromPointer(rect,origin,e.clientX,e.clientY)}:null)};drawLightPlacementGuide();queueFogPaint();}else if(lightPlacementPreview){lightPlacementPreview=null;drawLightPlacementGuide();queueFogPaint();}return;}if(fogGesture?.pointerId===e.pointerId){extendFog(e);return;}if(pan?.id===e.pointerId){viewport.scrollLeft=pan.left-(e.clientX-pan.x);viewport.scrollTop=pan.top-(e.clientY-pan.y);}};
viewport.addEventListener('pointerleave',()=>{if(!lightGesture&&lightPlacementPreview){lightPlacementPreview=null;drawLightPlacementGuide();queueFogPaint();}});
function endPan(e){if(pan?.id===e.pointerId){pan=null;viewport.dataset.pan='false';rememberView();}}
viewport.onpointerup=e=>{
 if(lightGesture?.pointerId===e.pointerId){updateLightGesture(e);const g=lightGesture,edited={...g.light,radius:lightPlacementPreview.radius,...(!g.resize?g.origin:null)};cancelPlace();changeLighting(d=>{const index=d.lights.findIndex(l=>l.id===edited.id);if(g.resize){if(index>=0)d.lights[index]={...d.lights[index],radius:edited.radius};}else{d.enabled=true;d.lights=d.lights.filter(l=>l.id!==edited.id);d.lights.push(edited);}});return;}
 if(fogGesture?.pointerId===e.pointerId){if(!extendFog(e))return;const g=fogGesture;cancelPlace();operate({type:'fog',action:'brush',points:g.points,mode:g.mode,radius:g.radius});return;}endPan(e);
};
viewport.onpointercancel=e=>{if(fogGesture?.pointerId===e.pointerId||lightGesture?.pointerId===e.pointerId)cancelPlace();endPan(e);};
viewport.onlostpointercapture=e=>{if(fogGesture?.pointerId===e.pointerId||lightGesture?.pointerId===e.pointerId)cancelPlace();endPan(e);};
window.addEventListener('keydown',e=>{if(e.key==='Escape'){clearMarkerClick();const moving=!!markerMovePreview;cancelPlace();if(moving)drawMarkers();}});
let lastWidth=0,lastHeight=0;
new ResizeObserver(()=>{if(viewport.clientWidth===lastWidth&&viewport.clientHeight===lastHeight)return;lastWidth=viewport.clientWidth;lastHeight=viewport.clientHeight;if(!stage.hidden)resizeMap(true);}).observe(viewport);
window.addEventListener('pagehide',()=>{rememberView();release();portraitCache.clear();});
window.addEventListener('pageshow',e=>{if(e.persisted)locked(()=>load(campaign?.id,scene?.id));});

let inspectorLastTab='General',inspectorMarkerKey='';
function markerEditForm(host,m){
 const key=JSON.stringify([campaign.id,scene.id,m.id]);if(key!==inspectorMarkerKey){inspectorMarkerKey=key;inspectorLastTab='General';}
 const form=document.createElement('form');form.className='atlas-inspector-form';host.append(form);
 const tabs=document.createElement('div');tabs.className='atlas-inspector-tabs';tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Propiedades del marcador');form.append(tabs);
 const general=document.createElement('section'),links=document.createElement('section');general.className=links.className='atlas-inspector-fields';form.append(general,links);
 const tabButtons=[['General',general],['Vínculos',links]].map(([label,pane])=>{const b=button(tabs,label,()=>showPane(pane));return [b,pane];});
 function showPane(pane){for(const [b,p] of tabButtons){p.hidden=p!==pane;b.setAttribute('aria-pressed',String(p===pane));if(p===pane)inspectorLastTab=b.textContent;}}showPane(inspectorLastTab==='Vínculos'?links:general);
 let pane=general;
 const fields=[];
 function selectField(key,label,rows,fallback=''){
  const wrap=document.createElement('label'),input=document.createElement('select'),initial=String(m[key]??fallback);
  wrap.textContent=label;
  if(!rows.some(r=>r[0]===initial))rows.unshift([initial,'Actual: '+(initial||'sin valor')]);
  for(const [v,t] of rows)input.add(new Option(t,v));input.value=initial;wrap.append(input);pane.append(wrap);fields.push({key,input,initial});return input;
 }
 function textField(key,label,max,required=false){const wrap=document.createElement('label'),input=document.createElement('input'),initial=String(m[key]??'');wrap.textContent=label;input.type='text';input.value=initial;input.maxLength=max;input.required=required;wrap.append(input);pane.append(wrap);fields.push({key,input,initial});}
 textField('name','Nombre',100,true);textField('alias','Alias (opcional)',60);
 const categoryInput=selectField('category','Categoría',Object.entries(MARKER_TYPES).map(([v,i])=>[v,i+' '+(markerLabels[v]||v)]),'poi');
 const noteLabel=document.createElement('label'),noteInput=document.createElement('textarea');
 noteLabel.textContent='Texto de la nota · Solo DM';noteInput.rows=5;noteInput.maxLength=4000;noteInput.value=m.noteText||'';
 noteLabel.append(noteInput);pane.append(noteLabel);
 const syncNote=()=>{noteLabel.hidden=categoryInput.value!=='note';};
 categoryInput.onchange=syncNote;syncNote();
 const visibility=selectField('visibility','Visibilidad en proyección',[['dm','Solo DM'],['visible','Visible'],['lit','Visible con luz']],'dm');
 const visibilityWrap=visibility.parentElement;visibilityWrap.className='atlas-inspector-visibility';visibility.hidden=true;
 const modes=document.createElement('div');modes.className='atlas-inspector-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','Visibilidad en proyección');visibilityWrap.after(modes);
 const hint=document.createElement('small');hint.className='atlas-inspector-hint';modes.after(hint);
 const modeButtons=markerVisibilityOptions.map(([value,label,symbol])=>{const b=button(modes,symbol+' '+label,()=>{visibility.value=value;visibility.dispatchEvent(new Event('change',{bubbles:true}));paintModes();});b.dataset.mode=value;return b;});
 function paintModes(){const value=visibility.value==='discovered'?'visible':visibility.value;for(const b of modeButtons)b.setAttribute('aria-pressed',String(b.dataset.mode===value));hint.textContent=value==='dm'?'Solo visible para el DM.':value==='lit'?'Con más del 40 % de oscuridad, necesita iluminación.':'Visible para jugadores en zonas reveladas.';}paintModes();
 selectField('disposition','Actitud',[['neutral','Neutral'],['ally','Aliado'],['enemy','Enemigo']],'neutral');
 const wrap=document.createElement('label'),size=document.createElement('input');wrap.textContent='Tamaño del símbolo';size.type='range';size.min='.25';size.max='8';size.step='.25';size.value=String(m.mapSize??1);const sizeDisplay=document.createElement('output');sizeDisplay.textContent=size.value+'×';let sizeChanged=false;size.oninput=()=>{sizeChanged=true;sizeDisplay.textContent=size.value+'×';};wrap.append(size,sizeDisplay);pane.append(wrap);
 pane=links;
 const targetField=selectField('targetSceneId','Escena destino',[['','Sin destino'],...(campaign.atlas?.scenes||[]).map(s=>[s.id,s.name||s.id])]);bindTreePicker(targetField,sceneNodes(campaign),{title:'Elegir escena de destino'});
 const requirementField=selectField('unlockEventId','Requisito de historia',[['','Sin requisito'],...(campaign.history?.events||[]).map(e=>[e.id,e.title||e.id])]);bindTreePicker(requirementField,historyNodes(campaign),{title:'Elegir suceso de Historia'});
 const sheetWrap=document.createElement('label'),sheet=document.createElement('select');sheetWrap.textContent='Ficha principal';
 const encode=(mode,id)=>JSON.stringify([mode,id]);
 const sheetInitial=encode(m.sheetMode|| (m.internalSheetId?'internal':m.primaryEntryId?'notebook':''),m.sheetMode==='internal'||!m.sheetMode&&m.internalSheetId?m.internalSheetId||'':m.primaryEntryId||'');
 const sheetRows=[[encode('',''),'Sin ficha principal'],...(campaign.entries||[]).map(e=>[encode('notebook',e.id),'Cuaderno · '+(e.name||e.id)]),...(campaign.atlas?.markerSheets||[]).map(e=>[encode('internal',e.id),'Ficha interna · '+(e.name||e.id)])];
 if(!sheetRows.some(r=>r[0]===sheetInitial))sheetRows.unshift([sheetInitial,'Referencia anterior (conservar)']);
 for(const [v,t] of sheetRows)sheet.add(new Option(t,v));sheet.value=sheetInitial;sheetWrap.append(sheet);pane.append(sheetWrap);bindTreePicker(sheet,[group('Cuaderno',notebookNodes(campaign,e=>encode('notebook',e.id))),group('Fichas internas',(campaign.atlas?.markerSheets||[]).map(e=>leaf(encode('internal',e.id),e.name||e.id)))],{title:'Elegir ficha principal'});
 const worldWrap=document.createElement('label'),world=document.createElement('select');worldWrap.textContent='Referencia de Mundo';world.setAttribute('aria-label','Referencia de Mundo');
 const worldInitial=encode(m.worldRefType||'',m.worldRefId||''),worldRows=[[encode('',''),'Sin referencia de Mundo']];
 for(const [type,kind] of Object.entries(WORLD_LINK_KINDS)){
  const label={character:'PNJ',creature:'Bestiario',organisation:'Organización'}[type];
  for(const e of campaign.world?.[kind]||[])worldRows.push([encode(type,e.id),label+' · '+(e.name||e.id)]);
 }
 if(!worldRows.some(r=>r[0]===worldInitial))worldRows.unshift([worldInitial,'Referencia anterior (conservar)']);
 for(const [v,t] of worldRows)world.add(new Option(t,v));world.value=worldInitial;worldWrap.append(world);pane.append(worldWrap);bindTreePicker(world,worldNodes(campaign),{title:'Elegir referencia de Mundo'});

 const relatedWrap=document.createElement('label'),related=document.createElement('select');relatedWrap.textContent='Fichas relacionadas (selección múltiple)';related.multiple=true;related.size=5;
 const priorRelated=Array.isArray(m.relatedEntryIds)?m.relatedEntryIds:[],relatedRows=(campaign.entries||[]).map(e=>[e.id,e.name||e.id]);
 for(const id of priorRelated)if(typeof id==='string'&&id&&!relatedRows.some(r=>r[0]===id))relatedRows.push([id,'Referencia anterior · '+id]);
 for(const [v,t] of relatedRows){const option=new Option(t,v);option.selected=priorRelated.includes(v);related.add(option);}
 relatedWrap.append(related);pane.append(relatedWrap);
 const relatedSelection=()=>[...related.selectedOptions].map(o=>o.value),relatedInitial=JSON.stringify(relatedSelection());
 if(m.relatedEntryIds!=null&&(!Array.isArray(m.relatedEntryIds)||priorRelated.some(id=>typeof id!=='string'||!id)))related.disabled=true;
 bindTreePicker(related,notebookNodes(campaign),{title:'Elegir fichas relacionadas',placeholder:'Ninguna ficha relacionada'});
 text(pane,'Los vínculos no modifican ni eliminan las fichas originales.');

 const save=document.createElement('button');save.className='f-primary atlas-inspector-save';save.textContent='Guardar cambios';save.type='submit';form.append(save);
 form.noValidate=true;form.onsubmit=e=>{e.preventDefault();if(!fields.find(f=>f.key==='name').input.value.trim()){showPane(general);fields.find(f=>f.key==='name').input.focus();status('Introduce un nombre para el marcador.');return;}const patch={};if(categoryInput.value==='note'){
 if(!noteInput.value.trim()){showPane(general);noteInput.focus();status('Escribe la nota.');return;}
 if(noteInput.value!==m.noteText)patch.noteText=noteInput.value;
 }for(const f of fields)if(f.input.value!==f.initial)patch[f.key]=f.input.value;if(sizeChanged)patch.mapSize=size.valueAsNumber;if(sheet.value!==sheetInitial){const [mode,id]=JSON.parse(sheet.value);patch.sheetLink={mode,id};}if(!related.disabled&&JSON.stringify(relatedSelection())!==relatedInitial)patch.relatedEntryIds=relatedSelection();if(world.value!==worldInitial){const [type,id]=JSON.parse(world.value);const resetOverrides=hasLocalCreatureData(m);if(resetOverrides&&!confirm('¿Cambiar referencia de Mundo y reiniciar los datos locales de la criatura? Puedes deshacer este guardado.'))return;patch.worldLink={type,id,resetOverrides};}if(Object.keys(patch).length)operate({type:'editMarker',markerId:m.id,patch});};
}
const markerLabels={note:'Nota',world:'Mundo',city:'Ciudad',shop:'Tienda',tavern:'Taberna',castle:'Castillo',tower:'Torre',ruins:'Ruinas',dungeon:'Mazmorra',road:'Camino',port:'Puerto',temple:'Templo',camp:'Campamento',treasure:'Tesoro',danger:'Peligro',combat:'Combate',creature:'Criatura',npc:'PNJ',merchant:'Comerciante',secret:'Secreto',mission:'Misión',chest:'Cofre',portal:'Acceso a escena',poi:'Punto de interés',place:'Lugar'};
let markerCreateMode='source',markerDraftCampaign='';
function markerSource(){
 const [kind,id]=JSON.parse($('newMarkerSource').value||noRef);
 const row=kind==='entry'?(campaign?.entries||[]).find(e=>e.id===id):(campaign?.world?.[WORLD_LINK_KINDS[kind]]||[]).find(e=>e.id===id);
 return {kind,id,row};
}
function sourceCategory(src){
 if(src.kind==='creature')return 'creature';if(src.kind==='character')return 'npc';if(src.kind==='organisation')return 'place';
 const e=src.row;if(e?.oracleEncounter?.version===1){const category={npc:'npc',mission:'mission',location:'place',organisation:'place',relic:'treasure'}[e.oracleEncounter.type]||'poi';if(Object.hasOwn(MARKER_TYPES,category))return category;}if(e?.subtype&&Object.hasOwn(MARKER_TYPES,e.subtype))return e.subtype;
 return e?.type==='creatures'?'creature':e?.type==='locations'?'place':e?.type==='missions'?'mission':'poi';
}
function syncMarkerDraft(resetCategory=false){
 const mode=markerCreateMode,source=markerSource(),destination=(campaign?.atlas?.scenes||[]).find(s=>s.id===$('newMarkerTarget').value),linked=mode==='source'?source.row:mode==='portal'?destination:null;
 for(const b of document.querySelectorAll('[data-create-marker-mode]'))b.setAttribute('aria-pressed',String(b.dataset.createMarkerMode===mode));
 $('markerBook').hidden=$('markerSourceRow').hidden=mode!=='source';$('markerNoteDraft').hidden=mode!=='note';$('markerAdvanced').hidden=mode==='note';
 $('atlasNoteBody').required=mode==='note';
 $('markerTargetRow').hidden=mode==='source'||mode==='note';$('markerTargetLabel').textContent=mode==='portal'?'Escena de destino':'Escena vinculada (opcional)';
 $('markerEntryRow').hidden=mode==='portal'||mode==='source'&&source.kind==='entry';
 $('newMarkerName').required=false;$('newMarkerName').placeholder=linked?(linked.name||linked.title||'Nombre de la ficha'):'Nombre del marcador';
 $('markerNameLabel').textContent=mode==='custom'?'Nombre':'Nombre personalizado (opcional)';
 if(resetCategory)$('newMarkerCategory').value=mode==='portal'?'portal':mode==='source'?sourceCategory(source):'poi';
 $('markerCreatePlace').disabled=mode==='source'&&!source.row||mode==='portal'&&!destination;
 $('markerCreatePlace').textContent=mode==='note'?'⌖ Colocar nota':linked?'⌖ Colocar '+String(linked.name||linked.title||'marcador').slice(0,55):'⌖ Colocar en mapa';
}
function setMarkerCreateMode(mode){if(markerCreateMode===mode)return;markerCreateMode=mode;if(mode==='note')$('newMarkerVisibility').value='dm';$('newMarkerName').value='';$('newMarkerEntry').value='';$('newMarkerEntry').dispatchEvent(new Event('change'));$('newMarkerTarget').value='';$('newMarkerTarget').dispatchEvent(new Event('change'));$('markerAdvanced').open=mode==='custom';syncMarkerDraft(true);}
for(const b of document.querySelectorAll('[data-create-marker-mode]'))b.onclick=()=>setMarkerCreateMode(b.dataset.createMarkerMode);
async function chooseMarkerBook(closePicker){
 if(!campaign||!scene||busy||placing)return;
 const cid=campaign.id,sid=scene.id,select=$('newMarkerSource');
 try{
  const {openAtlasBook}=await import('./atlas-book.mjs');
  if(campaign.id!==cid||scene.id!==sid||busy||placing)return;
  openAtlasBook(campaign,db,select.value,value=>{
   if(campaign.id!==cid||scene.id!==sid||busy||placing||![...select.options].some(o=>o.value===value)){
    status('La ficha o el mapa han cambiado. Vuelve a abrir el tomo.');return;
   }
   closePicker?.();
   setMarkerCreateMode('source');
   select.value=value;
   select.dispatchEvent(new Event('change',{bubbles:true}));
   $('markerCreate').requestSubmit();
  });
 }catch(error){status('No se pudo abrir el tomo: '+error.message)}
}
$('markerBook').onclick=()=>chooseMarkerBook();
$('newMarkerSource').onchange=()=>{$('newMarkerName').value='';syncMarkerDraft(true);};
$('newMarkerTarget').onchange=()=>{if(markerCreateMode==='portal')$('newMarkerName').value='';syncMarkerDraft(markerCreateMode==='portal');};
function loadAuthor(){
 if(!campaign)return;
 $('authorCurrentTitle').textContent=scene?.name||'Sin escena';$('authorCurrentPath').textContent=scene?scenePath(campaign,scene.id).slice(0,-1).map(s=>s.name||s.id).join(' › ')||'Raíz':'';
 $('authorMapTitle').textContent=scene?.imageId?(scene.imageName||scene.name||'Imagen de escena'):'Sin imagen';$('authorMapMeta').textContent=scene?.imageId&&scene.imageWidth&&scene.imageHeight?scene.imageWidth+' × '+scene.imageHeight+' px':scene?.sourceType==='dungeon'||scene?.mapProject?'Proyecto de mazmorra':'';
 const scenes=campaign.atlas?.scenes||[],empty={id:'',name:'Sin vínculo'},sameCampaign=markerDraftCampaign===campaign.id;markerDraftCampaign=campaign.id;
 const previousSource=sameCampaign?$('newMarkerSource').value:noRef;
 const sources=sourceNodes(campaign);options($('newMarkerSource'),[{id:noRef,name:'Elegir ficha existente…'},...flattenNodes(sources).map(n=>({id:n.value,name:n.label}))],previousSource,n=>n.name);if(!$('newMarkerSource').value)$('newMarkerSource').value=noRef;
 options($('newSceneParent'),[{id:'',name:'Raíz'},...scenes],scene?.id||'',s=>s.name||s.id);
 options($('newMarkerTarget'),[empty,...scenes.filter(s=>s.id!==scene?.id)],'',s=>s.name||s.id);
 options($('newMarkerEntry'),[empty,...(campaign.entries||[])],'',s=>s.name||s.id);
 const parents=[{id:'',name:'Raíz'},...scenes.filter(s=>scene&&canReparentScene(campaign,scene.id,s.id))];
 const parentId=scene?.parentSceneId||'',eventId=scene?.unlockEventId||'';
 if(!parents.some(p=>p.id===parentId))parents.push({id:parentId,name:'Referencia anterior · '+parentId});
 const events=[{id:'',name:'Sin requisito'},...(campaign.history?.events||[]).map(e=>({id:e.id,name:e.title||e.id}))];
 if(!events.some(e=>e.id===eventId))events.push({id:eventId,name:'Referencia anterior · '+eventId});
 options($('editSceneParent'),parents,parentId,s=>s.name||s.id);options($('editSceneRequirement'),events,eventId,e=>e.name||e.id);
 $('editSceneParent').disabled=!scene;$('editSceneRequirement').disabled=!scene;$('sceneSettings').inert=!scene;
 $('sceneEntityLink').hidden=!scene;if(scene)$('sceneEntityLink').href='./forja-entities.html?'+new URLSearchParams({campaign:campaign.id,entity:entityKey({campaignId:campaign.id,kind:'scenes',owner:'',id:scene.id}),...(developerAtlas?{}:{mode:'partida',scene:scene.id})});
 $('mapReplace').inert=!scene||scene.sourceType==='dungeon'||!!scene.mapProject;$('markerCreate').inert=!scene;$('renameScene').disabled=!scene;$('openDungeon').disabled=!scene||(!scene.mapProject&&scene.sourceType!=='dungeon'&&!!scene.imageId)||!!scene.rotationQuarterTurns;$('duplicateScene').disabled=!scene||scene.sourceType==='dungeon'||!!scene.mapProject;
 for(const id of ['newSceneParent','newMarkerTarget','newMarkerEntry','newMarkerSource'])$(id).disabled=false;
 bindTreePicker($('newSceneParent'),sceneNodes(campaign),{title:'Elegir escena superior'});bindTreePicker($('editSceneParent'),sceneNodes(campaign),{title:'Mover escena dentro del árbol'});bindTreePicker($('editSceneRequirement'),historyNodes(campaign),{title:'Elegir requisito de Historia'});
 bindTreePicker($('newMarkerTarget'),sceneNodes(campaign),{title:'Elegir escena de destino',newScene:createPortalScene});bindTreePicker($('newMarkerEntry'),notebookNodes(campaign),{title:'Elegir ficha del Cuaderno'});bindTreePicker($('newMarkerSource'),sources,{title:'Elegir ficha existente',openBook:chooseMarkerBook});if(!sameCampaign){$('newMarkerName').value='';$('atlasNoteBody').value='';$('atlasNoteTitle').value='';}syncMarkerDraft(true);
}
function createPortalScene(){
 if(!scene||busy)return;
 const sid=scene.id,cid=campaign.id,dialog=document.createElement('dialog');
 dialog.className='atlas-tree-picker';dialog.setAttribute('aria-label','Nueva escena vinculada');
 const form=$('sceneCreate').cloneNode(true),heading=document.createElement('h2'),cancel=document.createElement('button');
 const name=form.querySelector('#newSceneName'),parent=form.querySelector('#newSceneParent'),file=form.querySelector('#newSceneFile');
 for(const n of [form,...form.querySelectorAll('[id]')])n.removeAttribute('id');
 form.querySelector('.atlas-picker-trigger')?.remove();
 name.value='';file.value='';parent.value=sid;
 bindTreePicker(parent,sceneNodes(campaign),{title:'Elegir escena superior'});
 heading.textContent='Nueva escena vinculada';
 form.querySelector('button.f-primary').textContent='Continuar y colocar acceso';
 form.querySelector('p').textContent='Al colocar el marcador se guardarán la escena y los dos accesos. La nueva escena empezará cubierta por niebla.';
 cancel.type='button';cancel.textContent='Cancelar';cancel.onclick=()=>dialog.close();
 dialog.append(heading,form,cancel);document.body.append(dialog);
 dialog.onclose=()=>dialog.remove();dialog.onkeydown=e=>e.stopPropagation();
 form.onsubmit=e=>{
  e.preventDefault();
  if(!name.value.trim()){name.focus();return}
  if(busy||sid!==scene?.id||cid!==campaign.id)return;
  const newScene={id:crypto.randomUUID(),name:name.value.trim(),parentId:parent.value};
  const markerName=$('newMarkerName').value.trim()||newScene.name;
  const op={type:'createMarker',id:crypto.randomUUID(),sceneId:sid,targetSceneId:newScene.id,newScene,
   sceneFile:file.files[0]||null,name:markerName,category:$('newMarkerCategory').value,
   visibility:$('newMarkerVisibility').value,entryId:markerCreateMode==='portal'?'':$('newMarkerEntry').value};
  dialog.close();beginPlace(op,markerName+' · crear escena y regreso');
 };
 dialog.showModal();name.focus();
}
async function createRecord(op,file=null){
 if(!campaign||busy)return;playDesk?.pause();const id=campaign.id,sid=scene?.id;rememberView();
 await locked(async()=>{
  const result=await createAtlasRecord(db,id,snapshot.revision,op,file);
  await load(id,result.ref.kind==='scenes'?result.ref.id:sid,result.ref.kind==='markers'?result.ref.id:result.ref.kind==='markerSheets'?op.markerId:null);
  if(op.category==='note'){$('atlasNoteBody').value='';$('atlasNoteTitle').value='';}
  $('newSceneName').value='';$('newSceneFile').value='';$('newMarkerName').value='';if(result.ref.kind==='scenes')$('newScenePanel').open=false;
  status(result.ref.returnId?'Accesos de ida y vuelta creados':op.targetSceneId?'Acceso creado · Ya había una vuelta':'Guardado confirmado · revisión '+result.revision);
 });
}
$('authorToggle').onclick=()=>toggleTool('authorPanel','scene');

const markerCategoryGroups={'Lugares y rutas':['world','city','shop','tavern','castle','tower','ruins','dungeon','road','port','temple','camp','portal','place'],'Criaturas y encuentros':['creature','npc','merchant','danger','combat'],'Misiones y hallazgos':['mission','treasure','chest','secret','poi']};
for(const [label,ids] of Object.entries(markerCategoryGroups)){const group=document.createElement('optgroup');group.label=label;for(const id of ids)if(MARKER_TYPES[id])group.append(new Option(MARKER_TYPES[id]+' '+markerLabels[id],id));$('newMarkerCategory').append(group);}
$('newMarkerCategory').value='poi';
$('sceneCreate').onsubmit=e=>{e.preventDefault();if(!campaign||busy)return;createRecord({type:'createScene',id:crypto.randomUUID(),name:$('newSceneName').value,parentId:$('newSceneParent').value},$('newSceneFile').files[0]||null);};
$('mapReplace').onsubmit=e=>{
 e.preventDefault();if(!scene||busy)return;const file=$('replacementFile').files[0];if(!file)return;
 lightDialog('Sustituir mapa',[],()=>{
  playDesk?.pause();projection?.beforeScene();const id=campaign.id,sid=scene.id,selection=selected;rememberView();
  locked(async()=>{const revision=await replaceAtlasImage(db,id,snapshot.revision,sid,file);await load(id,sid,selection);$('replacementFile').value='';status('Guardado confirmado · revisión '+revision);});
 },{description:'Se conservan las posiciones y la niebla. Comprueba que la nueva imagen corresponde a la misma orientación y distribución.',saveLabel:'Asignar imagen'});
};
$('duplicateScene').onclick=()=>{
 if(!scene||busy)return;const sourceId=scene.id;
 lightDialog('Duplicar escena',[{key:'name',label:'Nombre de la copia',value:((scene.name||'Escena')+' (copia)').slice(0,100),maxlength:100},{key:'copyMarkers',label:'Copiar marcadores y fichas vinculadas',type:'checkbox',value:true}],({name,copyMarkers})=>{
  if(scene?.id!==sourceId)return;
  createRecord({type:'duplicateScene',id:crypto.randomUUID(),sourceId,name:name.trim(),copyMarkers,markerIds:copyMarkers?(scene.markers||[]).map(()=>crypto.randomUUID()):[]});
 },{description:'Se reutiliza la imagen. No se copian luces, dibujos, combate ni niebla explorada.',saveLabel:'Duplicar escena'});
};
$('openDungeon').onclick=()=>{if(!scene||busy)return;if(!playDesk?.canLeave())return;playDesk?.pause();projection?.beforeScene();location.assign('./forja-dungeon.html?'+new URLSearchParams({campaign:campaign.id,scene:scene.id,mode:developerAtlas?'desarrollador':'partida'}));};
$('sceneSettings').onsubmit=e=>{
 e.preventDefault();if(!scene||busy)return;
 const patch={};if($('editSceneParent').value!==(scene.parentSceneId||''))patch.parentSceneId=$('editSceneParent').value;
 if($('editSceneRequirement').value!==(scene.unlockEventId||''))patch.unlockEventId=$('editSceneRequirement').value;
 if(!Object.keys(patch).length)return;
 lightDialog('Guardar organización',[],()=>operate({type:'editScene',patch}),{description:'Puede cambiar el acceso a la escena y a sus descendientes. No se modificarán sus mapas ni su descubrimiento.',saveLabel:'Guardar cambios'});
};
$('renameScene').onclick=()=>{if(!scene||busy)return;lightDialog('Renombrar escena',[{key:'name',label:'Nombre',value:scene.name||'',maxlength:100}],({name})=>operate({type:'renameScene',name:name.trim()}),{saveLabel:'Guardar nombre'});};
$('markerCreate').onsubmit=e=>{e.preventDefault();if(!scene||busy)return;
 if(markerCreateMode==='note'){
  const noteText=$('atlasNoteBody').value.trim();
  if(!noteText){$('atlasNoteBody').focus();status('Escribe una nota antes de colocarla.');return;}
  const name=$('atlasNoteTitle').value.trim()||'Nota';
  beginPlace({type:'createMarker',id:crypto.randomUUID(),sceneId:scene.id,name,category:'note',noteText,visibility:$('newMarkerVisibility').value},name);return;
 }
 const mode=markerCreateMode,src=markerSource(),targetId=mode==='source'?'':$('newMarkerTarget').value;if(mode==='source'&&!src.row||mode==='portal'&&!targetId)return;
 const entryId=mode==='source'&&src.kind==='entry'?src.id:mode==='portal'?'':$('newMarkerEntry').value,worldType=mode==='source'&&src.kind!=='entry'?src.kind:'',worldId=worldType?src.id:'',dest=(campaign.atlas?.scenes||[]).find(s=>s.id===targetId);
 const markerName=$('newMarkerName').value.trim()||String((mode==='source'?src.row?.name||src.row?.title:mode==='portal'?dest?.name:'')||'').slice(0,100);
 if(!markerName){$('markerAdvanced').open=true;$('newMarkerName').focus();status('Introduce el nombre del marcador.');return;}
 beginPlace({type:'createMarker',id:crypto.randomUUID(),sceneId:scene.id,name:markerName,category:$('newMarkerCategory').value,visibility:$('newMarkerVisibility').value,targetSceneId:targetId,entryId,worldRefType:worldType,worldRefId:worldId},markerName);
};
function fogSavedOpacity(){return Math.round((Number.isFinite(scene?.fogOpacity)?Math.max(0,Math.min(1,scene.fogOpacity)):.45)*100);}
function updateFogRadius(){
 const radius=Number($('fogRadius').value);$('fogRadiusValue').textContent=radius+'%';
 for(const b of document.querySelectorAll('[data-fog-radius]'))b.setAttribute('aria-pressed',String(Number(b.dataset.fogRadius)===radius));
 if(placing?.type==='fogPoint'&&!fogGesture)placing.radius=radius/100;
}
function updateFogOpacity(){
 $('fogOpacityValue').textContent=$('fogOpacity').value+'%';$('fogOpacitySave').disabled=!scene||Number($('fogOpacity').value)===fogSavedOpacity();
}
function loadFog(){
 const host=$('fogZones');host.replaceChildren();
 for(const id of ['fogReveal','fogHide','fogRadius','fogOpacity','fogZone','fogAll','fogReset'])$(id).disabled=false;
 $('fogOpacity').value=fogSavedOpacity();updateFogOpacity();updateFogRadius();
 const base=scene.fogBase==='revealed',zones=scene.fogZones||[];
 $('fogStatus').textContent=base?'Base revelada':'Base cubierta';$('fogStatus').dataset.revealed=String(base);
 $('fogStats').textContent=(scene.fogStrokes||[]).length+' trazos · '+zones.length+' zonas';$('fogZoneCount').textContent=zones.length;
 for(const z of zones){
  const row=document.createElement('article');row.className='atlas-list-row';atlasListHeader(row,'▭',z.name||'Zona',z.revealed?'Revelada':'Cubierta',!!z.revealed);
  const actions=document.createElement('div');actions.className='atlas-list-actions';row.append(actions);
  button(actions,z.revealed?'Cubrir':'Revelar',()=>operate({type:'fog',action:'toggleZone',id:z.id,revealed:!z.revealed}));
  button(actions,'Eliminar',()=>lightDialog('Eliminar zona',[],()=>operate({type:'fog',action:'removeZone',id:z.id}),{description:'Se eliminará esta zona de niebla.',saveLabel:'Eliminar',danger:true})).className='atlas-danger-action';host.append(row);
 }
}
$('fogToggle').onclick=()=>toggleTool('fogPanel');
$('fogShow').onchange=paintLight;
$('fogRadius').oninput=updateFogRadius;
for(const b of document.querySelectorAll('[data-fog-radius]'))b.onclick=()=>{if(!scene||busy)return;$('fogRadius').value=b.dataset.fogRadius;updateFogRadius();};
$('fogOpacity').oninput=()=>{updateFogOpacity();paintLight();};
$('fogOpacitySave').onclick=()=>{if(!scene||busy)return;const value=$('fogOpacity').valueAsNumber/100;if(!Number.isFinite(value)||value<0||value>1){status('Opacidad inválida');return;}operate({type:'fog',action:'opacity',value});};
for(const [id,mode] of [['fogReveal','reveal'],['fogHide','hide']])$(id).onclick=()=>{if(!scene||busy)return;const radius=Number($('fogRadius').value)/100;if(!Number.isFinite(radius)||radius<.005||radius>1){status('Radio de niebla inválido');return;}$('fogShow').checked=true;beginPlace({type:'fogPoint',mode,radius},mode==='reveal'?'arrastra para revelar':'arrastra para cubrir');paintLight();};
$('fogZone').onclick=()=>{if(!scene||busy)return;lightDialog('Nueva zona de niebla',[{key:'name',label:'Nombre',value:'Zona '+((scene.fogZones||[]).length+1),maxlength:100}],({name})=>{ $('fogShow').checked=true;beginPlace({type:'fogZonePoint',id:crypto.randomUUID(),name:name.trim()},'primer extremo de la zona');paintLight();},{saveLabel:'Dibujar zona'});};
for(const [id,base] of [['fogAll','revealed'],['fogReset','covered']])$(id).onclick=()=>{if(!scene||busy)return;lightDialog(base==='revealed'?'Revelar todo el mapa':'Cubrir todo el mapa',[],()=>operate({type:'fog',action:'reset',base}),{description:'Se eliminarán los trazos y cambiará el estado de todas las zonas. Puedes deshacer el último guardado.',saveLabel:base==='revealed'?'Revelar mapa':'Cubrir mapa',danger:base==='covered'});};
function changeLighting(fn){if(!lighting||busy)return;const d=structuredClone(lightDraft||lighting);fn(d);return operate({type:'lighting',document:d});}
/* Route editor and clock-driven playback. No coordinates are written per frame. */
function markerAnimationRef(m){return m.token?{kind:'token',id:m.token.id}:{kind:'marker',id:m.id};}
function currentAnimationTime(){return campaign?(developerAtlas?clockForCampaign(campaign).seconds:(playDesk?.animationTime?.()??clockForCampaign(campaign).seconds)):0;}
function currentAnimationPositions(){if(!campaign||!scene||developerAtlas)return new Map();const t=currentAnimationTime();if(animationPositionTime!==t){animationPositions=animationFrame(campaign,scene,t);animationPositionTime=t;}return animationPositions;}
function resetAnimationScope(){const key=JSON.stringify([campaign?.id,scene?.id]);animationPositionTime=null;animationPositions=new Map();if(key!==animationSceneKey){animationSceneKey=key;animationSelection.clear();animationDrafts.clear();animationDraftKey='';animationGroup=false;animationSelecting=false;$('animationSelect').setAttribute('aria-pressed','false');}}
const timeText=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
function animationDescription(a){if(!a)return '';return a.name+' · '+(a.schedule.always?'Siempre':timeText(a.schedule.start)+'–'+timeText(a.schedule.end))+' · '+a.speed+'%/min'+(a.paused?' · Pausada':'');}
function targetName(t){return animationTarget(campaign,scene,t)?.name||animationTarget(campaign,scene,t)?.alias||t.id;}
function newAnimationDraft(targets){
 const first=animationTarget(campaign,scene,targets[0]),anchor={x:first.x,y:first.y};return {id:crypto.randomUUID(),name:targets.length>1?'Grupo de '+targets.length:targetName(targets[0]),targets:targets.map(t=>{const p=animationTarget(campaign,scene,t);return {...t,offsetX:p.x-anchor.x,offsetY:p.y-anchor.y};}),path:[anchor],aspect:img.naturalWidth/img.naturalHeight||1,speed:10,mode:'pingpong',schedule:{always:true,start:480,end:1200}};
}
function activeAnimationDraft(){return animationDrafts.get(animationDraftKey);}
function captureAnimationForm(){
 const d=activeAnimationDraft();if(!d)return;
 d.name=$('animationName').value;d.speed=Number($('animationSpeed').value);d.mode=$('animationMode').value;
 const parse=s=>{const m=/^(\d{1,2}):(\d{2})$/.exec(s);return m&&Number(m[2])<60?Number(m[1])*60+Number(m[2]):NaN;};
 const day=daySeconds(clockForCampaign(campaign).settings)/60;const always=$('animationSchedule').value==='always';const start=parse($('animationStart').value),end=parse($('animationEnd').value);d.schedule={always,start:always&&(!Number.isFinite(start)||start>=day)?0:start,end:always&&(!Number.isFinite(end)||end>=day)?day-1:end};
}
function showAnimationForm(){
 const d=activeAnimationDraft();$('animationConfig').hidden=!d;if(!d)return;
 $('animationName').value=d.name;$('animationSpeed').value=d.speed;$('animationMode').value=d.mode;$('animationSchedule').value=d.schedule.always?'always':'hours';$('animationStart').value=Number.isFinite(d.schedule.start)?timeText(d.schedule.start):'';$('animationEnd').value=Number.isFinite(d.schedule.end)?timeText(d.schedule.end):'';$('animationHours').hidden=d.schedule.always;animationPathStatus();
}
function animationPathStatus(){const d=activeAnimationDraft();$('animationPathStatus').textContent=d?(d.path.length+' puntos · '+(d.path.length>1?'Recorrido listo':'Añade puntos en el mapa')):'';$('animationFinish').hidden=placing?.type!=='animationPath';$('animationUndoPoint').disabled=!d||d.path.length<=1;$('animationResetPath').disabled=!d||d.path.length<=1;}
function buildAnimationDrafts(){
 if(placing?.type==='animationPath')cancelPlace();
 const selected=[...animationSelection.values()],old=animationDrafts;
 animationDrafts=new Map();
 if(animationGroup&&selected.length){const prior=old.get('group');if(prior&&prior.targets.length===selected.length&&prior.targets.every(t=>animationSelection.has(animationKey(t))))animationDrafts.set('group',prior);else animationDrafts.set('group',newAnimationDraft(selected));}
 else for(const t of selected){const k=animationKey(t);animationDrafts.set(k,old.get(k)||newAnimationDraft([t]));}
 if(!animationDrafts.has(animationDraftKey))animationDraftKey=animationDrafts.keys().next().value||'';
 renderAnimationPanel();drawAnimationRoutes();
}
function chooseAnimationTarget(t,multi){
 if(t.kind==='token'&&isFollowingPlayer((campaign.forjaAtlas?.tokens||[]).find(x=>x.id===t.id))){status('Desactiva el seguimiento entre escenas de este jugador para asignarle un recorrido.');return;}
 if(!animationTarget(campaign,scene,t)){status('Selecciona un marcador colocado, una ficha móvil o una luz fija. Las apariciones de agenda tienen su propio horario.');return;}
 captureAnimationForm();const key=animationKey(t);if(!multi){animationSelection.clear();animationSelection.set(key,t);}else if(animationSelection.has(key))animationSelection.delete(key);else if(animationSelection.size<50)animationSelection.set(key,t);
 buildAnimationDrafts();drawMarkers();
}
function renderAnimationPanel(){
 const selected=$('animationSelected'),individual=$('animationIndividual'),list=$('animationList');selected.replaceChildren();individual.replaceChildren();list.replaceChildren();$('animationGroup').checked=animationGroup;$('animationGroup').disabled=animationSelection.size<2;
 for(const t of animationSelection.values()){const row=document.createElement('div');row.className='atlas-animation-item';const name=document.createElement('span');name.textContent=targetName(t);row.append(name);button(row,'×',()=>{captureAnimationForm();animationSelection.delete(animationKey(t));buildAnimationDrafts();drawMarkers();});selected.append(row);}
 $('animationIndividualRow').hidden=animationGroup||animationSelection.size<2;for(const [k,d] of animationDrafts)individual.add(new Option(d.name,k));individual.value=animationDraftKey;showAnimationForm();
 if(!scene)return;for(const a of animationsFor(scene)){const row=document.createElement('article');row.className='atlas-animation-list-row';const title=document.createElement('strong');title.textContent=a.name;row.append(title);text(row,animationDescription(a).split(' · ').slice(1).join(' · ')+' · '+a.targets.length+' objeto(s)');button(row,'Editar',()=>editAnimationRoute(a));button(row,a.paused?'Reanudar':'Pausar',()=>toggleAnimatedRoute(a));button(row,'Eliminar',()=>{if(confirm('¿Eliminar este recorrido? Los objetos conservarán sus posiciones originales.'))operate({type:'animation',action:'remove',id:a.id});});list.append(row);}
 if(!list.children.length)text(list,'No hay recorridos todavía.');
}
function editAnimationRoute(a){
 setTool('animationPanel');animationSelecting=false;$('animationSelect').setAttribute('aria-pressed','false');animationSelection=new Map(a.targets.filter(t=>animationTarget(campaign,scene,t)).map(t=>[animationKey(t),{kind:t.kind,id:t.id}]));animationGroup=a.targets.length>1;animationDraftKey=animationGroup?'group':animationKey(a.targets[0]);animationDrafts=new Map([[animationDraftKey,structuredClone(a)]]);renderAnimationPanel();drawMarkers();
}
function drawAnimationRoutes(){
 const host=$('animationRoutes');if(!host)return;host.replaceChildren();if(activeTool!=='animationPanel'||stage.hidden||!scene)return;const ns='http://www.w3.org/2000/svg';
 function path(d,active){if(!d?.path?.length)return;const line=document.createElementNS(ns,'polyline');line.setAttribute('points',d.path.map(p=>p.x*1000+','+p.y*1000).join(' '));line.setAttribute('class',active?'atlas-route-active':'atlas-route-saved');host.append(line);if(active)for(const p of d.path){const dot=document.createElementNS(ns,'circle');dot.setAttribute('cx',p.x*1000);dot.setAttribute('cy',p.y*1000);dot.setAttribute('r',3);dot.setAttribute('class','atlas-route-point');host.append(dot);}}
 for(const a of animationsFor(scene))if(![...animationDrafts.values()].some(d=>d.id===a.id))path(a,false);
 for(const [key,d] of animationDrafts)path(d,key===animationDraftKey);
}
function appendAnimationPoint(p){const d=activeAnimationDraft();if(!d)return;if(d.path.length>=200){status('Máximo de 200 puntos por recorrido.');return;}const last=d.path.at(-1);if(last&&Math.hypot(p.x-last.x,p.y-last.y)<.001)return;d.path.push(p);drawAnimationRoutes();animationPathStatus();}
$('animationSelect').onclick=()=>{if(!scene||busy)return;animationSelecting=!animationSelecting;$('animationSelect').setAttribute('aria-pressed',String(animationSelecting));status(animationSelecting?'Selecciona con clic + Ctrl para varios objetos.':'Selección finalizada.');drawMarkers();};
$('animationClear').onclick=()=>{animationSelection.clear();animationDrafts.clear();animationDraftKey='';animationGroup=false;if(placing?.type==='animationPath')cancelPlace();renderAnimationPanel();drawMarkers();};
$('animationGroup').onchange=()=>{captureAnimationForm();animationGroup=$('animationGroup').checked;buildAnimationDrafts();};
$('animationIndividual').onchange=()=>{captureAnimationForm();animationDraftKey=$('animationIndividual').value;showAnimationForm();drawAnimationRoutes();};
for(const id of ['animationName','animationSpeed','animationMode','animationSchedule','animationStart','animationEnd'])$(id).oninput=()=>{captureAnimationForm();$('animationHours').hidden=$('animationSchedule').value==='always';};
$('animationTrace').onclick=()=>{const d=activeAnimationDraft();if(!d||busy)return;captureAnimationForm();animationSelecting=false;$('animationSelect').setAttribute('aria-pressed','false');beginPlace({type:'animationPath'},'añade puntos del recorrido. Pulsa Terminar trazado al acabar.');$('animationFinish').hidden=false;drawMarkers();};
$('animationUndoPoint').onclick=()=>{const d=activeAnimationDraft();if(d?.path.length>1){d.path.pop();drawAnimationRoutes();animationPathStatus();}};
$('animationResetPath').onclick=()=>{const d=activeAnimationDraft();if(!d)return;d.path=d.path.slice(0,1);drawAnimationRoutes();animationPathStatus();};
$('animationFinish').onclick=()=>{if(placing?.type==='animationPath')cancelPlace();animationPathStatus();drawMarkers();};
$('animationSave').onclick=async()=>{if(!scene||busy)return;captureAnimationForm();const routes=[...animationDrafts.values()];if(!routes.length||routes.some(r=>r.path.length<2)){$('animationError').textContent='Traza al menos dos puntos para cada recorrido seleccionado.';return;}if(placing?.type==='animationPath')cancelPlace();$('animationError').textContent='';const ok=await operate({type:'animation',action:'save',routes});if(ok){animationDrafts.clear();animationSelection.clear();animationDraftKey='';animationGroup=false;renderAnimationPanel();drawMarkers();}else $('animationError').textContent=$('status').textContent;};
async function toggleAnimatedRoute(a){
 if(!scene||busy)return;const action=a.paused?'resume':'pause',at=currentAnimationTime(),cid=campaign.id,sid=scene.id;
 const ok=await locked(async()=>{await saveAtlas(db,cid,snapshot.revision,{type:'animation',sceneId:sid,action,id:a.id,at});snapshot=await readCandidateProfile(db);campaign=snapshot.profile.campaigns.find(c=>c.id===cid);scene=campaign.atlas.scenes.find(s=>s.id===sid);lighting=lightingFor(scene);animationPositionTime=null;renderAnimationPanel();drawMarkers();projection?.update();status((action==='pause'?'Recorrido pausado':'Recorrido reanudado')+' · '+a.name);});
 if(!ok)drawMarkers();
}
let walkSentAt=-Infinity,walkSentTime;
function scheduleAnimationFrame(){
 if(animationRaf||developerAtlas||!scene||(!animationsFor(scene).length&&!stage.querySelector("[data-walk]"))||document.hidden)return;
 animationRaf=requestAnimationFrame(t=>{animationRaf=0;if(!scene||stage.hidden||document.hidden||developerAtlas)return;if(busy){scheduleAnimationFrame();return;}const positions=currentAnimationPositions();
 for(const b of stage.querySelectorAll('[data-animation-key][data-animated=true]')){const p=positions.get(b.dataset.animationKey);if(p){b.style.left=p.x*100+'%';b.style.top=p.y*100+'%';}}
 const walkers=stage.querySelectorAll('[data-walk]');
 if(walkers.length){
  const seconds=currentAnimationTime(),limit=dayLength(campaign);
  let arrived=false;
  for(const b of walkers){
   const w=b._dailyWalk,p=walkPosition(w,seconds,limit);
   if(!p){delete b.dataset.walk;arrived=true}
   const at=p||w.path.at(-1);
   b.style.left=at.x*100+'%';b.style.top=at.y*100+'%';
  }
  if(arrived||seconds!==walkSentTime&&t-walkSentAt>=125){
   walkSentTime=seconds;walkSentAt=t;projection?.refreshLighting?.();
  }
 }
 if(t-animationPaintAt>=100){animationPaintAt=t;const needsLight=lighting?.enabled&&(lighting.lights.some(l=>positions.has(animationKey({kind:l.tokenId?'token':'light',id:l.tokenId||l.id})))||lighting.darkvision.some(v=>positions.has(animationKey({kind:'token',id:v.tokenId}))));if(needsLight)paintLight();}
 scheduleAnimationFrame();});
}
function syncAmbientControls(){
 if(!lighting)return;const d=lightDraft||lighting;$('lightEnabled').checked=d.enabled;$('lightMode').value=d.mode;$('dayDark').value=Math.round(d.dayDarkness*100);$('nightDark').value=Math.round(d.nightDarkness*100);$('dmDark').value=Math.round(d.dmDarkness*100);$('lightFog').checked=d.applyFog;refreshAmbientLabels(d);$('ambientDraftStatus').textContent=lightDraft?'Vista previa · pendiente de guardar':'';
}
function showAmbientLevel(d){
 const level=ambient(campaign,{...d,liveSeconds:d.mode==='clock'?currentAnimationTime():undefined});
 const percent=(Math.round(level.darkness*1000)/10).toLocaleString('es-ES');
 const label=d.enabled?level.phase+' · '+percent+' % de oscuridad'+(level.lampsOn?'':' · Luces en espera'):'Desactivada';
 if($('lightActiveState').textContent!==label)$('lightActiveState').textContent=label;
 if(d.mode==='clock'&&d.enabled){
  const solar=cycle(campaign,d);
  const s={dawnHour:solar.dawn,duskHour:solar.dusk};
  const hour=h=>String(Math.floor(h)).padStart(2,'0')+(h%1?':30':':00');
  const duration=Math.min(1,(s.duskHour-s.dawnHour)/2);
  const times='Amanecer '+hour(s.dawnHour)+'–'+hour(s.dawnHour+duration)+' · Anochecer '+hour(s.duskHour-duration)+'–'+hour(s.duskHour);
  if($('clockLightHours').textContent!==times)$('clockLightHours').textContent=times;
 }
 $('clockLightHours').hidden=!d.enabled||d.mode!=='clock';
 return level;
}
let lastLightStep;
setInterval(()=>{
 const d=lightDraft||lighting;
 if(developerAtlas||!campaign||!scene||document.hidden||busy||!d?.enabled||d.mode!=='clock')return;
 const level=showAmbientLevel(d);
 // Distinguish the last dim frame from zero, even when both round to the same pixel value.
 const step=Math.round(level.darkness*255)+':'+level.lampsOn;
 if(step===lastLightStep)return;
 lastLightStep=step;
 queueFogPaint();
 if(!lightDraft)projection?.refreshLighting?.();
},320);
function refreshAmbientLabels(d){for(const b of document.querySelectorAll('[data-light-preset]'))b.setAttribute('aria-pressed',String(b.dataset.lightPreset===d.mode));$('dayDarkGroup').hidden=d.mode==='night'||d.mode==='cave';$('nightDarkGroup').hidden=d.mode==='day';for(const id of ['dayDark','nightDark','dmDark']){$(id+'Value').textContent=$(id).value+'%';$(id).style.setProperty('--range-value',$(id).value+'%');}showAmbientLevel(d);$('lightingStatus').textContent=d.enabled?'Iluminación activa · '+d.lights.length+' luces.':'Iluminación desactivada. Añadir una luz la activa.';$('visionHint').textContent=$('visionPreview').checked?(d.applyFog?'La niebla puede tapar por completo la iluminación. Desmarca «Respetar niebla» para revisar las luces.':'Vista previa sin la máscara de niebla antigua.'):'Activa la vista de jugador para comprobar el resultado real.';}
function previewAmbient(){if(!lighting||busy)return;lightDraft={...lighting,enabled:$('lightEnabled').checked,mode:$('lightMode').value,dayDarkness:Number($('dayDark').value)/100,nightDarkness:Number($('nightDark').value)/100,dmDarkness:Number($('dmDark').value)/100,applyFog:$('lightFog').checked};refreshAmbientLabels(lightDraft);$('ambientDraftStatus').textContent='Vista previa · pendiente de guardar';paintLight();}
function commitAmbient(){if(!lighting||busy)return;previewAmbient();return changeLighting(()=>{});}
function resizeLightOnMap(light){
 if(!scene||busy||stage.hidden)return;let center=lightPosition(campaign,scene,light);if(!developerAtlas){const ref={kind:light.tokenId?'token':'light',id:light.tokenId||light.id};center=currentAnimationPositions().get(animationKey(ref))||center;}if(!center){status('La luz no tiene posición en este mapa.');return;}
 beginPlace({type:'lightResize',light,center},'pulsa o arrastra hasta el nuevo borde de '+light.name);
 if(placing?.type==='lightResize'){lightPlacementPreview={...light,tokenId:null,...center};drawLightPlacementGuide();queueFogPaint();}
}
function drawLightPlacementGuide(){const host=$('lightingHandles');let guide=host.querySelector('.atlas-light-placement-guide');if(!lightPlacementPreview){guide?.remove();return;}if(!guide){guide=document.createElement('span');guide.className='atlas-light-placement-guide';const core=document.createElement('span');guide.append(core);host.append(guide);}const p=lightPlacementPreview,rect=img.getBoundingClientRect(),size=2*lightReach(p)*Math.min(rect.width,rect.height);guide.style.left=p.x*100+'%';guide.style.top=p.y*100+'%';guide.style.width=size+'px';guide.style.height=size+'px';guide.style.setProperty('--core-size',100/(1+lightFalloff(p))+'%');guide.style.setProperty('--light-guide-color',p.color);}
function toggleLightPower(id){
 return changeLighting(doc=>{
  const light=doc.lights.find(item=>item.id===id);
  if(!light)return;
  light.enabled=!light.enabled;
  if(light.enabled)doc.enabled=true;
 });
}
function displayAtlasMenu(menu,x,y){
 document.body.append(menu);
 const rect=menu.getBoundingClientRect(),pad=10;
 menu.style.left=Math.max(pad,Math.min(x+8,window.innerWidth-rect.width-pad))+'px';
 menu.style.top=Math.max(pad,Math.min(y+6,window.innerHeight-rect.height-pad))+'px';
 menu.focus({preventScroll:true});
}
function openLightMenu(event,light){
 event.preventDefault();event.stopPropagation();
 if(busy||placing||animationSelecting)return;
 clearMarkerClick();closeMarkerMenu();
 const anchor=event.currentTarget,sceneId=scene.id,campaignId=campaign.id;
 const menu=document.createElement('div');markerMenu=menu;
 menu.className='atlas-marker-menu atlas-light-menu';menu.tabIndex=-1;
 menu.setAttribute('role','dialog');menu.setAttribute('aria-label','Opciones de '+light.name);
 const heading=document.createElement('header'),swatch=document.createElement('span'),name=document.createElement('strong');
 swatch.className='marker-menu-light-swatch';swatch.style.background=light.color;
 name.textContent=light.name;heading.append(swatch,name);menu.append(heading);
 function option(icon,label,run){
  const b=button(menu,label,()=>{
   closeMarkerMenu();
   const apply=()=>{
    if(scene?.id!==sceneId||campaign?.id!==campaignId)return;
    const live=lighting?.lights.find(l=>l.id===light.id);
    if(live)return run(live);
   };
   if(activeTool==='linkedSheetPanel')closeLinkedSheet(apply);else apply();
  });
  b.className='marker-menu-action';
  const glyph=document.createElement('span');glyph.className='marker-menu-action-icon';
  glyph.textContent=icon;glyph.setAttribute('aria-hidden','true');b.prepend(glyph);
 }
 option('⚙','Abrir configuración',live=>editLight(live));
 option(light.enabled?'◯':'☀',light.enabled?'Apagar':'Encender',live=>toggleLightPower(live.id));
 const rect=anchor.getBoundingClientRect();
 displayAtlasMenu(menu,event.clientX||rect.right,event.clientY||rect.top);
}
function drawLightingHandles(){
 const host=$('lightingHandles');host.replaceChildren();
 if(!scene||!lighting||stage.hidden||$('visionPreview').checked)return;
 drawLightPlacementGuide();
 const editingLights=activeTool==='lightingPanel'&&lightTab==='lights',selectingLights=activeTool==='animationPanel';
 const compact=activeTool!=='lightingPanel'||lightTab==='ambient';
 host.dataset.compact=String(compact);
 for(const light of lighting.lights.filter(l=>!l.tokenId)){
   const b=document.createElement('button');b.type='button';b.className='atlas-map-light';b.dataset.enabled=String(light.enabled);const ref={kind:'light',id:light.id},route=animationFor(scene,ref),position=(!developerAtlas&&currentAnimationPositions().get(animationKey(ref)))||light;b.dataset.animationKey=animationKey(ref);b.dataset.animated=String(!!route);b.dataset.animationSelected=String(animationSelection.has(animationKey(ref)));if(route)b.dataset.routePaused=String(route.paused);b.style.left=position.x*100+'%';b.style.top=position.y*100+'%';b.style.setProperty('--light-color',light.color);b.dataset.lamp=lightIcon(light);b.dataset.compact=String(compact);b.disabled=!!placing;b.setAttribute('aria-haspopup','dialog');b.title=light.name+' · '+(light.enabled?'Encendida':'Apagada')+' · Clic derecho para opciones'+(editingLights&&!route?' · Arrastra para mover':'');b.setAttribute('aria-label',b.title);host.append(b);
   let pointer=null,moved=false;
   b.onpointerdown=e=>{if(e.button!==0||busy||placing||animationSelecting||route||!editingLights)return;e.stopPropagation();pointer={id:e.pointerId,x:e.clientX,y:e.clientY};moved=false;b.setPointerCapture(e.pointerId);};
   b.onpointermove=e=>{if(pointer?.id!==e.pointerId)return;if(!moved&&Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)<4)return;moved=true;const position=normalPoint(img.getBoundingClientRect(),e.clientX,e.clientY);dragLight={id:light.id,position};b.style.left=position.x*100+'%';b.style.top=position.y*100+'%';queueFogPaint();};
   b.onpointerup=e=>{if(pointer?.id!==e.pointerId)return;pointer=null;if(moved){const drop=dragLight;
    if(!drop||drop.id!==light.id)return;
    void Promise.resolve(changeLighting(d=>Object.assign(d.lights.find(l=>l.id===light.id),drop.position))).finally(()=>{
     if(dragLight===drop){dragLight=null;drawMarkers()}
    });}};
   const cancel=()=>{pointer=null;dragLight=null;moved=false;b.style.left=light.x*100+'%';b.style.top=light.y*100+'%';queueFogPaint();};b.onpointercancel=cancel;b.onlostpointercapture=()=>{if(pointer)cancel();};
   b.onclick=e=>{if(moved){moved=false;return;}if(busy||placing)return;if(animationSelecting){chooseAnimationTarget(ref,!!(e.ctrlKey||e.metaKey));return;}if(route&&!developerAtlas){status(animationDescription(route));if(route.paused||animationMoving(route,currentAnimationTime(),daySeconds(clockForCampaign(campaign).settings)))toggleAnimatedRoute(route);return;}if(route&&selectingLights){editAnimationRoute(route);return;}editLight(light);};b.oncontextmenu=e=>openLightMenu(e,light);
 }
 if(activeTool==='lightingPanel'&&lightTab==='walls'){
  for(const wall of lighting.walls){if(wall.kind!=='door'&&wall.kind!=='secret')continue;const b=document.createElement('button');b.type='button';b.className='atlas-map-door';b.dataset.open=String(wall.open);b.style.left=(wall.a.x+wall.b.x)*50+'%';b.style.top=(wall.a.y+wall.b.y)*50+'%';b.textContent=wall.open?'↔':'▰';b.title=(wall.open?'Cerrar':'Abrir')+' puerta';b.setAttribute('aria-label',b.title);b.onclick=()=>{if(!placing)changeLighting(d=>{const w=d.walls.find(w=>w.id===wall.id);w.open=!w.open;});};host.append(b);}
  if(placing?.type==='wallPoint'&&placing.a){const p=document.createElement('span');p.className='atlas-wall-start';p.style.left=placing.a.x*100+'%';p.style.top=placing.a.y*100+'%';host.append(p);}
 }
}
function loadLighting(){
 lighting=lightingFor(scene);
 const today=cycle(campaign,lighting);
 weather(today.weather);
 $('worldCycle').textContent='✦ Mundo vivo · '+seasons[today.season]+' · '+moons[today.moon]+' · '+skies[today.weather];
 lightDraft=null;dragLight=null;dragToken=null;syncAmbientControls();
 const observers=$('observer'),previous=observers.value;observers.replaceChildren(new Option('Sin visión especial',''));
 const ts=(campaign.forjaAtlas?.tokens||[]).filter(t=>t.sceneId===scene.id);
 for(const t of ts)observers.add(new Option(t.name,t.id));if(ts.some(t=>t.id===previous))observers.value=previous;
 $('lightingStatus').textContent=lighting.enabled?'Las luces activadas siguen la oscuridad de la escena. Se encienden al anochecer y se apagan al quedar a plena luz.':'Iluminación desactivada. Actívala y guarda el ambiente.';
 for(const id of ['lightList','wallList','visionList'])$(id).replaceChildren();
 for(const l of lighting.lights){
  const row=document.createElement('article');row.className='atlas-light-item';row.oncontextmenu=e=>openLightMenu(e,l);row.dataset.enabled=String(l.enabled);row.dataset.kind=l.tokenId?'mobile':'fixed';
  const heading=document.createElement('div');heading.className='atlas-light-item-heading';const dot=document.createElement('span');dot.className='atlas-light-swatch';dot.style.background=l.color;const info=document.createElement('div');info.className='atlas-light-item-info';const title=document.createElement('strong');title.textContent=l.name;const meta=document.createElement('small');meta.textContent=(l.tokenId?'Móvil · '+(ts.find(t=>t.id===l.tokenId)?.name||'Ficha'):'Fija')+' · '+(Math.round(l.radius*1000)/10)+'% · '+Math.round(l.intensity*100)+'%'+(flickerLevel(l)!=='off'?' · '+FLICKER_LEVELS[flickerLevel(l)].label:'');info.append(title,meta);heading.append(dot,info);
  const toggle=button(heading,l.enabled?'●':'○',()=>toggleLightPower(l.id));toggle.className='atlas-light-power';toggle.setAttribute('aria-label',l.enabled?'Apagar '+l.name:'Encender '+l.name);toggle.title=toggle.getAttribute('aria-label');toggle.setAttribute('aria-pressed',String(l.enabled));row.append(heading);
  const actions=document.createElement('div');actions.className='atlas-light-row-actions';button(actions,'Editar',()=>editLight(l));button(actions,'Tamaño',()=>resizeLightOnMap(l));
  if(!l.tokenId)button(actions,'Mover',()=>{if(animationFor(scene,{kind:'light',id:l.id})){status('Esta luz sigue un recorrido. Edítalo en Animaciones.');return;}beginPlace({type:'lightPoint',light:l},l.name);});
  const more=document.createElement('details');const sum=document.createElement('summary');sum.textContent='Más';more.append(sum);button(more,'Duplicar',()=>{const copy={...l,id:crypto.randomUUID(),name:l.name+' (copia)'};if(copy.tokenId)changeLighting(d=>{d.lights.push(copy);});else beginPlace({type:'lightPoint',light:copy},copy.name);});button(more,'Eliminar',()=>{if(confirm('¿Eliminar esta luz?'))changeLighting(d=>{d.lights=d.lights.filter(x=>x.id!==l.id);});});actions.append(more);row.append(actions);$('lightList').append(row);
 }
 filterLights();
 for(const w of lighting.walls){
  const row=document.createElement('article');text(row,({wall:'Pared',door:'Puerta',window:'Ventana',secret:'Puerta secreta'}[w.kind])+(w.kind==='door'||w.kind==='secret'?(w.open?' abierta':' cerrada'):''));
  if(w.kind==='door'||w.kind==='secret')button(row,w.open?'Cerrar':'Abrir',()=>changeLighting(d=>{d.walls.find(x=>x.id===w.id).open=!w.open;}));
  button(row,'Quitar',()=>changeLighting(d=>{d.walls=d.walls.filter(x=>x.id!==w.id);}));$('wallList').append(row);
 }
 for(const v of lighting.darkvision){
  const row=document.createElement('article');text(row,(ts.find(t=>t.id===v.tokenId)?.name||'Ficha')+' · '+Math.round(v.radius*100)+'%');
  button(row,'Quitar',()=>changeLighting(d=>{d.darkvision=d.darkvision.filter(x=>x.id!==v.id);}));$('visionList').append(row);
 }
}
function attachLightArea(dialog,form,read,old){
 const sourceScene=scene,sourceImage=img.currentSrc,center=centerRatio();
 const panel=document.createElement('section'),canvas=document.createElement('canvas'),mask=document.createElement('canvas');
 panel.className='light-area';
 panel.innerHTML='<header><strong>Área de efecto</strong><button type="button">Ampliar</button></header><footer><span></span><small></small></footer>';
 const footer=panel.querySelector('footer'),label=panel.querySelector('span'),legend=panel.querySelector('small'),toggle=panel.querySelector('button');
 canvas.setAttribute('aria-label','Alcance de la luz sobre el mapa');
 panel.insertBefore(canvas,footer);dialog.prepend(panel);dialog.classList.add('light-area-dialog');
 let detail=false,frame=0,timer=0;
 function paint(){
  frame=0;clearTimeout(timer);
  if(!dialog.open||scene!==sourceScene||img.currentSrc!==sourceImage||stage.hidden)return;
  const v=read(),fixed=!v.tokenId&&old&&!old.tokenId;
  const ref=v.tokenId?{kind:'token',id:v.tokenId}:fixed?{kind:'light',id:old.id}:null;
  const point=ref?(currentAnimationPositions().get(animationKey(ref))||lightPosition(campaign,scene,v.tokenId?{tokenId:v.tokenId}:old)):center;
  if(!point)return;
  const light={id:old?.id||'preview',x:point.x,y:point.y,enabled:true,when:'always',color:v.color,
   radius:Math.min(200,Math.max(.5,v.radius||.5))/100,intensity:v.intensity/100,falloff:v.falloff/100,
   flickerLevel:v.flickerLevel,flicker:v.flickerLevel!=='off'};
  const name=v.tokenId?tokens.find(t=>t.token.id===v.tokenId)?.name:fixed?'Luz fija':'Posición provisional';
  label.textContent=name+' · Vista nocturna de esta luz';
  legend.textContent='Línea continua · Radio útil '+Number((light.radius*100).toFixed(1))+' %   /   Discontinua · Alcance total '+Number((lightReach(light)*100).toFixed(1))+' %';
  paintArea(canvas,mask,img,campaign,scene,lightDraft||lighting,light,detail);
  if(light.flicker||(!developerAtlas&&ref&&animationFor(scene,ref)))timer=setTimeout(schedule,90);
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(paint)}
 toggle.onclick=()=>{detail=!detail;toggle.textContent=detail?'Mapa completo':'Ampliar';schedule()};
 const observer=new ResizeObserver(schedule);observer.observe(canvas);
 form.addEventListener('input',schedule);form.addEventListener('change',schedule);
 dialog.addEventListener('close',()=>{observer.disconnect();cancelAnimationFrame(frame);clearTimeout(timer)},{once:true});
 schedule();
}
function lightDialog(title,fields,onSave,config={}){
 const d=document.createElement('dialog');d.className='f-panel atlas-edit-dialog';d.setAttribute('aria-label',title);const form=document.createElement('form');const h=document.createElement('h2');h.textContent=title;form.append(h);if(config.description){const desc=document.createElement('p');desc.className='atlas-dialog-description';desc.textContent=config.description;form.append(desc);}const inputs={};let advanced=null;
 const mapPreview=config.preview&&!stage.hidden&&img.naturalWidth&&lighting;
 if(config.preview&&!mapPreview){const preview=document.createElement('div');preview.className='atlas-light-preview';preview.innerHTML='<span class="atlas-light-core"></span><span class="atlas-light-preview-caption"></span>';form.append(preview);}
 const read=()=>Object.fromEntries(Object.entries(inputs).map(([k,el])=>[k,el.type==='checkbox'?el.checked:['number','range'].includes(el.type)?el.valueAsNumber:el.value]));
 for(const f of fields){const label=document.createElement('label');label.textContent=f.label;const el=document.createElement(f.options?'select':'input');if(f.options){for(const [v,t] of f.options)el.add(new Option(t,v));}else{el.type=f.type||'text';for(const k of ['min','max','step','maxlength'])if(f[k]!==undefined)el.setAttribute(k,f[k]);}if(el.type==='checkbox')el.checked=!!f.value;else el.value=f.value??'';el.required=el.type!=='checkbox'&&f.key!=='tokenId';inputs[f.key]=el;if(el.type==='range'){const out=document.createElement('output');const update=()=>{out.textContent=el.value+'%';el.style.setProperty('--range-value',(Number(el.value)-Number(el.min))/(Number(el.max)-Number(el.min))*100+'%');};el.addEventListener('input',update);update();label.append(out);}label.append(el);if(f.key==='radius'&&config.preview){const slider=document.createElement('input');slider.type='range';slider.min=el.min;slider.max=String(Math.max(50,Number(el.value)||50));slider.step=el.step;slider.value=el.value;slider.setAttribute('aria-label','Ajustar radio de luz');slider.oninput=()=>{el.value=slider.value;el.dispatchEvent(new Event('input',{bubbles:true}));};el.addEventListener('input',()=>{slider.max=String(Math.max(50,Number(el.value)||50));slider.value=el.value;});label.append(slider);}if(f.advanced){if(!advanced){advanced=document.createElement('details');advanced.className='atlas-light-advanced';const summary=document.createElement('summary');summary.textContent='Opciones avanzadas';advanced.append(summary);form.append(advanced);}advanced.append(label);}else form.append(label);}
 const actions=document.createElement('div');actions.className='f-row';const save=document.createElement('button');save.type='submit';save.textContent=config.saveLabel||'Aceptar';save.className=config.danger?'atlas-danger-action':'f-primary';const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancelar';cancel.onclick=()=>d.close();actions.append(cancel,save);form.append(actions);const error=document.createElement('p');error.setAttribute('role','alert');form.append(error);d.append(form);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});form.onsubmit=e=>{e.preventDefault();const values=read();if(Object.hasOwn(values,'name')&&!values.name.trim()){error.textContent='Introduce un nombre.';return;}try{onSave(values);d.close();}catch(err){error.textContent=err.message;}};if(mapPreview)attachLightArea(d,form,read,config.old);else if(config.preview){const preview=form.querySelector('.atlas-light-preview'),caption=preview.querySelector('.atlas-light-preview-caption');const paint=()=>{const v=read(),radius=Math.max(.5,v.radius||12),falloff=Math.max(10,v.falloff||DEFAULT_LIGHT_FALLOFF*100)/100;preview.style.setProperty('--light-preview-color',v.color||'#ffc66d');preview.style.setProperty('--light-preview-alpha',(v.intensity??100)/100*flickerFactor({id:'preview',flickerLevel:v.flickerLevel},performance.now()));preview.style.setProperty('--light-core',(100/(1+falloff))+'%');caption.textContent='Radio '+radius+'% · alcance total '+(Math.round(radius*(1+falloff)*10)/10)+'%';};form.addEventListener('input',paint);paint();const timer=setInterval(()=>{if(d.open&&read().flickerLevel!=='off')paint();},90);d.addEventListener('close',()=>clearInterval(timer),{once:true});}d.showModal();
}
function editLight(old=null,token=null,mode='any'){
 if(!scene||busy)return;const ts=(campaign.forjaAtlas?.tokens||[]).filter(t=>t.sceneId===scene.id);if(mode==='mobile'&&!ts.length){status('Crea primero una ficha móvil y selecciónala como portadora.');return;}
 lightDialog(old?'Editar iluminación':'Nueva iluminación',[
 {key:'name',label:'Nombre',value:old?.name||'Antorcha',maxlength:200},
 {key:'iconType',label:'Imagen de la luz',options:[['auto','Automática'],...icons.map(k=>[k,QUICK_LIGHTS[k].name])],value:old?.iconType||'auto'},
 {key:'radius',label:'Radio útil (% del lado menor)',type:'number',min:.5,max:200,step:.5,value:(old?.radius??.12)*100},
 {key:'intensity',label:'Intensidad',type:'range',min:0,max:100,step:1,value:Math.round((old?.intensity??1)*100)},
 {key:'color',label:'Color',type:'color',value:old?.color||'#ffc66d'},
 {key:'falloff',label:'Degradado extra sobre el radio',type:'range',min:10,max:200,step:5,value:Math.round(lightFalloff(old)*100)},
 {key:'tokenId',label:'Tipo de iluminación',options:[...(mode==='mobile'?[]:[['','Estática (posición en mapa)']]),...(mode==='fixed'?[]:ts.map(t=>[t.id,'Móvil · '+t.name]))],value:token?.id||old?.tokenId||(mode==='mobile'?ts[0]?.id:'')},
 {key:'flickerLevel',label:'Parpadeo',options:Object.entries(FLICKER_LEVELS).map(([key,v])=>[key,v.label]),value:flickerLevel(old)}
 ],v=>{const light={...old,id:old?.id||crypto.randomUUID(),name:v.name.trim(),iconType:v.iconType,radius:v.radius/100,falloff:v.falloff/100,intensity:v.intensity/100,color:v.color,when:old?.when||'always',enabled:old?.enabled??true,flicker:v.flickerLevel!=='off',flickerLevel:v.flickerLevel,tokenId:v.tokenId||null,x:old?.x??token?.x??.5,y:old?.y??token?.y??.5};if(!light.name)return;if(light.tokenId||old&&!old.tokenId){changeLighting(d=>{d.enabled=true;d.lights=d.lights.filter(l=>l.id!==light.id);d.lights.push(light);});}else beginPlace({type:'lightPoint',light},light.name);},{preview:true,old,saveLabel:old?'Guardar luz':mode==='fixed'?'Colocar en mapa':'Continuar'});
}
function editDaily(m,resume=!developerAtlas&&!$('playPause').disabled){
 closeMarkerMenu();playDesk?.pause();
 openRoutine({campaign,scene,marker:m,db,save:fn=>sessionTransact((database,id,rev)=>fn(database,id,rev,campaign)),
 onClose:()=>{if(resume&&!document.hidden&&!$('playStart').disabled)$('playStart').click()}});
}
function supportsDaily(m){return !m.token&&!m.appearanceId&&!m.targetSceneId&&!['note','mission','secret','treasure'].includes(m.category)}
function openMapNote(m,anchor){
 closeMarkerMenu();
 const pin=anchor||[...$('markers').querySelectorAll('[data-marker-id]')].find(n=>n.dataset.markerId===m.id);
 const r=(pin||viewport).getBoundingClientRect();
 const box=document.createElement('aside'),title=document.createElement('strong'),body=document.createElement('div'),dismiss=document.createElement('button');
 markerMenu=box;contextMarkerId=m.id;box.className='map-note';box.tabIndex=-1;
 box.setAttribute('role','dialog');box.setAttribute('aria-label',m.name||'Nota');
 title.textContent='✎  '+(m.name||'Nota');body.textContent=m.noteText||'Sin texto';
 dismiss.type='button';dismiss.textContent='×';dismiss.setAttribute('aria-label','Cerrar nota');dismiss.onclick=closeMarkerMenu;
 box.append(title,dismiss,body);
 if(m.daily){
  title.textContent='◷ '+(m.name||'Rutina');
  const edit=document.createElement('button');edit.className='daily-link';edit.textContent='Editar rutina';edit.onclick=()=>editDaily(m);box.append(edit);
  if(!m.daily.away){const card=edit.cloneNode();card.textContent='Abrir ficha';card.onclick=()=>{closeMarkerMenu();openMarkerCard(m)};box.append(card)}
 }
 document.body.append(box);
 const x=r.right+box.offsetWidth+20<=innerWidth?r.right+10:r.left-box.offsetWidth-10;
 box.style.left=Math.max(8,Math.min(x,innerWidth-box.offsetWidth-8))+'px';
 box.style.top=Math.max(8,Math.min(r.top+(r.height-box.offsetHeight)/2,innerHeight-box.offsetHeight-8))+'px';
 box.focus({preventScroll:true});
}
viewport.addEventListener('scroll',()=>{if(markerMenu?.matches('.map-note,.dm-wheel'))closeMarkerMenu();});
function closeMarkerMenu(){if(!markerMenu)return;markerMenu.dispose?.();markerMenu.remove();markerMenu=null;contextMarkerId=null;for(const b of document.querySelectorAll('[data-context-open=true]'))b.dataset.contextOpen='false';}
function latestMarker(m){const current=[...visible,...tokens].find(x=>x.id===m.id)||scene?.markers?.find(x=>x.id===m.id);if(current)return current;if(m.appearanceId&&agendaState){const a=appearanceMarkers(campaign,agendaState.document.appearances,scene.id).find(x=>x.id===m.id);if(a)return {...a,name:m.name};}return m;}
function markerReputationKey(m){
 const player=playerForMarker(campaign,m);
 if(!isPlayerToken(m.token)&&!m.playerId&&m.entityRef?.kind!=='players'&&m.token?.entityRef?.kind!=='players'&&m.appearanceRef?.kind!=='players')return null;
 return reputationKey(m.token||m,player);
}
function markerHealthBar(m){
 const dead=markerIsDead(m),health=markerHealth(campaign,scene,m,dead,agendaState);
 if(!health)return null;
 const {unit,row,hp,max}=health;
 const editable=unit&&!developerAtlas&&!dead;
 const bar=document.createElement(editable?'button':'div');
 bar.className='wheel-life';
 const track=document.createElement('span'),fill=document.createElement('i'),value=document.createElement('b');
 fill.style.width=100*hp/max+'%';fill.style.backgroundColor=hpColor({hp,max});
 value.textContent=hp+'/'+max+' PG';track.append(fill);bar.append(track,value);
 if(editable){
  bar.type='button';bar.setAttribute('aria-label','Editar vida de '+row.name+' · '+value.textContent);
  bar.onclick=()=>{if(!busy){closeMarkerMenu();battleDesk?.editHp(unit.id)}};
 }
 return bar;
}
function openMarkerMenu(m,x=null,y=null,lightsOnly=false){
 if(!m||busy||placing)return;closeMarkerMenu();m=latestMarker(m);contextMarkerId=m.id;
 const anchor=[...$('markers').querySelectorAll('[data-marker-id]')].find(b=>b.dataset.markerId===m.id);if(anchor){anchor.dataset.contextOpen='true';const r=anchor.getBoundingClientRect();x??=r.right+8;y??=r.top;}
 x??=window.innerWidth/2;y??=window.innerHeight/2;
 const menu=document.createElement('div');markerMenu=menu;menu.className='atlas-marker-menu';menu.setAttribute('role','dialog');menu.setAttribute('aria-label','Opciones de '+(m.name||'marcador'));menu.tabIndex=-1;
 const el=(tag,label,cls)=>{const n=document.createElement(tag);if(label!=null)n.textContent=label;if(cls)n.className=cls;return n;};
 const header=el('header',null,'marker-menu-header'),icon=el('span',m.icon||'●','marker-menu-icon'),identity=el('div',null,'marker-menu-identity'),name=el('strong',m.name||m.alias||'Marcador'),kind=el('small',m.token?(isPlayerToken(m.token)?'Jugador':'Ficha móvil'):m.targetSceneId?'Acceso a escena':m.appearanceId?'Aparición':'Marcador');
 if(m.token)icon.style.background=m.token.color;identity.append(name,kind);const close=el('button','×','marker-menu-close');close.type='button';close.setAttribute('aria-label','Cerrar opciones');close.onclick=closeMarkerMenu;header.append(icon,identity,close);menu.append(header);
 const marker=[],bag=[],sheetItems=[],time=[],lights=[],rep={label:'Reputación',icon:'reputation',items:[]};
 const groups=[{label:'Marcador',icon:'marker',items:marker},rep,{label:'Mochila',icon:'bag',items:bag},
  {label:'Ficha',icon:'sheet',items:sheetItems},{label:'Iluminación',icon:'light',items:lights},{label:'Agenda',icon:'time',items:time}];
 function panel(...children){
  menu.dispose?.();menu.className='atlas-marker-menu';menu.replaceChildren(header,...children);displayAtlasMenu(menu,x,y);
 }
 function action(group,icon,label,fn){
  const item={icon,label,run:()=>{
   if(busy)return;
   const current=latestMarker(m);closeMarkerMenu();
   if(activeTool==='linkedSheetPanel')closeLinkedSheet(()=>fn(current));else fn(current);
  }};
  group.push(item);return item;
 }
 for(const [mode,label] of markerVisibilityOptions){
  const item=action(marker,({visible:'eye',lit:'sun',dm:'hidden'})[mode],label,current=>{
   if(markerVisibilityMode(current)!==mode)changeMarkerVisibility(current,mode);
  });
  item.active=markerVisibilityMode(m)===mode;item.disabled=markerIsDead(m);
 }
 const sheet=worldSheet(campaign,m),inBattle=fightingEnemy(campaign,scene.id,lifeTarget(m));
 if(sheet||inBattle||markerIsDead(m)){
  const target=lifeTarget(m),record=lifeRecord(campaign,scene.id,target),dead=!!record?.dead;
  const players=campaign.players||[];
  async function commit(xp=0,recipients=[]){
   if(busy)return;
   if(snapshot.revision!==sourceRevision||sourceCampaign!==campaign){closeMarkerMenu();status('Vuelve a abrir el marcador para actualizar los datos.');return}
   closeMarkerMenu();
   if(activeTool==='linkedSheetPanel'){await closeLinkedSheet(()=>openMarkerMenu(latestMarker(m),x,y));return}
   if(await operate({type:'markerLife',target,dead:!dead,xp,recipients})){
    if(xp)notifyParty(campaign.id,snapshot.revision);
    status(dead?'Marcador vivo · Visibilidad restaurada':'Muerto · Solo DM'+(xp?' · '+Math.floor(xp/recipients.length)+' XP por jugador':inBattle?' · Reparto al finalizar el combate':' · Sin XP'));
   }
  }
  const toggle={icon:dead?'♥':'☠',label:dead?'Marcar como vivo':'Marcar como muerto',tone:dead?'good':'bad'};
  marker.push(toggle);
  toggle.run=()=>{
   if(dead||inBattle){void commit();return}
   const form=el('form',null,'life-award'),amount=el('input'),summary=el('small');
   const label=el('label','¿Cuántos XP quieres otorgar?');
   amount.type='number';amount.min='0';amount.max='1000000000';amount.step='1';amount.required=true;
   amount.disabled=!!record?.award||!players.length;
   amount.value=String(amount.disabled?0:sheetXP(sheet));label.append(amount);
   form.append(el('strong','Muerto · Solo DM'),label);
   const options=[];
   if(record?.award)form.append(el('small','Este marcador ya repartió XP.'));
   else if(!players.length)form.append(el('small','No hay jugadores para repartir XP.'));
   else{
    const list=el('div',null,'life-players');
    for(const p of players){
     const choice=el('label'),check=el('input');check.type='checkbox';check.checked=true;check.value=p.id;
     choice.append(check,el('span',p.characterName||p.name||'Jugador'));list.append(choice);options.push(check);
    }
    form.append(list,summary);
   }
   const buttons=el('div'),back=el('button','Cancelar'),save=el('button','Confirmar muerte','f-primary');
   back.type='button';back.onclick=()=>openMarkerMenu(m,x,y);save.type='submit';buttons.append(back,save);form.append(buttons);
   const ids=()=>options.filter(i=>i.checked).map(i=>i.value);
   function update(){
    const n=ids().length,total=amount.valueAsNumber,each=Math.floor(total/n);
    save.disabled=!amount.validity.valid||!!total&&(!n||!each);
    summary.textContent=!total?'Sin recompensa':!n?'Elige al menos un jugador':each+' XP por jugador'+(total%n?' · Quedan '+total%n+' XP sin repartir':'');
   }
   form.oninput=update;update();
   form.onsubmit=e=>{e.preventDefault();if(!save.disabled)void commit(amount.valueAsNumber,ids())};
   panel(form);
   if(!amount.disabled){amount.focus();amount.select()}else save.focus();
  };
 }
 if(missionTracker){
  const linked=markerMissions(campaign,m,scene.id).filter(missionTracker.canFollow);
  for(const q of linked){
   const on=missionTracker.isPinned(q.id);
   action(sheetItems,'⚑',(on?'Dejar de seguir':'Seguir misión')+(linked.length>1?' · '+q.title:''),()=>missionTracker.follow(q.id,!on));
  }
 }
 if(supportsDaily(m))action(time,'↝','Rutina diaria',current=>editDaily(current));
 if(!m.token&&agendaState){
  const ref=m.appearanceRef||{campaignId:campaign.id,kind:'markers',owner:scene.id,id:m.id};
  const key=entityKey(ref),rule=markerHours(campaign,scene.id).get(m.id);
  const a=m.appearanceId&&agendaState.document.appearances.find(a=>a.id===m.appearanceId);
  const slots=a?hours(a):rule?.slots.join(' · ');
  if(agendaState.registry.has(key)){
   const rect=anchor?.getBoundingClientRect()||{left:x,right:x,top:y,bottom:y};
   const option=action(time,'time','Horario y planes',current=>{
    const resume=!developerAtlas&&!$('playPause').disabled;
    playDesk?.pause();
    openSchedule({marker:current,ref,rect,onRoutine:supportsDaily(current)?()=>editDaily(current,resume):null,getState:()=>({campaign,scene,agendaState}),
     transact:fn=>sessionTransact(fn,{auto:true}),
     onClose:()=>{if(resume&&!document.hidden&&!$('playStart').disabled)$('playStart').click();}});
   });
   if(slots)option.label+=' · '+slots;
  }
 }
 action(sheetItems,'sheet',m.category==='note'?'Leer nota':m.worldCreatureOverrides?.temporary?'Ficha temporal':m.token&&!m.token.playerId?'Ver ficha móvil':'Abrir ficha',current=>openMarkerCard(current));
 if(variantSource(campaign,m))action(sheetItems,'✦','Duplicar con variante',placeVariant);
 const owner=playerForMarker(campaign,m);
 if(owner){
  action(bag,'coins','Monedas',()=>dmChest(campaign.id,owner.id,true));
  action(bag,'bag','Pertenencias',()=>dmChest(campaign.id,owner.id));
 }
 const sourceCampaign=campaign,repKey=markerReputationKey(m);
 let sourceRevision=snapshot.revision;
 if(repKey){
  const reason=el('input'),cid=campaign.id,queue=[];
  reason.type='text';reason.maxLength=500;reason.placeholder='Motivo (opcional)';reason.setAttribute('aria-label','Motivo de reputación');
  reason.onkeydown=e=>{if(e.key!=='Escape')e.stopPropagation()};
  rep.control=reason;
  let score=reputation(campaign,repKey),saving=false,refresh=()=>{};
  rep.summary=()=> 'Reputación  ·  '+signedReputation(score);
  async function flush(){
   if(saving||!queue.length)return;
   if(busy){setTimeout(flush,45);return}
   saving=true;
   try{
    if(activeTool==='linkedSheetPanel'&&!await closeLinkedSheet())throw Error('Cierra la ficha para modificar la reputación.');
    while(queue.length){
     if(campaign.id!==cid||markerReputationKey(latestMarker(m))!==repKey)throw Error('El personaje ha cambiado.');
     const pending=queue.splice(0);
     const ok=await locked(async()=>{
      let next=campaign;
      for(const row of pending)next=changeReputation(next,repKey,row.delta,row.reason,row.day);
      if(next===campaign)return;
      const revision=await writeNarrativeCampaign(db,cid,snapshot.revision,next,'atlas');
      // Keep the wheel and map in place while the DM repeats an adjustment.
      campaign.forjaReputation=next.forjaReputation;
      campaign.forjaReputationLog=next.forjaReputationLog;
      snapshot.revision=sourceRevision=revision;
      drawMarkers();
     });
     if(!ok)throw Error('No se pudo guardar la reputación. Revisa el historial.');
    }
    score=reputation(campaign,repKey);refresh();
   }catch(e){queue.length=0;score=reputation(campaign,repKey);refresh();status(e.message)}
   finally{saving=false}
  }
  for(const delta of [10,1,-1,-10]){
   rep.items.push({icon:signedReputation(delta),label:(delta>0?'Añadir ':'Restar ')+Math.abs(delta)+' de reputación',
    tone:delta>0?'good':'bad',available:()=>score!==Math.sign(delta)*100,
    run:update=>{
     queue.push({delta,reason:reason.value,day:Math.floor(currentAnimationTime()/daySeconds(clockForCampaign(campaign).settings))+1});
     score=Math.max(-100,Math.min(100,score+delta));refresh=update;update();void flush();
    }});
  }
 }
 const sources=m.worldCreatureOverrides?.temporary?[]:treasureSources(campaign,m);
 async function deliver(item,row,recipientId){
  if(busy||sourceCampaign!==campaign||snapshot.revision!==sourceRevision)throw Error('Vuelve a abrir el marcador para actualizar los datos.');
  const kind=campaign.world?.creatures?.includes(item)?'creatures':campaign.entries?.includes(item)?'entries':'markerSheets';
  const player=campaign.players.find(p=>p.id===recipientId);
  const saved=structuredClone(item);
  saved.forjaScale.roll=row.face;
  saved.forjaScale.claimed={...row,recipientId,recipientName:player.characterName||player.name};
  const cid=campaign.id,revision=await saveTreasure(db,[cid,kind,'',item.id],sourceRevision,saved);
  notifyParty(cid,revision);return saved;
 }
 if(sources.length)bag.push({icon:'⚄',label:'Tesoro',run:()=>{
  menu.dispose?.();menu.className='atlas-marker-menu';
  showTreasure(menu,header,sources,el,()=>openMarkerMenu(m,x,y),()=>displayAtlasMenu(menu,x,y),campaign.players||[],deliver);
 }});
 if(m.targetSceneId){const target=markerDestination(m);if(target){const b=action(sheetItems,'↗','Ir a '+(target.name||'escena'),current=>navigate(current.targetSceneId));b.disabled=!!markerRequirements(campaign,m,scene.id).length;}}
 if(m.token){action(sheetItems,'edit','Editar ficha móvil',current=>editMobileToken(current.token));action(sheetItems,'move','Mover ficha',current=>beginPlace({type:'token',token:current.token},current.name));}
 else{action(marker,'edit','Propiedades',current=>select(current));action(marker,'move',m.appearanceId?'Colocar aparición':'Mover marcador',current=>beginPlace(current.appearanceId?{type:'place',appearanceId:current.appearanceId}:{type:'place',markerId:current.id},current.name));}
 const route=animationFor(scene,markerAnimationRef(m));if(route){action(time,route.paused?'▶':'Ⅱ',route.paused?'Reanudar recorrido':'Pausar recorrido',()=>toggleAnimatedRoute(route));action(time,'edit','Editar recorrido',()=>editAnimationRoute(route));}
 function lightPanel(){
  const lightSection=el('section',null,'marker-menu-lights'),head=el('div',null,'marker-menu-light-head');
  head.append(el('strong','Iluminación'));
  const add=el('button','＋ Nueva','marker-menu-light-add');add.type='button';add.onclick=lights[0].run;
  head.append(add);lightSection.append(head);
 for(const l of lighting?.lights.filter(l=>l.tokenId===m.token.id)||[]){const row=el('div',null,'marker-menu-light-row'),swatch=el('span',null,'marker-menu-light-swatch');row.oncontextmenu=e=>openLightMenu(e,l);swatch.style.background=l.color;const label=el('span',l.name);const power=el('button',l.enabled?'Encendida':'Apagada','marker-menu-light-power');power.type='button';power.setAttribute('aria-pressed',String(l.enabled));power.onclick=async()=>{if(busy)return;if(activeTool==='linkedSheetPanel'){closeMarkerMenu();await closeLinkedSheet(()=>toggleLightPower(l.id));return;}power.disabled=true;await toggleLightPower(l.id);if(markerMenu===menu){const live=lighting?.lights.find(x=>x.id===l.id);power.textContent=live?.enabled?'Encendida':'Apagada';power.setAttribute('aria-pressed',String(!!live?.enabled));power.disabled=false;}};const edit=el('button','Editar','marker-menu-light-edit');edit.type='button';
  edit.onclick=()=>{const live=lighting?.lights.find(x=>x.id===l.id);if(!live||busy)return;closeMarkerMenu();if(activeTool==='linkedSheetPanel')closeLinkedSheet(()=>editLight(live,m.token));else editLight(live,m.token)};
  row.prepend(swatch,label,power);lightSection.append(row);}
 if(!lighting?.lights.some(l=>l.tokenId===m.token.id))lightSection.append(el('small','Sin luces vinculadas','marker-menu-muted'));panel(lightSection);
 }
 if(m.token){
  action(lights,'+','Crear luz',current=>editLight(null,current.token));
  lights.push({icon:'edit',label:'Editar luces existentes',run:lightPanel});
  if(lightsOnly){lightPanel();return}
 }
 if(!m.token&&!m.appearanceId)action(marker,'×','Eliminar del Atlas',removeMapMarker).tone='bad';
 const rect=anchor?.getBoundingClientRect();
 const cx=Math.max(0,Math.min(innerWidth,rect?rect.left+rect.width/2:x));
 const cy=Math.max(0,Math.min(innerHeight,rect?rect.top+rect.height/2:y));
 const reach=anchor?.querySelector('.dm-reputation')?.getBoundingClientRect()||rect;
 markerWheel(menu,cx,cy,groups,closeMarkerMenu,markerHealthBar(m),Math.max(25,(reach?.width||0)/2));
}
function tokenLightMenu(token){openMarkerMenu(tokens.find(m=>m.token.id===token.id)||{id:'token:'+token.id,name:token.name,token,icon:token.name.slice(0,2).toUpperCase()},null,null,true);}
document.addEventListener('pointerdown',e=>{if(markerMenu&&!markerMenu.contains(e.target))closeMarkerMenu();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&markerMenu){e.preventDefault();closeMarkerMenu();}});
window.addEventListener('resize',closeMarkerMenu);
$('lightingToggle').onclick=()=>toggleTool('lightingPanel','lights');

for(const b of document.querySelectorAll('[data-dark-reference]'))b.onclick=()=>{if(!lighting||busy)return;$(b.dataset.darkReference).value=String(Math.round(REFERENCE_DARKNESS*100));$('lightEnabled').checked=true;commitAmbient();};
$('applyWideFalloff').onclick=()=>{if(!lighting||busy||!lighting.lights.length)return;if(confirm('¿Aplicar el degradado del 80% a todas las luces de esta escena?'))changeLighting(d=>{for(const light of d.lights)light.falloff=DEFAULT_LIGHT_FALLOFF;});};
$('lightSave').onclick=commitAmbient;
$('lightReset').onclick=()=>{lightDraft=null;syncAmbientControls();paintLight();};
for(const id of ['dayDark','nightDark','dmDark']){$(id).oninput=previewAmbient;$(id).onchange=commitAmbient;}
$('lightEnabled').onchange=commitAmbient;$('lightMode').onchange=commitAmbient;$('lightFog').onchange=commitAmbient;
for(const b of document.querySelectorAll('[data-light-preset]'))b.onclick=()=>{if(!lighting||busy)return;$('lightMode').value=b.dataset.lightPreset;$('lightEnabled').checked=true;commitAmbient();};
const QUICK_LIGHTS={torch:{name:'Antorcha',radius:.1,color:'#ffc66d',intensity:1,flicker:true,flickerLevel:'medium'},fire:{name:'Hoguera',radius:.18,color:'#ff984d',intensity:1,flicker:true,flickerLevel:'strong'},lantern:{name:'Farol',radius:.13,color:'#ffe6ad',intensity:.95,flicker:true,flickerLevel:'subtle'},magic:{name:'Luz fría',radius:.15,color:'#a2d9ff',intensity:1,flicker:false,flickerLevel:'off'}};
function filterLights(){$('applyWideFalloff').disabled=!lighting?.lights.length;const filter=$('lightFilter').value,search=$('lightSearch').value.toLocaleLowerCase().trim();let count=0;for(const row of $('lightList').children){row.hidden=(filter!=='all'&&row.dataset.kind!==filter)||(search&&!row.textContent.toLocaleLowerCase().includes(search));if(!row.hidden)count++;}$('lightEmpty').hidden=count>0;$('lightEmpty').textContent=lighting?.lights.length?'No hay luces con este filtro.':'Todavía no hay luces. Elige un tipo y pulsa en el mapa.';}
$('lightFilter').onchange=filterLights;$('lightSearch').oninput=filterLights;
for(const b of document.querySelectorAll('[data-quick-light]'))b.onclick=()=>{if(!scene||busy)return;const preset=QUICK_LIGHTS[b.dataset.quickLight];if(!preset)return;beginPlace({type:'lightPoint',light:{...preset,iconType:b.dataset.quickLight,id:crypto.randomUUID(),x:.5,y:.5,tokenId:null,falloff:DEFAULT_LIGHT_FALLOFF,enabled:true,when:'always'}},preset.name+' · clic para colocar o arrastra para ajustar el radio');};
$('lightNew').onclick=()=>editLight(null,null,'fixed');$('mobileLightNew').onclick=()=>editLight(null,null,'mobile');
$('wallNew').onclick=()=>{if(!scene||busy)return;lightDialog('Nuevo obstáculo',[{key:'kind',label:'Tipo',options:[['wall','Pared'],['door','Puerta'],['window','Ventana'],['secret','Puerta secreta']],value:'wall'}],({kind})=>beginPlace({type:'wallPoint',wall:{id:crypto.randomUUID(),kind,open:false}},'primer extremo del obstáculo'));};
$('darkvisionNew').onclick=()=>{if(!scene||busy)return;const tokenId=$('observer').value;if(!tokenId){status('Selecciona una ficha móvil como observador.');return;}lightDialog('Visión en oscuridad',[{key:'radius',label:'Radio (% del lado menor)',type:'number',min:.5,max:200,step:.5,value:(lighting?.darkvision.find(v=>v.tokenId===tokenId)?.radius??.15)*100}],({radius})=>changeLighting(d=>{d.darkvision=d.darkvision.filter(v=>v.tokenId!==tokenId);d.enabled=true;d.darkvision.push({id:crypto.randomUUID(),tokenId,radius:radius/100});}));};
$('visionPreview').onchange=()=>{stage.dataset.visionPreview=String($('visionPreview').checked);if(lighting)refreshAmbientLabels(lightDraft||lighting);drawLightingHandles();paintLight();};
$('observer').onchange=paintLight;
let oracleRefreshPending=0,oracleRefreshCampaign=null;
window.addEventListener('storage',e=>{if(e.key!=='forja-oracle-saved'||!campaign)return;try{const info=JSON.parse(e.newValue);if(info.campaignId===campaign.id){oracleRefreshCampaign=campaign.id;oracleRefreshPending=Math.max(oracleRefreshPending,info.revision||0);if(!document.hidden)refreshOracleLibrary();}}catch{}});
async function refreshOracleLibrary(){if(oracleRefreshCampaign&&campaign?.id!==oracleRefreshCampaign){oracleRefreshPending=0;oracleRefreshCampaign=null;}if(!oracleRefreshPending||!campaign||!scene||document.hidden||busy||placing||pan||draggingMapPoint||lightDraft||activeTool==='linkedSheetPanel')return;if(snapshot?.revision>=oracleRefreshPending){oracleRefreshPending=0;return;}const expected=oracleRefreshPending;rememberView();if(await locked(()=>load(campaign.id,scene.id,selected))&&oracleRefreshPending===expected)oracleRefreshPending=0;}
window.addEventListener('focus',refreshOracleLibrary);
setInterval(()=>{if(oracleRefreshPending)refreshOracleLibrary();},1200);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){paintLight();scheduleAnimationFrame();refreshOracleLibrary();}});

// A regular clock tick must not re-open the map or close the selected tool.
function clockMapSignature(c){
 const {forjaTime,gameCalendar,...rest}=c;return JSON.stringify(rest);
}
function clockAppearances(c,doc,sid){
 try{return sid?JSON.stringify([cycleKey(c,sid),doc?appearanceMarkers(c,doc.document.appearances,sid):[],...markerHours(c,sid)]):'';}catch{return null;}
}
const sessionTransact=async(fn,{auto=false}={})=>{
 if(busy||!campaign)return false;const id=campaign.id,sid=scene?.id,selection=selected;rememberView();let ok=false;
 await locked(async()=>{
  const before=campaign,oldAgenda=agendaState;
  await fn(db,id,snapshot.revision);
  if(auto){
   const next=await readCandidateProfile(db),c=next.profile.campaigns.find(x=>x.id===id);
   let doc=null;try{doc=campaignDocument(next.profile,id);}catch{}
   if(c&&clockMapSignature(before)===clockMapSignature(c)&&clockAppearances(before,oldAgenda,sid)===clockAppearances(c,doc,sid)){
    snapshot=next;campaign=c;scene=chooseScene(c,sid);agendaState=doc;animationPositionTime=null;if(lighting)showAmbientLevel(lightDraft||lighting);if(scene&&campaign.forjaDailyRoutes?.length&&routineState!==JSON.stringify(routineSignature(campaign,scene.id))){layerGroups(refreshPoints(campaign));drawMarkers()}paintLight();scheduleAnimationFrame();
   }else await load(id,sid,selection);
  }else await load(id,sid,selection);
  ok=true;
 });
 return ok;
};
playDesk=createPlayDesk({finishBattle:developerAtlas?null:()=>battleDesk?.finish(),showTool:setTool,getState:()=>({db,snapshot,campaign,scene,busy,placing,pan:pan||draggingMapPoint}),status,transact:sessionTransact,navigate});
if(!developerAtlas){
 missionTracker=createMissionTracker({
  getState:()=>({campaign,scene,busy}),pause:()=>playDesk.pause(),
  open:q=>openLinkedSheet(fichaUrl('missions',q.id),q.title||'Misión'),
  transact:async fn=>{
   if(activeTool==='linkedSheetPanel'&&!await closeLinkedSheet())return false;
   return sessionTransact(fn,{auto:true});
  }
 });
 battleDesk=createBattleDesk({getState:()=>({campaign,scene,busy,visible,tokens}),showTool:setTool,drawMarkers,pause:()=>playDesk.pause(),transact:sessionTransact,navigate,status});
 const top=document.querySelector('.atlas-topline'),hud=$('playHud'),controls=$('playControls'),clock=document.querySelector('.atlas-clock-mini');
 const sceneButton=$('playScenesToggle');sceneButton.hidden=false;top.insertBefore(sceneButton,top.firstChild);top.insertBefore($('playCombatOpen'),$('projectOpen'));
 const more=$('playTimeOptions'),timeMenu=more.querySelector('.play-time-menu');timeMenu.append($('playActivity').closest('label'),...['play15','playHour','playFour','playRest','playDawn','playDusk','advancedClock'].map($));
 top.insertBefore($('playSidebar'),$('projectOpen'));for(const b of document.querySelectorAll('[data-desk-shortcut]'))top.insertBefore(b,$('projectOpen'));top.insertBefore($('playFocus'),$('projectOpen'));
 controls.append(more);hud.append(clock,controls);hud.hidden=false;
 const syncSceneRail=()=>{sceneButton.setAttribute('aria-expanded',String(!$('workspace').classList.contains('scenes-folded')));requestAnimationFrame(()=>resizeMap(true));};
 $('sceneRailToggle').addEventListener('click',syncSceneRail);sceneButton.onclick=()=>$('sceneRailToggle').click();$('sceneRailToggle').click();
 window.addEventListener('forja-drawer-open',()=>playDesk.pause());
 if(typeof BroadcastChannel==='function'){
  const channel=new BroadcastChannel('forja-party-change');
  channel.onmessage=({data})=>{if(data?.campaignId===campaign?.id&&data.revision>snapshot?.revision)notifyParty(data.campaignId,data.revision)};
 }
 window.addEventListener('forja-player-xp-changed',async e=>{if(e.detail.campaignId!==campaign?.id||!db)return;try{const next=await readCandidateProfile(db);if(next.revision>=snapshot.revision){snapshot=next;campaign=next.profile.campaigns.find(c=>c.id===campaign.id)||campaign;scene=chooseScene(campaign,scene?.id);playDesk.render();battleDesk.render();}}catch(e){status('Recarga el Atlas: '+e.message);}});
}
async function refreshRoster({campaignId,revision}){
 if(campaignId!==campaign?.id||!db||snapshot?.revision>revision)return;
 if(busy||draggingMapPoint){setTimeout(()=>refreshRoster({campaignId,revision}),150);return}
 closeMarkerMenu();rememberView();
 await load(campaignId,scene?.id,selected);
 projection?.refreshLighting();
}
const rosterChanged=detail=>void refreshRoster(detail).catch(err=>status(err.message));
window.addEventListener('forja-roster-change',e=>rosterChanged(e.detail));
if(typeof BroadcastChannel==='function'){
 const updates=new BroadcastChannel('forja-roster');
 updates.onmessage=e=>rosterChanged(e.data);
}
async function applyProjectedMove(op){
 if(op.type!=='token')return operate(op);
 // Keep the drop visible until the committed token replaces the preview.
 const draft={id:op.token.id,position:{x:op.token.x,y:op.token.y}};
 paintPlayerDrag(draft);
 try{return await operate(op,{tokenDrop:true})}
 finally{if(remoteDrags.get(draft.id)===draft)paintPlayerDrag(null,draft.id)}
}
projection=createProjection({liveSeconds:currentAnimationTime,paintPlayerDrag,showTool:setTool,getTool:()=>activeTool,loadPortrait:id=>portraitCache.get(id),getState:()=>({db,campaign,routeTime:routineClock()?.forjaTime?.seconds,scene:scene?{...scene,imageId:mapVersion(campaign,scene)}:null,snapshot,image:img,imageId:loadedImageId,busy}),move:applyProjectedMove});
const initialParams=new URLSearchParams(location.search);
const restoringScene=performance.getEntriesByType('navigation')[0]?.type==='reload';
setTool('');await locked(()=>load(initialParams.get('campaign'),initialParams.get('scene'),null,restoringScene));

// A book can prepare placement, but a map click is still required to save.
const fromBook=initialParams.get('bookMarker');
if(fromBook&&campaign&&scene&&campaign.id===initialParams.get('campaign')){
 const clean=new URL(location.href);clean.searchParams.delete('bookMarker');
 history.replaceState(history.state,'',clean);
 try{
  const [kind,id]=JSON.parse(sessionStorage.getItem('forja-marker:'+fromBook)||'[]');
  sessionStorage.removeItem('forja-marker:'+fromBook);
  if(['entry','creature','character','organisation'].includes(kind)&&typeof id==='string'){
   setMarkerCreateMode('source');
   $('newMarkerSource').value=JSON.stringify([kind,id]);
   const source=markerSource();
   if(source.row){
    $('newMarkerSource').dispatchEvent(new Event('change'));
    $('newMarkerVisibility').value='dm';
    $('newMarkerEntry').value='';
    $('markerCreate').requestSubmit();
   }else status('No se encuentra la ficha elegida en esta campaña.');
  }
 }catch{status('No se pudo preparar el marcador del libro.');}
}
