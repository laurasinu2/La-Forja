import {openForjaDB,readCandidateProfile} from './forja-db.mjs';
import {buildRegistry,ENTITY_KINDS} from './entities.mjs';
import {KIND_LABELS,searchLibrary,overview,entityLink} from './developer-model.mjs';
const $=id=>document.getElementById(id);
let db,snapshot,registry,campaign,busy=false;
function text(host,t,tag='p'){const e=document.createElement(tag);e.textContent=t;host.append(e);return e;}
function link(host,t,url){const a=document.createElement('a');a.textContent=t;a.href=url;host.append(a);return a;}
function search(){
 if(!campaign)return;const host=$('devResults');host.replaceChildren();
 const q=$('devSearch').value,k=$('devKind').value;
 const results=searchLibrary(registry,campaign.id,q,k,100);
 $('devCount').textContent=results.length+' resultados'+(results.length===100?' (primeros 100)':'');
 for(const e of results){const row=document.createElement('article');link(row,e.label,entityLink(e.ref));text(row,e.kind,'small');host.append(row);}
}
function render(){
 campaign=snapshot.profile.campaigns.find(c=>c.id===$('devSelect').value);if(!campaign)return;
 $('devName').textContent=campaign.campaignName||'Campaña';$('devStatus').textContent='Revisión '+snapshot.revision+' · preparación privada';
 const o=overview(campaign,registry),stats=$('devStats'),alerts=$('devAlerts');stats.replaceChildren();alerts.replaceChildren();
 for(const kind of ['entries','scenes','characters','creatures','organisations','missions','historyEvents']){
  const panel=document.createElement('div');panel.className='f-panel';text(panel,String(o.counts[kind]||0),'h2');text(panel,KIND_LABELS[kind],'small');stats.append(panel);}
 text(alerts,o.boards+' tableros · '+o.rules+' reglas · '+o.plans+' planes');
 if(o.approvals)link(alerts,o.approvals+' aprobaciones pendientes','./forja-narrative.html');
 if(o.notices)link(alerts,o.notices+' avisos del reloj','./forja-clock.html');
 if(o.combat)link(alerts,'Combate activo','./forja-combat.html');
 $('devHistory').href='./forja-history.html?'+new URLSearchParams({campaign:campaign.id});
 $('devAtlas').href='./forja-session.html?'+new URLSearchParams({campaign:campaign.id});
 search();
}
async function load(){
 if(busy)return;busy=true;$('devRefresh').disabled=true;
 try{db??=await openForjaDB();const old=$('devSelect').value;snapshot=await readCandidateProfile(db);registry=buildRegistry(snapshot.profile);
 $('devSelect').replaceChildren();for(const c of snapshot.profile.campaigns)$('devSelect').add(new Option(c.campaignName||c.id,c.id));
 $('devSelect').value=snapshot.profile.campaigns.some(c=>c.id===old)?old:snapshot.profile.activeCampaignId;
 for(const id of ['devSelect','devSearch','devKind'])$(id).disabled=false;render();
 }catch(e){$('devStatus').textContent='No hay campaña candidata disponible: '+e.message;link($('devStatus'),' · Importar copia','./forja-db-lab.html');}
 finally{busy=false;$('devRefresh').disabled=false;}
}
$('devKind').add(new Option('Todas',''));for(const k of ENTITY_KINDS)$('devKind').add(new Option(KIND_LABELS[k]||k,k));
$('devSelect').onchange=render;$('devKind').onchange=search;$('devSearch').oninput=search;$('devRefresh').onclick=load;
await load();
