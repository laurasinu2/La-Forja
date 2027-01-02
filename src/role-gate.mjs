/* Local presentation lock, not server authentication or encryption of IndexedDB. */
import {openForjaDB,candidateRevision,readCandidateProfile} from './forja-db.mjs';
const KEY='forja-candidate-dm-lock-v1',REMEMBER=KEY+'-remember',SESSION=KEY+'-session';
const $=id=>document.getElementById(id);
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
function record(){
 const raw=localStorage.getItem(KEY);if(!raw)return null;const r=JSON.parse(raw);
 if(r.version!==1||!/^([a-f0-9]{64})$/.test(r.hash)||typeof r.salt!=='string'||typeof r.token!=='string')throw Error('Bloqueo local no compatible. Conserva los datos y consulta la recuperación.');return r;
}
async function digest(password,salt){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:310000,hash:'SHA-256'},key,256));
}
async function importedAuth(){
 const db=await openForjaDB();try{if(await candidateRevision(db)===null)return null;
 const {profile}=await readCandidateProfile(db),c=profile.campaigns.find(c=>c.id===profile.activeCampaignId);
 return c?.auth?.passwordHash?{hash:c.auth.passwordHash,salt:c.auth.passwordSalt}:null;}finally{db.close();}
}
export function lockDM(){
 try{sessionStorage.removeItem(SESSION);localStorage.removeItem(REMEMBER);}catch{}
 location.assign('./index.html?roles=1');
}
export function mountRoleGate(){
 let current,storageError='';
 try{current=record();if(new URLSearchParams(location.search).get('roles')==='1')sessionStorage.removeItem(SESSION);
 if(current&&sessionStorage.getItem(SESSION)===current.token)return;}catch(e){storageError=e.message;}
 document.documentElement.dataset.forjaLocked='true';
 const gate=document.createElement('section');gate.id='roleGate';gate.className='role-gate';gate.setAttribute('aria-labelledby','roleGateTitle');
 gate.innerHTML=`<header class="role-gate__header">
  <div class="role-emblem" aria-hidden="true"><img src="./assets/icon.svg" alt=""></div>
  <h1 id="roleGateTitle">La Forja del Narrador</h1>
  <p>Forja mundos, criaturas y aventuras</p>
 </header>
 <div class="role-cards" id="roleCards">
  <article class="role-card">
   <div class="role-card__crest" aria-hidden="true">
    <svg viewBox="0 0 48 48"><path d="M8 32 4 13l12 9 8-15 8 15 12-9-4 19Z" fill="currentColor" fill-opacity=".12"/><path d="M9 37h30M12 41h24M24 20l3 5-3 4-3-4Z"/><circle cx="4" cy="12" r="2"/><circle cx="44" cy="12" r="2"/><circle cx="24" cy="6" r="2"/></svg>
   </div>
   <h2>Director de juego</h2><p>Prepara tu mundo y dirige tus aventuras.</p>
   <button id="chooseDmRole" type="button">Entrar como DM</button>
  </article>
  <article class="role-card role-player">
   <div class="role-card__crest" aria-hidden="true">
    <svg viewBox="0 0 48 48"><path d="M24 3Q15 9 6 9v12q0 15 18 24 18-9 18-24V9Q33 9 24 3Z" fill="currentColor" fill-opacity=".12"/><path d="M24 9q-7 4-13 4v8q0 11 13 18 13-7 13-18v-8q-6 0-13-4Z"/><path d="m24 14 2 7 6 2-6 2-2 8-2-8-6-2 6-2Z" fill="currentColor"/></svg>
   </div>
   <h2>Jugador</h2><p>Conecta tu pantalla y únete a la partida.</p>
   <button id="choosePlayerRole" type="button">Entrar como jugador</button>
  </article>
 </div>
 <form id="dmAuthForm" class="dm-auth-card" hidden><button id="backToRoles" type="button">← Volver</button><h2 id="dmAuthTitle">Acceso de DM</h2><p id="dmAuthHint"></p><label>Contraseña<input id="dmPassword" type="password" minlength="8" maxlength="1024" required autocomplete="current-password"></label><label id="dmPasswordConfirmLabel" hidden>Repite la contraseña<input id="dmPasswordConfirm" type="password" minlength="8" maxlength="1024" autocomplete="new-password"></label><label><input id="rememberDmDevice" type="checkbox"> Recordar este dispositivo</label><p id="dmAuthError" role="alert"></p><button class="role-enter" type="submit">Entrar</button><small>Bloqueo local de interfaz. No cifra las campañas ni sustituye una autenticación de servidor.</small></form><p id="roleError" role="alert"></p>`;
 document.body.append(gate);$('roleError').textContent=storageError;
 let legacy=null,busy=false;
 function enter(r,remember){
  sessionStorage.setItem(SESSION,r.token);if(remember)localStorage.setItem(REMEMBER,r.token);else localStorage.removeItem(REMEMBER);
  $('dmPassword').value='';$('dmPasswordConfirm').value='';gate.remove();document.documentElement.removeAttribute('data-forja-locked');
  const u=new URL(location.href);if(u.searchParams.has('roles')){u.searchParams.delete('roles');history.replaceState(null,'',u);}
  document.querySelector('main')?.focus({preventScroll:true});window.dispatchEvent(new Event('resize'));window.dispatchEvent(new Event('forja-dm-ready'));
 }
 $('choosePlayerRole').onclick=()=>location.assign('./forja-player-preview.html');
 $('chooseDmRole').onclick=async()=>{
  if(busy)return;busy=true;$('chooseDmRole').disabled=true;$('roleError').textContent='';
  try{current=record();if(current&&localStorage.getItem(REMEMBER)===current.token){enter(current,true);return;}
   legacy=current?null:await importedAuth();$('roleCards').hidden=true;$('dmAuthForm').hidden=false;
   const setup=!current&&!legacy;$('dmAuthTitle').textContent=setup?'Crea tu contraseña de DM':'Acceso de Director de juego';
   $('dmAuthHint').textContent=setup?'Elige una contraseña de al menos 8 caracteres.':legacy?'Introduce la contraseña de la campaña predeterminada importada para activar el bloqueo local.':'Introduce tu contraseña de DM de este navegador.';
   $('dmPasswordConfirmLabel').hidden=!setup;$('dmPasswordConfirm').required=setup;$('dmPassword').autocomplete=setup?'new-password':'current-password';$('dmAuthError').textContent='';$('dmPassword').focus();
  }catch(e){$('roleError').textContent='No se pudo abrir el acceso: '+e.message;}finally{busy=false;if($('chooseDmRole'))$('chooseDmRole').disabled=false;}
 };
 $('backToRoles').onclick=()=>{if(busy)return;$('dmAuthForm').hidden=true;$('roleCards').hidden=false;$('dmPassword').value='';$('dmPasswordConfirm').value='';$('chooseDmRole').focus();};
 $('dmAuthForm').onsubmit=async e=>{
  e.preventDefault();if(busy)return;busy=true;const submit=e.target.querySelector('button[type=submit]');submit.disabled=true;
  const password=$('dmPassword').value,remember=$('rememberDmDevice').checked;
  try{
   if(password.length<8)throw Error('La contraseña debe tener al menos 8 caracteres.');
   if(current){if(await digest(password,current.salt)!==current.hash)throw Error('La contraseña no es correcta.');}
   else{
    if(legacy){const h=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(legacy.salt+'\u241f'+password)));if(h!==legacy.hash)throw Error('La contraseña de la campaña no es correcta.');}
    else if(password!==$('dmPasswordConfirm').value)throw Error('Las contraseñas no coinciden.');
    if(record())throw Error('Se configuró el acceso en otra pestaña. Recarga la página.');
    const salt=crypto.randomUUID(),hash=await digest(password,salt);current={version:1,salt,hash,token:crypto.randomUUID()};
    if(record())throw Error('Se configuró el acceso en otra pestaña. Recarga la página.');localStorage.setItem(KEY,JSON.stringify(current));
   }
   enter(current,remember);
  }catch(err){$('dmAuthError').textContent=err.message;}finally{busy=false;submit.disabled=false;}
 };
}
