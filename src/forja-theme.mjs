/* One shell and theme for private candidate screens. No campaign writes. */
const key='forja-candidate-theme-v1';
let theme='dark';
try{if(localStorage.getItem(key)==='light')theme='light';}catch{}
const page=location.pathname.split('/').pop()||'index.html';
const devRoutes=[['index.html','Inicio'],['forja-entities.html','Cuaderno y Mundo'],['forja-history.html','Historia'],['forja-boards.html','Tramas'],['forja-agenda.html','Agendas'],['forja-clock.html','Tiempo y calendario'],['forja-narrative.html','Reglas'],['forja-generator.html','Generador'],['forja-db-lab.html','Datos y copias']];
const sessionRoutes=[['forja-session.html','Atlas'],['forja-combat.html','Combate'],['forja-clock.html','Tiempo y calendario'],['forja-agenda.html','Agendas'],['forja-entities.html','Fichas']];
const routes=new Set([...devRoutes,...sessionRoutes].map(([file])=>file));
const session=['forja-session.html','forja-combat.html'].includes(page);
function make(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;}
function anchor(file,label,current=false){const a=make('a','',label);a.href='./'+file;if(current)a.setAttribute('aria-current','page');return a;}
const shell=document.querySelector('[data-forja-shell]');
if(shell){
 const inner=make('div','f-shell-inner'),brand=anchor('index.html','');brand.className='f-brand';const img=make('img');img.src='./assets/icon.svg';img.alt='';brand.append(img,document.createTextNode('La Forja del Narrador'));inner.append(brand);
 const modes=make('nav','f-modes');modes.setAttribute('aria-label','Modos');modes.append(anchor('index.html','DM Desarrollador',!session),anchor('forja-session.html','DM Partida',session),anchor('forja-player-preview.html','Jugador'));inner.append(modes);
 const b=make('button','f-theme','Tema claro');b.type='button';b.setAttribute('data-forja-theme-toggle','');inner.append(b);
 const nav=make('nav','f-nav');nav.setAttribute('aria-label',session?'Herramientas de partida':'Herramientas de desarrollo');
 for(const [file,label] of session?sessionRoutes:devRoutes)nav.append(anchor(file,label,page===file));
 const notice=make('p','f-notice',session?'Área privada del DM. Abre la pantalla del jugador desde la proyección autorizada.':'Entorno candidato · Usa una copia de seguridad. La instalación original no se modifica.');
 const scope=make('span','f-scope');scope.id='forjaScope';notice.append(scope);
 shell.replaceChildren(inner,nav,notice);
 const main=document.querySelector('main')||document.querySelector('header');if(main){main.id ||= 'forjaMain';main.tabIndex=-1;const skip=anchor(page,'Saltar al contenido');skip.href='#'+main.id;skip.className='f-skip';shell.prepend(skip);}
}
const button=document.querySelector('[data-forja-theme-toggle]');
function apply(){
 document.documentElement.dataset.forjaTheme=theme;
 if(document.body.dataset.page==='dungeon')document.documentElement.dataset.theme=theme;
 if(button){button.textContent=theme==='dark'?'Tema claro':'Tema oscuro';button.setAttribute('aria-pressed',String(theme==='light'));}
}
apply();
button?.addEventListener('click',()=>{theme=theme==='dark'?'light':'dark';try{localStorage.setItem(key,theme);}catch{}apply();});
window.addEventListener('storage',e=>{if(e.key===key){theme=e.newValue==='light'?'light':'dark';apply();}});
const baseLinks=new WeakMap();
export function syncCampaignNavigation(campaignId,label='',sceneId=''){
 const scope=document.getElementById('forjaScope');if(scope)scope.textContent=campaignId?' · Campaña: '+(label||campaignId):'';
 for(const a of document.querySelectorAll('a[href]')){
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
  a.href='./'+file+(params.size?'?'+params:'');
 }
}
