import {publicTokens,publicHeader,movementRequest} from './projection-model.mjs';
import {makeProjection} from './projection-render.mjs';
const $=id=>document.getElementById(id);
export function createProjection({getState,move}){
 let popup=null,port=null,nonce='',scope='',generation=0,frameId='',revision=null,published=false,rendering=false,pending=false,request=null,controlId=null;
 const key=s=>JSON.stringify([s.campaign?.id,s.scene?.id]);
 const status=s=>$('projectStatus').textContent=s;
 function send(data){if(port)try{port.postMessage(data);}catch{const broken=port;port=null;broken.close();stop();}}
 function clearRequest(){request=null;$('projectRequests').replaceChildren();}
 function invalidate(){generation++;frameId='';controlId=null;revision=null;clearRequest();send({type:'clear'});}
 function hide(){published=false;invalidate();status(port?'Pantalla oculta':'Sin conexión');}
 function stop(){hide();if(port){port.close();port=null;}if(popup&&!popup.closed)popup.close();popup=null;nonce='';buttons();}
 function buttons(){for(const id of ['projectPublish','projectHide'])$(id).disabled=!port;$('projectStop').disabled=!popup||popup.closed;$('projectStart').disabled=!!popup&&!popup.closed;}
 function options(){
  const s=getState(),next=key(s);
  if(scope!==next){hide();scope=next;$('projectObjects').checked=false;$('projectTokens').replaceChildren();$('projectObserver').replaceChildren(new Option('Visión compartida',''));$('projectControl').replaceChildren(new Option('Sin control',''));}
  const ts=publicTokens(s.campaign||{},s.scene?.id,(s.campaign?.forjaAtlas?.tokens||[]).map(t=>t.id)),old=new Set([...$('projectTokens').querySelectorAll('input:checked')].map(e=>e.value)),obs=$('projectObserver').value,ctrl=$('projectControl').value;
  $('projectTokens').replaceChildren();$('projectObserver').replaceChildren(new Option('Visión compartida',''));$('projectControl').replaceChildren(new Option('Sin control',''));
  for(const t of ts){const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=t.id;input.checked=old.has(t.id);label.append(input,document.createTextNode(t.name));$('projectTokens').append(label);$('projectObserver').add(new Option(t.name,t.id));if(input.checked)$('projectControl').add(new Option(t.name,t.id));}
  if(ts.some(t=>t.id===obs))$('projectObserver').value=obs;
  if(old.has(ctrl)&&ts.some(t=>t.id===ctrl))$('projectControl').value=ctrl;
 }
 function settings(){return {tokens:[...$('projectTokens').querySelectorAll('input:checked')].map(e=>e.value),observer:$('projectObserver').value,names:$('projectNames').checked,objects:$('projectObjects').checked,showTime:$('projectTime').checked,control:$('projectControl').value};}
 async function publish(){
  if(!port||!published)return;
  if(rendering){invalidate();pending=true;return;}
  const s=getState();if(s.busy)return;if(scope!==key(s)||!s.scene||!s.image||s.imageId!==s.scene.imageId||!s.image.complete||!s.image.naturalWidth){hide();return;}
  const g=++generation,rev=s.snapshot.revision,config=settings();rendering=true;clearRequest();frameId='';controlId=null;send({type:'clear'});
  try{
   const {frame,visibleIds}=await makeProjection(s.campaign,s.scene,s.image,config);
   const now=getState();if(!published||now.busy||g!==generation||scope!==key(now)||rev!==now.snapshot?.revision){pending=published;return;}
   frameId=crypto.randomUUID();revision=rev;controlId=visibleIds.includes(config.control)?config.control:null;
   send({type:'frame',id:frameId,image:frame,time:publicHeader(s.campaign,config.showTime),canMove:!!controlId});
   status('Escena proyectada · revisión '+rev);
  }catch(e){hide();status('Proyección oculta: '+e.message);}
  finally{rendering=false;if(pending){pending=false;if(published)publish();}}
 }
 function incoming(data){
  if(data?.type!=='move'||!published||!controlId||!frameId||request)return;
  const s=getState();if(revision!==s.snapshot?.revision||scope!==key(s))return;
  try{
   const op=movementRequest(s.campaign,s.scene.id,controlId,data.point,data.id,frameId);
   request={op,frameId,revision};const row=$('projectRequests');row.replaceChildren();
   const msg=document.createElement('p');msg.textContent='Solicitud de movimiento: '+op.token.name+' → '+Math.round(op.token.x*100)+'%, '+Math.round(op.token.y*100)+'%';row.append(msg);
   for(const accept of [true,false]){const b=document.createElement('button');b.type='button';b.textContent=accept?'Autorizar movimiento':'Rechazar';b.onclick=async()=>{const r=request;clearRequest();if(!accept||!r)return;const now=getState();if(r.frameId!==frameId||r.revision!==now.snapshot?.revision||scope!==key(now)||now.busy){status('Solicitud caducada.');return;}await move(r.op);};row.append(b);}
  }catch(e){status(e.message);}
 }
 window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==popup||e.data?.type!=='forja-player-ready'||e.data.nonce!==nonce||port)return;
  const channel=new MessageChannel();port=channel.port1;port.onmessage=e=>incoming(e.data);
  popup.postMessage({type:'forja-player-connect',nonce},location.origin,[channel.port2]);status('Pantalla conectada. Selecciona fichas y pulsa Mostrar escena actual.');buttons();
 });
 $('projectStart').onclick=()=>{stop();nonce=crypto.randomUUID();popup=window.open('./forja-player-preview.html#'+nonce,'_blank','popup');if(!popup){status('Permite ventanas emergentes para abrir la proyección.');return;}status('Conectando…');buttons();};
 $('projectPublish').onclick=()=>{const s=getState();if(s.busy||!s.scene)return;published=true;scope=key(s);publish();};
 $('projectHide').onclick=hide;$('projectStop').onclick=stop;
 $('projectOpen').onclick=()=>{$('projectPanel').open=!$('projectPanel').open;};
 $('projectPanel').ontoggle=()=>{$('projectOpen').setAttribute('aria-expanded',String($('projectPanel').open));};
 $('projectPanel').onchange=e=>{if(e.target.closest('#projectTokens'))options();if(published){invalidate();publish();}};
 setInterval(()=>{if(popup?.closed){stop();return;}if(port){send({type:'heartbeat'});const s=getState();if(published&&!rendering&&!s.busy&&s.snapshot?.revision!==revision)publish();}},2000);
 window.addEventListener('pagehide',stop);
 return {update(){options();if(published)publish();},beforeScene(){hide();},beforeWrite(){if(published)invalidate();},stop};
}
