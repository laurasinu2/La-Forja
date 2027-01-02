import {mountRoleGate,lockDM} from './role-gate.mjs';
import {mountCampaignDrawer} from './campaign-drawer.mjs?v=23122026';
/* One shell and theme for private candidate screens. No campaign writes. */
const key='forja-candidate-theme-v1';
let theme='dark';
try{if(localStorage.getItem(key)==='light')theme='light';}catch{}
const page=location.pathname.split('/').pop()||'index.html';
const devRoutes=[['index.html','Inicio'],['forja-entities.html','Cuaderno','notebook'],['forja-entities.html','Mundo','world'],['forja-session.html','Atlas'],['forja-history.html','Historia'],['forja-lore.html','Lore'],['forja-entities.html','Misiones','missions'],['forja-boards.html','Tramas'],['forja-agenda.html','Agendas'],['forja-clock.html','Tiempo y calendario'],['forja-narrative.html','Reglas'],['forja-generator.html','Generador'],['forja-db-lab.html','Datos y copias']];
const sessionRoutes=[['forja-session.html','Atlas'],['forja-combat.html','Combate'],['forja-entities.html','Misiones','missions'],['forja-entities.html','Cuaderno','notebook'],['forja-entities.html','Mundo','world'],['forja-clock.html','Tiempo y calendario'],['forja-agenda.html','Agendas'],['forja-entities.html','Fichas'],['forja-lore.html','Lore']];
const routes=new Set([...devRoutes,...sessionRoutes].map(([file])=>file));routes.add('forja-oracle.html');
const session=(page==='forja-session.html'&&new URLSearchParams(location.search).get('mode')!=='desarrollador')||page==='forja-combat.html'||new URLSearchParams(location.search).get('mode')==='partida'&&['forja-clock.html','forja-agenda.html','forja-entities.html','forja-lore.html','forja-oracle.html'].includes(page);
function make(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;}
function anchor(file,label,current=false){const a=make('a','',label);a.href='./'+file;if(current)a.setAttribute('aria-current','page');return a;}
const modeTargets=new Map();
const shell=document.querySelector('[data-forja-shell]');let drawer=null,campaignSelect=null;
if(shell&&document.documentElement.dataset.atlasSheet!=='true'){
 const inner=make('div','f-shell-inner'),brand=anchor('index.html','');brand.className='f-brand';const img=make('img');img.src='./assets/icon.svg';img.alt='';const brandName=make('span','f-brand-name','La Forja del Narrador');brand.append(img,brandName);inner.append(brand);
 const mode=make('select');mode.id='dmMode';mode.setAttribute('aria-label','Modo de DM');mode.add(new Option('DM Desarrollador','index.html'));mode.add(new Option('DM Partida','forja-session.html'));mode.value=session?'forja-session.html':'index.html';mode.onchange=()=>location.assign(modeTargets.get(mode.value)||('./'+mode.value));
 // Keep each screen's existing select and handlers; move it into the drawer.
 const campaignId=page==='index.html'?'devSelect':page==='forja-history.html'?'historyCampaign':'campaign';
 campaignSelect=document.getElementById(campaignId);
 if(campaignSelect?.tagName==='SELECT'){
  const previous=campaignSelect.closest('label');
  campaignSelect.setAttribute('aria-label','Campaña activa');campaignSelect.title='Cambiar campaña';
  campaignSelect.remove();if(previous&&!previous.querySelector('input,select,button,textarea'))previous.remove();
 }
 drawer=mountCampaignDrawer({session,lockDM,modeSelect:mode,campaignSelect:campaignSelect?.tagName==='SELECT'?campaignSelect:null});inner.append(drawer.trigger);
 const nav=make('nav','f-nav');nav.setAttribute('aria-label',session?'Herramientas de partida':'Herramientas de desarrollo');
 for(const [file,label,library] of session?sessionRoutes:devRoutes){const a=anchor(file,label,page===file&&(file!=='forja-entities.html'||(new URLSearchParams(location.search).get('library')||'')===(library||'')));if(library){a.dataset.library=library;a.href='./'+file+'?library='+library;}if(!session&&file==='forja-session.html')a.dataset.devAtlas='true';nav.append(a);}
 // A normal click on the current tool should keep the running screen.
 nav.addEventListener('click',event=>{
  if(event.button!==0||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  const link=event.target.closest('a[aria-current="page"]');
  if(link&&!link.target&&!link.hasAttribute('download'))event.preventDefault();
 });
 // Warm the next document only on intent. Never run its scripts or start
 // another projection, clock or cloud worker in the background.
 const warmed=new Set();
 function warm(event){
  const a=event.target.closest('a[href]');
  if(!a||a.hasAttribute('aria-current')||navigator.connection?.saveData||!navigator.onLine)return;
  if(a.dataset.library&&page==='forja-entities.html'&&new URLSearchParams(location.search).has('library'))return;
  if(navigator.serviceWorker?.controller||warmed.has(a.href))return;
  warmed.add(a.href);
  const hint=make('link');hint.rel='prefetch';hint.as='document';hint.href=a.href;document.head.append(hint);
 }
 nav.addEventListener('pointerover',warm);nav.addEventListener('focusin',warm);
 if(page!=='index.html'&&window.top===window&&window.isSecureContext&&'serviceWorker' in navigator){
  window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}),{once:true});
 }
 const notice=make('p','f-notice',session?'Área privada del DM. Abre la pantalla del jugador desde la proyección autorizada.':'Entorno candidato · Usa una copia de seguridad. La instalación original no se modifica.');
 const scope=make('span','f-scope');scope.id='forjaScope';notice.append(scope);
 inner.insertBefore(nav,drawer.trigger);shell.replaceChildren(inner,notice);
 const main=document.querySelector('main')||document.querySelector('header');if(main){main.id ||= 'forjaMain';main.tabIndex=-1;const skip=anchor(page,'Saltar al contenido');skip.href='#'+main.id;skip.className='f-skip';shell.prepend(skip);}
}
const button=drawer?.themeButton||document.querySelector('[data-forja-theme-toggle]');
function apply(){
 document.documentElement.dataset.forjaTheme=theme;
 if(document.body.dataset.page==='dungeon')document.documentElement.dataset.theme=theme;
 if(button){const label=theme==='dark'?'Tema claro':'Tema oscuro';button.textContent=drawer?(theme==='dark'?'☾ Oscuro':'☀ Claro'):label;button.title=label;button.setAttribute('aria-label',label);button.setAttribute('aria-pressed',String(theme==='light'));}
}
apply();
button?.addEventListener('click',()=>{theme=theme==='dark'?'light':'dark';try{localStorage.setItem(key,theme);}catch{}apply();});
window.addEventListener('storage',e=>{if(e.key===key){theme=e.newValue==='light'?'light':'dark';apply();}});
const baseLinks=new WeakMap(),incoming=new URLSearchParams(location.search);let navigationCampaign=incoming.get('campaign')||'',navigationScene=incoming.get('scene')||'';
export function syncCampaignNavigation(campaignId,label='',sceneId=''){
 if(navigationCampaign!==campaignId){navigationCampaign=campaignId;navigationScene='';}
 if(sceneId)navigationScene=sceneId;else if(session)sceneId=navigationScene;
 for(const file of ['index.html','forja-session.html']){const p=new URLSearchParams();if(campaignId)p.set('campaign',campaignId);if(file==='forja-session.html'&&sceneId)p.set('scene',sceneId);modeTargets.set(file,'./'+file+(p.size?'?'+p:''));}
 drawer?.setScope(campaignId,sceneId,label);
 const scope=document.getElementById('forjaScope');if(scope)scope.textContent=campaignSelect?'':campaignId?' · Campaña: '+(label||campaignId):'';
 for(const a of document.querySelectorAll('a[href]')){if(a.closest('#campaignDrawer'))continue;
  if(a.dataset.devAtlas){const p=new URLSearchParams({mode:'desarrollador'});if(campaignId)p.set('campaign',campaignId);if(sceneId)p.set('scene',sceneId);a.href='./forja-session.html?'+p;continue;}
  if(a.dataset.library){const p=new URLSearchParams({library:a.dataset.library});if(campaignId)p.set('campaign',campaignId);if(session){p.set('mode','partida');if(sceneId)p.set('scene',sceneId);}a.href='./forja-entities.html?'+p;continue;}
  let file=baseLinks.get(a);
  if(!file){
   const raw=a.getAttribute('href'),match=/^\.\/(index|forja(?:-[a-z-]+)?)\.html$/.exec(raw||'');
   if(!match)continue;
   file=match[1]==='forja'?'index.html':match[1]+'.html';
   if(!routes.has(file)||file==='forja-db-lab.html')continue;
   baseLinks.set(a,file);
  }
  const params=new URLSearchParams();if(campaignId)params.set('campaign',campaignId);
  if(campaignId&&sceneId&&['forja-session.html','forja-combat.html'].includes(file))params.set('scene',sceneId);
  if(session&&['forja-clock.html','forja-agenda.html','forja-entities.html','forja-lore.html','forja-oracle.html'].includes(file)){params.set('mode','partida');if(sceneId)params.set('scene',sceneId);}if(!session&&file==='forja-session.html')params.set('mode','desarrollador');
  a.href='./'+file+(params.size?'?'+params:'');
 }
}

if(!document.querySelector('link[rel~="icon"]')){
 const icon=document.createElement('link');
 icon.rel='icon';icon.type='image/svg+xml';icon.href='./assets/forja-mark.svg';
 document.head.append(icon);
}
mountRoleGate();

// Resume pending folder backups after navigating between private candidate tools.
if(!new URLSearchParams(location.search).has('sheet'))import('./board-backup.mjs').then(m=>m.startBoardsBackup()).catch(()=>{});

// The cloud working copy starts only after the local DM gate is unlocked.
if(!new URLSearchParams(location.search).has('sheet'))import('./cloud-sync-ui.mjs?v=campaign-manage-1').then(m=>m.startCloudUI()).catch(()=>{});
