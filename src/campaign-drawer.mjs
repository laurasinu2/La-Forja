/* DM-only campaign shortcuts. Reads the selected local campaign, never publishes its data. */
import {openForjaDB,readCandidateProfile,candidateRevision} from './forja-db.mjs';
import {entityKey} from './entities.mjs';
const element=(tag,txt)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;return n;};
export function mountCampaignDrawer({session,lockDM}){
 let scope='',scene='',generation=0;
 const d=element('dialog');d.id='campaignDrawer';d.className='campaign-drawer';d.setAttribute('aria-labelledby','drawerTitle');
 const header=element('header'),title=element('h2','Campaña y archivos'),close=element('button','×');title.id='drawerTitle';close.type='button';close.setAttribute('aria-label','Cerrar panel lateral');close.onclick=()=>d.close();header.append(title,close);d.append(header);
 const name=element('p','Selecciona una campaña');name.id='drawerCampaignName';d.append(name);
 const quick=element('section'),qTitle=element('h3','Accesos rápidos'),links=element('div');links.className='drawer-action-grid';quick.append(qTitle,links);d.append(quick);
 const playerSection=element('section'),playerHead=element('div'),playerTitle=element('h3','Jugadores de la campaña'),add=element('a','＋ Jugador'),list=element('div');playerHead.className='drawer-section-head';add.id='drawerPlayerAdd';add.className='drawer-link';list.id='drawerPlayers';playerHead.append(playerTitle,add);playerSection.append(playerHead,list);d.append(playerSection);
 const recovery=element('section'),rTitle=element('h3','Datos y recuperación'),rLinks=element('div');rLinks.className='drawer-action-grid';recovery.append(rTitle,rLinks);d.append(recovery);
 const security=element('section'),secTitle=element('h3','Sesión'),secText=element('p','Acceso privado del DM en este navegador.'),exit=element('button','Salir del modo DM');exit.type='button';exit.onclick=()=>{d.close();lockDM();};security.append(secTitle,secText,exit);d.append(security);
 document.body.append(d);
 function url(file,id,extra={}){const p=new URLSearchParams(extra);if(id)p.set('campaign',id);return './'+file+(p.size?'?'+p:'');}
 function shortcut(host,label,file,id,extra={}){const a=element('a',label);a.className='drawer-link';a.href=url(file,id,extra);a.dataset.drawerLink='true';host.append(a);return a;}
 function drawLinks(id){
  links.replaceChildren();rLinks.replaceChildren();const mode=session?{mode:'partida',...(scene?{scene}:{})}:{};
  shortcut(links,'⌂ Inicio','index.html',id);
  shortcut(links,'⌖ Atlas','forja-session.html',id,{mode:session?'partida':'desarrollador',...(scene?{scene}:{})});
  shortcut(links,'☷ Cuaderno','forja-entities.html',id,{library:'notebook',...mode});
  shortcut(links,'◈ Mundo','forja-entities.html',id,{library:'world',...mode});
  shortcut(links,'⚑ Misiones','forja-entities.html',id,{library:'missions',...mode});
  shortcut(links,'▦ Tiempo y calendario','forja-clock.html',id,mode);
  shortcut(links,'Agendas','forja-agenda.html',id,mode);
  shortcut(links,'⚔ Combate','forja-combat.html',id,scene?{scene}:{});
  shortcut(rLinks,'↓ Datos y copias','forja-db-lab.html',id);
  shortcut(rLinks,'Papelera','forja-entities.html',id,{trash:'1',...mode});
  add.href=url('forja-entities.html',id,{create:'players',...mode});add.hidden=!id;
 }
 async function refresh(){
  const stamp=++generation;list.replaceChildren(element('p','Cargando jugadores…'));name.textContent='Consultando campaña…';drawLinks(scope);
  let db;try{
   db=await openForjaDB();if(await candidateRevision(db)===null){if(stamp===generation&&d.open){name.textContent='Sin campañas guardadas';list.replaceChildren(element('p','Crea o importa una campaña.'));drawLinks('');}return;}
   const {profile}=await readCandidateProfile(db);if(stamp!==generation||!d.open)return;
   const c=profile.campaigns.find(c=>c.id===scope)||profile.campaigns.find(c=>c.id===profile.activeCampaignId);if(!c){name.textContent='Sin campaña seleccionada';list.replaceChildren();drawLinks('');return;}
   name.textContent=c.campaignName||c.id;drawLinks(c.id);list.replaceChildren();
   const players=Array.isArray(c.players)?c.players:[];
   for(const p of players){if(typeof p.id!=='string')continue;const a=element('a');a.className='drawer-player';a.href=url('forja-entities.html',c.id,{entity:entityKey({campaignId:c.id,kind:'players',owner:'',id:p.id}),...(session?{mode:'partida',...(scene?{scene}:{})}:{})});
    const icon=element('span','♟'),info=element('span'),label=element('strong',p.name||p.id);icon.className='drawer-player-icon';icon.setAttribute('aria-hidden','true');info.append(label);if(typeof p.role==='string'&&p.role)info.append(element('small',p.role));a.append(icon,info,element('span','›'));list.append(a);
   }if(!list.children.length)list.append(element('p','No hay jugadores registrados.'));
  }catch(e){if(stamp===generation&&d.open){name.textContent='No se pudo leer la campaña';list.replaceChildren(element('p',e.message));add.hidden=true;}}finally{db?.close();}
 }
 d.addEventListener('close',()=>{generation++;list.replaceChildren();});
 const trigger=element('button','☰');trigger.id='campaignDrawerOpen';trigger.type='button';trigger.className='f-theme';trigger.title='Abrir panel lateral';trigger.setAttribute('aria-label','Abrir panel lateral');trigger.setAttribute('aria-controls',d.id);trigger.setAttribute('aria-expanded','false');
 trigger.onclick=()=>{if(document.documentElement.dataset.forjaLocked==='true'||d.open)return;d.showModal();trigger.setAttribute('aria-expanded','true');refresh();};
 d.addEventListener('close',()=>trigger.setAttribute('aria-expanded','false'));
 d.addEventListener('click',e=>{if(e.target!==d)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();});
 return {trigger,setScope(id,sid){scope=id||'';scene=sid||'';if(d.open)refresh();}};
}
