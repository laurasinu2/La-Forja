import {mountRoleGate,lockDM} from './role-gate.mjs';
import {mountCampaignDrawer} from './campaign-drawer.mjs';
/* One shell and theme for private candidate screens. No campaign writes. */
const key='forja-candidate-theme-v1';
let theme='dark';
try{if(localStorage.getItem(key)==='light')theme='light';}catch{}
const page=location.pathname.split('/').pop()||'index.html';
const devRoutes=[['index.html','Inicio'],['forja-entities.html','Cuaderno','notebook'],['forja-entities.html','Mundo','world'],['forja-session.html','Atlas'],['forja-history.html','Historia'],['forja-lore.html','Lore'],['forja-entities.html','Misiones','missions'],['forja-boards.html','Tramas'],['forja-agenda.html','Agendas'],['forja-clock.html','Tiempo y calendario'],['forja-narrative.html','Reglas'],['forja-generator.html','Generador'],['forja-db-lab.html','Datos y copias']];
const sessionRoutes=[['forja-session.html','Atlas'],['forja-combat.html','Combate'],['forja-entities.html','Misiones','missions'],['forja-entities.html','Cuaderno','notebook'],['forja-entities.html','Mundo','world'],['forja-clock.html','Tiempo y calendario'],['forja-agenda.html','Agendas'],['forja-entities.html','Fichas'],['forja-lore.html','Lore']];
const routes=new Set([...devRoutes,...sessionRoutes].map(([file])=>file));
const session=(page==='forja-session.html'&&new URLSearchParams(location.search).get('mode')!=='desarrollador')||page==='forja-combat.html'||new URLSearchParams(location.search).get('mode')==='partida'&&['forja-clock.html','forja-agenda.html','forja-entities.html','forja-lore.html'].includes(page);
function make(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;}
function anchor(file,label,current=false){const a=make('a','',label);a.href='./'+file;if(current)a.setAttribute('aria-current','page');return a;}
const modeTargets=new Map();
const shell=document.querySelector('[data-forja-shell]');let drawer=null,campaignSelect=null;
if(shell&&document.documentElement.dataset.atlasSheet!=='true'){
 const inner=make('div','f-shell-inner'),brand=anchor('index.html','');brand.className='f-brand';const img=make('img');img.src='./assets/icon.svg';img.alt='';const brandName=make('span','f-brand-name','La Forja del Narrador');brand.append(img,brandName);inner.append(brand);
 const modes=make('div','f-modes');const mode=make('select');mode.id='dmMode';mode.setAttribute('aria-label','Modo de DM');mode.add(new Option('DM Desarrollador','index.html'));mode.add(new Option('DM Partida','forja-session.html'));mode.value=session?'forja-session.html':'index.html';mode.onchange=()=>location.assign(modeTargets.get(mode.value)||('./'+mode.value));modes.append(mode);inner.append(modes);
 // Keep each screen's existing select and its handlers; only move it into the common bar.
 const campaignId=page==='index.html'?'devSelect':page==='forja-history.html'?'historyCampaign':'campaign';
 campaignSelect=document.getElementById(campaignId);
 if(campaignSelect?.tagName==='SELECT'){
  const previous=campaignSelect.closest('label'),wrap=make('div','f-campaign-switcher');
  campaignSelect.setAttribute('aria-label','Campaña activa');campaignSelect.title='Cambiar campaña';
  wrap.append(campaignSelect);if(previous&&!previous.querySelector('input,select,button,textarea'))previous.remove();
  inner.append(wrap);
 }
 const b=make('button','f-theme','Tema claro');b.type='button';b.setAttribute('data-forja-theme-toggle','');inner.append(b);const exit=make('button','f-theme','Salir');exit.type='button';exit.id='dmExit';exit.title='Salir';exit.setAttribute('aria-label','Salir');exit.textContent='↪';exit.onclick=lockDM;inner.append(exit);drawer=mountCampaignDrawer({session,lockDM});inner.insertBefore(drawer.trigger,b);
 const nav=make('nav','f-nav');nav.setAttribute('aria-label',session?'Herramientas de partida':'Herramientas de desarrollo');
 for(const [file,label,library] of session?sessionRoutes:devRoutes){const a=anchor(file,label,page===file&&(file!=='forja-entities.html'||(new URLSearchParams(location.search).get('library')||'')===(library||'')));if(library){a.dataset.library=library;a.href='./'+file+'?library='+library;}if(!session&&file==='forja-session.html')a.dataset.devAtlas='true';nav.append(a);}
 const notice=make('p','f-notice',session?'Área privada del DM. Abre la pantalla del jugador desde la proyección autorizada.':'Entorno candidato · Usa una copia de seguridad. La instalación original no se modifica.');
 const scope=make('span','f-scope');scope.id='forjaScope';notice.append(scope);
 inner.insertBefore(nav,modes);shell.replaceChildren(inner,notice);
 const main=document.querySelector('main')||document.querySelector('header');if(main){main.id ||= 'forjaMain';main.tabIndex=-1;const skip=anchor(page,'Saltar al contenido');skip.href='#'+main.id;skip.className='f-skip';shell.prepend(skip);}
}
const button=document.querySelector('[data-forja-theme-toggle]');
function apply(){
 document.documentElement.dataset.forjaTheme=theme;
 if(document.body.dataset.page==='dungeon')document.documentElement.dataset.theme=theme;
 if(button){const label=theme==='dark'?'Tema claro':'Tema oscuro';button.textContent=shell?'◐':label;button.title=label;button.setAttribute('aria-label',label);button.setAttribute('aria-pressed',String(theme==='light'));}
}
apply();
button?.addEventListener('click',()=>{theme=theme==='dark'?'light':'dark';try{localStorage.setItem(key,theme);}catch{}apply();});
window.addEventListener('storage',e=>{if(e.key===key){theme=e.newValue==='light'?'light':'dark';apply();}});
const baseLinks=new WeakMap(),incoming=new URLSearchParams(location.search);let navigationCampaign=incoming.get('campaign')||'',navigationScene=incoming.get('scene')||'';
export function syncCampaignNavigation(campaignId,label='',sceneId=''){
 if(navigationCampaign!==campaignId){navigationCampaign=campaignId;navigationScene='';}
 if(sceneId)navigationScene=sceneId;else if(session)sceneId=navigationScene;
 for(const file of ['index.html','forja-session.html']){const p=new URLSearchParams();if(campaignId)p.set('campaign',campaignId);if(file==='forja-session.html'&&sceneId)p.set('scene',sceneId);modeTargets.set(file,'./'+file+(p.size?'?'+p:''));}
 drawer?.setScope(campaignId,sceneId);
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
  if(session&&['forja-clock.html','forja-agenda.html','forja-entities.html','forja-lore.html'].includes(file)){params.set('mode','partida');if(sceneId)params.set('scene',sceneId);}if(!session&&file==='forja-session.html')params.set('mode','desarrollador');
  a.href='./'+file+(params.size?'?'+params:'');
 }
}

mountRoleGate();

// Resume pending folder backups after navigating between private candidate tools.
if(!new URLSearchParams(location.search).has('sheet'))import('./board-backup.mjs').then(m=>m.startBoardsBackup()).catch(()=>{});
