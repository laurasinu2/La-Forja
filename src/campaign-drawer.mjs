import {xpProgress,nextLevelXP} from './dnd-encounter.mjs';
/* Private campaign controls and shortcuts. No campaign writes. */
import {openForjaDB,readCandidateProfile,candidateRevision,listRecords,updateRecord} from './forja-db.mjs';
import {entityKey} from './entities.mjs';
const element=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;};
export function mountCampaignDrawer({session,lockDM,modeSelect=null,campaignSelect=null}){
 let scope='',scene='',campaignLabel='',generation=0;
 const css=element('link');css.rel='stylesheet';css.href='./src/campaign-drawer.css?v=23122026';document.head.append(css);
 const d=element('dialog',undefined,'campaign-drawer');d.id='campaignDrawer';d.setAttribute('aria-labelledby','drawerTitle');
 const header=element('header',undefined,'drawer-header'),brand=element('div',undefined,'drawer-heading'),crest=element('img');crest.src='./assets/icon.svg';crest.alt='';const title=element('h2','Panel del DM');title.id='drawerTitle';brand.append(crest,title);
 const close=element('button','×','drawer-close');close.type='button';close.setAttribute('aria-label','Cerrar panel lateral');close.onclick=()=>d.close();header.append(brand,close);d.append(header);
 const body=element('div',undefined,'drawer-body');d.append(body);
 function section(label,cls=''){const s=element('section',undefined,'drawer-section '+cls),h=element('h3',label);s.append(h);body.append(s);return s;}
 const controls=section('Campaña','drawer-campaign');
 const controlFields=element('div',undefined,'drawer-controls');
 function field(label,select){const l=element('label',undefined,'drawer-field');l.append(element('span',label),select);controlFields.append(l);}
 const name=element('p','Sin campaña seleccionada','drawer-campaign-name');name.id='drawerCampaignName';
 if(campaignSelect)field('Campaña activa',campaignSelect);else controls.append(name);
 if(modeSelect)field('Modo de trabajo',modeSelect);
 controls.append(controlFields);
 // Existing selects retain all of their original IDs, options and handlers.
 const quick=section('Accesos rápidos'),links=element('div',undefined,'drawer-action-grid');quick.append(links);
 const playerSection=element('section',undefined,'drawer-section drawer-players-section'),playerHead=element('div',undefined,'drawer-section-head'),playerTitle=element('h3','Jugadores'),count=element('span','','drawer-count'),add=element('a','+ Jugador','drawer-add-player'),list=element('div',undefined,'drawer-player-list');
 add.id='drawerPlayerAdd';list.id='drawerPlayers';const playerLabel=element('div',undefined,'drawer-player-heading');playerLabel.append(playerTitle,count);playerHead.append(playerLabel,add);playerSection.append(playerHead,list);body.append(playerSection);
 const recovery=section('Datos y recuperación'),rLinks=element('div',undefined,'drawer-action-grid');recovery.append(rLinks);
 const cloud=section('OneDrive','drawer-cloud');const cloudStatus=element('p','Sincronización de campañas','drawer-cloud-status');cloudStatus.id='drawerCloudStatus';cloudStatus.setAttribute('role','status');const cloudSync=element('button','⟳ Sincronizar ahora','drawer-cloud-sync');cloudSync.id='drawerCloudSync';cloudSync.type='button';cloudSync.hidden=true;cloudSync.disabled=true;const cloudOpen=element('a','Configurar carpeta de trabajo','drawer-link');cloudOpen.href='./forja-db-lab.html#cloudSyncPanel';cloud.append(cloudStatus,cloudSync,cloudOpen);
 const footer=element('footer',undefined,'drawer-footer'),pref=element('div',undefined,'drawer-preference'),prefLabel=element('div');prefLabel.append(element('strong','Apariencia'),element('small','Tema de la interfaz'));
 const themeButton=element('button','Tema','drawer-theme-toggle');themeButton.type='button';themeButton.setAttribute('data-forja-theme-toggle','');pref.append(prefLabel,themeButton);
 const exit=element('button','↪  Salir del modo DM','drawer-exit');exit.type='button';exit.id='dmExit';exit.onclick=()=>{d.close();lockDM();};footer.append(pref,exit);d.append(footer);
 document.body.append(d);
 function url(file,id,extra={}){const p=new URLSearchParams(extra);if(id)p.set('campaign',id);return './'+file+(p.size?'?'+p:'');}
 function shortcut(host,icon,label,file,id,extra={}){
  const a=element('a',undefined,'drawer-link');a.href=url(file,id,extra);a.dataset.drawerLink='true';const mark=element('span',icon,'drawer-link-icon');mark.setAttribute('aria-hidden','true');a.append(mark,element('span',label,'drawer-link-label'));
  const current=location.pathname.split('/').pop()||'index.html',params=new URLSearchParams(location.search);
  if(current===file&&(!extra.library||params.get('library')===extra.library)&&(!extra.trash||params.get('trash')===extra.trash)&&(!extra.create||params.get('create')===extra.create)&&!(file==='forja-entities.html'&&!extra.library&&!extra.trash&&params.has('library')))a.setAttribute('aria-current','page');
  host.append(a);return a;
 }
 function drawLinks(id){
  links.replaceChildren();rLinks.replaceChildren();const mode=session?{mode:'partida',...(scene?{scene}:{})}:{};
  shortcut(links,'⌂','Inicio','index.html',id);
  shortcut(links,'⌖','Atlas','forja-session.html',id,{mode:session?'partida':'desarrollador',...(scene?{scene}:{})});
  shortcut(links,'☷','Cuaderno','forja-entities.html',id,{library:'notebook',...mode});
  shortcut(links,'◈','Mundo','forja-entities.html',id,{library:'world',...mode});
  shortcut(links,'▤','Lore','forja-lore.html',id,mode);
  shortcut(links,'⚑','Misiones','forja-entities.html',id,{library:'missions',...mode});
  if(!session){shortcut(links,'◇','Historia','forja-history.html',id);shortcut(links,'⌘','Tramas','forja-boards.html',id);}
  shortcut(links,'◷','Agendas','forja-agenda.html',id,mode);
  shortcut(links,'▦','Tiempo y calendario','forja-clock.html',id,mode);
  if(!session)shortcut(links,'⚙','Reglas','forja-narrative.html',id);
  shortcut(links,'⚔','Combate','forja-combat.html',id,scene?{scene}:{});
  shortcut(rLinks,'↓','Datos y copias','forja-db-lab.html',id);
  shortcut(rLinks,'⌫','Papelera','forja-entities.html',id,{trash:'1',...mode});
  add.href=url('forja-entities.html',id,{create:'players',...mode});add.hidden=!id;
 }
 function xpPanel(p,id,href){
  const panel=element('section',undefined,'drawer-xp');panel.hidden=true;
  const title=element('strong','Experiencia de '+(p.characterName||p.name)),summary=element('p','','drawer-xp-summary'),progress=element('progress');progress.setAttribute('aria-label','Progreso de experiencia');
  const current=element('input'),goal=element('input'),amount=element('input');for(const i of [current,goal,amount]){i.type='number';i.min='0';i.max='1000000000';i.step='1';}
  current.setAttribute('aria-label','XP actual');goal.setAttribute('aria-label','XP necesaria');amount.setAttribute('aria-label','Cantidad de XP');amount.value='100';
  function field(label,input){const l=element('label',label);l.append(input);return l;}
  const values=element('div',undefined,'drawer-xp-grid');values.append(field('XP actual',current),field('Objetivo de XP',goal));
  const buttons=element('div',undefined,'drawer-xp-actions'),save=element('button','Guardar objetivo y XP'),plus=element('button','+ XP'),minus=element('button','− XP'),message=element('small',''),link=element('a','Abrir ficha completa');link.href=href;for(const b of [save,plus,minus])b.type='button';
  buttons.append(amount,plus,minus);const standard=element('button','Objetivo D&D por nivel');standard.type='button';standard.onclick=()=>{goal.value=nextLevelXP(p);message.textContent='Pulsa Guardar objetivo y XP para aplicar.';};panel.append(title,summary,progress,values,standard,save,buttons,message,link);
  const number=v=>v!==''&&Number.isSafeInteger(Number(v))&&Number(v)>=0&&Number(v)<=1000000000?Number(v):null;
  const xp=v=>xpProgress(p,v);
  function paint(value){const x=xp(value);current.value=x.current;goal.value=x.goal;progress.max=x.goal||1;progress.value=x.goal?Math.min(x.current,x.goal):0;summary.textContent=x.current.toLocaleString('es')+' XP'+(x.goal?' / '+x.goal.toLocaleString('es')+(x.current>=x.goal?' · Objetivo alcanzado':' · Faltan '+(x.goal-x.current).toLocaleString('es')):' · Sin objetivo');}
  paint(p.forjaExperience);
  async function change(kind){
   const a=number(amount.value),c=number(current.value),g=number(goal.value);
   if(kind==='set'&&(c===null||g===null)||kind!=='set'&&(a===null||a===0)){message.textContent='Introduce una cantidad entera válida.';return;}
   let db;for(const b of [save,plus,minus])b.disabled=true;message.textContent='Guardando…';
   try{db=await openForjaDB();const rev=await candidateRevision(db),r=(await listRecords(db,id,'players')).find(r=>r.value.id===p.id);if(!r)throw Error('Jugador no encontrado');const prev=xpProgress(r.value),next=kind==='set'?{current:c,goal:g}:{...prev,current:Math.min(1000000000,Math.max(0,prev.current+(kind==='plus'?a:-a)))};
    const revision=await updateRecord(db,r.key,rev,{...r.value,forjaExperience:next});paint(next);message.textContent='Guardado.';window.dispatchEvent(new CustomEvent('forja-player-xp-changed',{detail:{campaignId:id,revision}}));
   }catch(e){message.textContent='No se ha guardado: '+e.message;}finally{db?.close();for(const b of [save,plus,minus])b.disabled=false;}
  }
  save.onclick=()=>change('set');plus.onclick=()=>change('plus');minus.onclick=()=>change('minus');return panel;
 }
 function drawPlayers(players,id){
  list.replaceChildren();let total=0;
  for(const p of players){if(typeof p.id!=='string')continue;total++;const a=element('a',undefined,'drawer-player');a.href=url('forja-entities.html',id,{entity:entityKey({campaignId:id,kind:'players',owner:'',id:p.id}),...(session?{mode:'partida',...(scene?{scene}:{})}:{})});
   const icon=element('span',(p.name||'?').trim().slice(0,1).toLocaleUpperCase('es')||'♟','drawer-player-icon'),info=element('span',undefined,'drawer-player-info'),label=element('strong',p.name||p.id);icon.setAttribute('aria-hidden','true');info.append(label);if(typeof p.role==='string'&&p.role)info.append(element('small',p.role));a.append(icon,info,element('span','›','drawer-player-arrow'));if(session){const href=a.href,panel=xpPanel(p,id,href);a.removeAttribute('href');a.setAttribute('role','button');a.tabIndex=0;a.setAttribute('aria-expanded','false');const toggle=()=>{const open=panel.hidden;for(const el of list.querySelectorAll('.drawer-xp'))el.hidden=true;for(const el of list.querySelectorAll('[aria-expanded]'))el.setAttribute('aria-expanded','false');panel.hidden=!open;a.setAttribute('aria-expanded',String(open));};a.onclick=toggle;a.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle();}};list.append(a,panel);}else list.append(a);
  }
  count.textContent=String(total);if(!total)list.append(element('p','No hay jugadores registrados.','drawer-empty'));
 }
 async function refresh(){
  const stamp=++generation,id=scope||campaignSelect?.value||'';count.textContent='';list.replaceChildren(element('p','Cargando jugadores…','drawer-empty'));drawLinks(id);
  if(!campaignSelect)name.textContent=campaignLabel||id||'Sin campaña seleccionada';
  let db;try{
   db=await openForjaDB();if(await candidateRevision(db)===null){if(stamp===generation&&d.open){name.textContent='Sin campañas guardadas';list.replaceChildren(element('p','Crea o importa una campaña.','drawer-empty'));drawLinks('');}return;}
   if(id){
    // Query only player records, rather than rebuilding every record in the campaign.
    const records=await listRecords(db,id,'players');if(stamp!==generation||!d.open)return;
    drawPlayers(records.sort((a,b)=>(a.position||0)-(b.position||0)).map(r=>r.value),id);return;
   }
   const {profile}=await readCandidateProfile(db);if(stamp!==generation||!d.open)return;
   const c=profile.campaigns.find(c=>c.id===profile.activeCampaignId);if(!c){list.replaceChildren(element('p','Sin campaña seleccionada.','drawer-empty'));drawLinks('');return;}
   name.textContent=c.campaignName||c.id;drawLinks(c.id);drawPlayers(Array.isArray(c.players)?c.players:[],c.id);
  }catch(e){if(stamp===generation&&d.open){list.replaceChildren(element('p','No se pudieron cargar los jugadores.','drawer-empty'));add.hidden=true;}}finally{db?.close();}
 }
 const trigger=element('button','☰','f-theme drawer-trigger');trigger.id='campaignDrawerOpen';trigger.type='button';trigger.title='Abrir panel lateral';trigger.setAttribute('aria-label','Abrir panel lateral');trigger.setAttribute('aria-controls',d.id);trigger.setAttribute('aria-expanded','false');
 trigger.onclick=()=>{if(document.documentElement.dataset.forjaLocked==='true'||d.open)return;window.dispatchEvent(new Event('forja-drawer-open'));d.showModal();trigger.setAttribute('aria-expanded','true');refresh();};
 d.addEventListener('close',()=>{generation++;trigger.setAttribute('aria-expanded','false');list.replaceChildren();});
 d.addEventListener('click',e=>{if(e.target!==d)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();});
 return {trigger,themeButton,setScope(id,sid,label=''){const previous=scope;scope=id||'';scene=sid||'';campaignLabel=label;if(d.open){if(previous!==scope)refresh();else drawLinks(scope);}}};
}
