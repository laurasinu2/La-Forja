import {syncCampaignNavigation} from './forja-theme.mjs?v=oracle-1';
import {openForjaDB,readCandidateProfile,appendGenerated,splitProfile,updateRecord} from './forja-db.mjs';
import {planManualFicha} from './ficha-authoring.mjs';
import {DECKS,deckArt,cardArt,TYPES,NAME_STYLES,emptyDraft,nextGuidedDeck,fanCandidates,shuffledFan,pickFanCard,randomIndex,fillSpread,rerollCard,rerollSpread,resetSpread,generateName,encounterMeta,fromEntry,isEncounter} from './oracle-model.mjs?v=5';
const $=id=>document.getElementById(id),params=new URLSearchParams(location.search);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const btn=(text,action,title)=>{const b=el('button',text);b.type='button';b.onclick=action;if(title){b.title=title;b.setAttribute('aria-label',title);}return b;};
const addOption=(select,value,label)=>select.add(new Option(label,value));
const clone=structuredClone;
let db,campaign,snapshot,draft=emptyDraft(),base=null,view=params.get('view')==='library'?'library':'table',busy=false,activeDeck='lineage',rendered=new Set(),drafts={},fan=[],fanKey='',readingId=null;
const stateLabels={prepared:'Preparado',used:'Utilizado',archived:'Archivado'};
const status=(text,error=false)=>{$('oracleStatus').textContent=text;$('oracleStatus').dataset.error=String(error);};
const notice=text=>$('cardNotice').textContent=text||'';
const key=cid=>'forja-oracle-drafts-v1:'+cid;
const signature=e=>e?JSON.stringify([e.name,e.descriptionMarkdown||'',e.descriptionHtml||'',e.oracleEncounter]):null;
const currentEntry=()=>campaign?.entries?.find(e=>e.id===draft.id&&isEncounter(e));
function readDrafts(cid){try{const d=JSON.parse(localStorage.getItem(key(cid))||'{}');return d&&typeof d==='object'&&!Array.isArray(d)?d:{};}catch{return {};}}
function validDraft(value,type){
 if(!value||value.type!==type||!Array.isArray(value.cards)||value.cards.length>60||!value.cards.every(c=>c&&typeof c.id==='string'&&typeof c.title==='string'&&Object.hasOwn(DECKS,c.deck)))return emptyDraft(type);
 return {...emptyDraft(type),...value};
}
function stored(type){const x=drafts[type];return {draft:validDraft(x?.draft,type),base:typeof x?.base==='string'?x.base:null};}
function persist(){
 if(!campaign)return false;drafts[draft.type]={draft:clone(draft),base};drafts._active=draft.type;
 try{localStorage.setItem(key(campaign.id),JSON.stringify(drafts));return true;}catch{return false;}
}
function edited(){const ok=persist();status(ok?'Borrador guardado en este dispositivo':'No se pudo guardar el borrador local',!ok);}
function saveAction(fn){if(busy)return;try{const next=fn();if(next)draft=next;edited();notice('');render();}catch(e){notice(e.message);}}
function setView(next){view=next;$('resetSpread').hidden=next!=='table';$('tableView').hidden=next!=='table';$('libraryView').hidden=next!=='library';$('tableTab').setAttribute('aria-pressed',String(next==='table'));$('libraryTab').setAttribute('aria-pressed',String(next==='library'));if(next==='library')renderLibrary();else render();}
function selectType(type){
 if(!TYPES[type]||type===draft.type||busy)return;persist();({draft,base}=stored(type));activeDeck=TYPES[type].slots[0]||Object.keys(DECKS)[0];rendered=new Set();fanKey='';readingId=null;notice('');render();status('Borrador de '+TYPES[type].label.toLowerCase());
}
function renderTabs(){
 $('createTabs').replaceChildren();for(const [id,t] of Object.entries(TYPES)){const b=btn(t.icon+' '+t.label,()=>selectType(id));b.setAttribute('aria-pressed',String(id===draft.type));$('createTabs').append(b);}
}
function currentDeck(){return draft.type==='free'?activeDeck:nextGuidedDeck(draft);}
function styleDeck(node,deck,cardId){
 const art=deckArt(deck);if(!art)return node;
 node.dataset.deck=deck;node.style.setProperty('--suit',art.color);node.style.setProperty('--deck-tone',art.back);
 const specific=cardArt(deck,cardId);
 if(specific)node.style.setProperty('--art-image','url("'+new URL('../assets/'+specific.file,import.meta.url).href+'")');else node.style.removeProperty('--art-image');
 node.style.setProperty('--art-x',(specific||art).x+'%');node.style.setProperty('--art-y',(specific||art).y+'%');return node;
}
function cardIllustration(){const art=el('span',undefined,'oracle-card-picture');art.setAttribute('aria-hidden','true');art.append(el('span',undefined,'oracle-card-illustration'));return art;}
function cardBack(){
 const back=el('span',undefined,'oracle-back');back.setAttribute('aria-hidden','true');
 const frame=el('span',undefined,'oracle-back-frame'),top=el('span','☾','oracle-back-moon'),middle=el('span','✦','oracle-back-star'),bottom=el('span','☽','oracle-back-moon');frame.append(top,middle,bottom);back.append(frame);return back;
}
function chooseFromFan(cardId){
 const deck=currentDeck();if(!deck||busy)return;
 saveAction(()=>{const next=pickFanCard(draft,deck,cardId);readingId=next.cards.at(-1).id;fanKey='';return next;});
}
function renderDeck(){
 const deck=currentDeck(),guided=draft.type!=='free',slots=TYPES[draft.type].slots,done=slots.filter(d=>draft.cards.some(c=>c.deck===d)).length;
 $('freeDeckBar').hidden=guided;$('deckSelect').value=activeDeck;
 $('spreadProgress').hidden=!guided;$('spreadProgress').max=slots.length||1;$('spreadProgress').value=done;
 $('deckCount').textContent=guided?done+' de '+slots.length+' cartas':draft.cards.length+' cartas elegidas';
 $('deckStep').textContent=guided?(deck?'Siguiente carta · '+(done+1)+' de '+slots.length:'Tirada completa'):'Tirada libre';
 $('deckName').textContent=deck?DECKS[deck].label:'Todas las cartas reveladas';if(deck)styleDeck($('deckName').parentElement.parentElement,deck);
 const host=$('oracleFan'),candidates=deck?fanCandidates(draft,deck):[],key=deck+'|'+candidates.join(',');
 const changedDeck=fanKey!==key;if(changedDeck){fan=deck?shuffledFan(draft,deck):[];fanKey=key;}
 host.replaceChildren();host.classList.toggle('new-deck',changedDeck&&!!deck);host.dataset.complete=String(!deck);
 if(!deck){const msg=el('div',undefined,'oracle-complete');msg.append(el('span','✧'),el('strong','Tu tirada está completa'),el('small','Escribe tu historia en el Cuaderno o repite las cartas que quieras cambiar.'));host.append(msg);}
 else if(!fan.length){host.append(el('p','No quedan cartas disponibles en este mazo.','oracle-complete'));}
 else for(const [i,id] of fan.entries()){
  const b=btn('',()=>chooseFromFan(id),'Elegir carta '+(i+1)+' de '+DECKS[deck].label);
  b.className='oracle-fan-card';styleDeck(b,deck);b.style.setProperty('--x',fan.length===1?'50%':(9+82*i/(fan.length-1))+'%');
  const offset=fan.length===1?0:(i-(fan.length-1)/2)/((fan.length-1)/2);b.style.setProperty('--turn',(offset*22)+'deg');b.style.setProperty('--arc',(Math.abs(offset)**1.8*44)+'px');b.style.setProperty('--i',String(i));b.append(cardBack());b.disabled=busy||draft.cards.length>=60;host.append(b);
 }
 $('drawCard').disabled=busy||!fan.length||draft.cards.length>=60;$('shuffleDeck').disabled=busy||fan.length<2;
 $('dealSpread').hidden=!guided;$('dealSpread').disabled=busy||!deck;
}
function showReading(id,open=false){
 const c=draft.cards.find(x=>x.id===id);readingId=c?.id||null;$('oracleReading').hidden=!c;if(!c)return;
 styleDeck($('oracleReading'),c.deck);$('readingContext').textContent=c.context;$('readingTitle').textContent=c.title;$('readingMeaning').textContent=c.meaning;
 if(open){const detail=[...$('oracleResults').children].find(x=>x.dataset.card===id);if(detail)detail.open=true;}
}
function renderCards(){
 const host=$('oracleCards');host.replaceChildren();
 const slots=TYPES[draft.type].slots,next=currentDeck(),newIds=new Set();
 const rows=draft.type==='free'?draft.cards.map(c=>({deck:c.deck,card:c})):[...slots.map(deck=>({deck,card:draft.cards.find(c=>c.deck===deck)})),...draft.cards.filter(c=>!slots.includes(c.deck)||draft.cards.find(x=>x.deck===c.deck)!==c).map(c=>({deck:c.deck,card:c}))];
 if(!rows.length){host.append(el('p','Elige la primera carta para comenzar tu tirada libre.','oracle-free-empty'));}
 for(const {deck,card:c} of rows){
  const d=DECKS[deck],slot=el('div',undefined,'oracle-slot');styleDeck(slot,deck,c?.cardId);slot.dataset.active=String(!c&&deck===next);slot.append(el('span',c?.context||d.label,'oracle-slot-label'));
  if(!c){
   const b=btn('',()=>{const fanCard=$('oracleFan').querySelector('button');fanCard?.focus();},'Baraja de '+d.label);b.className='oracle-slot-back';b.disabled=deck!==next||busy;b.append(cardBack());slot.append(b);host.append(slot);continue;
  }
  const card=el('article',undefined,'oracle-card');card.dataset.locked=String(!!c.locked);if(!rendered.has(c.id))card.classList.add('new-card');newIds.add(c.id);
  const face=btn('',()=>showReading(c.id,true),'Leer '+c.title);face.className='oracle-card-face';const emblem=el('span',d.icon,'oracle-card-emblem');emblem.setAttribute('aria-hidden','true');face.append(cardIllustration(),emblem,el('strong',c.title,'oracle-card-title'));card.append(face);
  const actions=el('div',undefined,'oracle-card-buttons'),lock=btn(c.locked?'🔒':'♧',()=>saveAction(()=>({...draft,cards:draft.cards.map(x=>x.id===c.id?{...x,locked:!x.locked}:x)})),c.locked?'Desbloquear '+c.title:'Fijar '+c.title);lock.setAttribute('aria-pressed',String(!!c.locked));
  const reroll=btn('⟳',()=>saveAction(()=>{const n=rerollCard(draft,c.id);if(n===draft)throw Error('No quedan alternativas libres en este mazo.');readingId=n.cards.find(x=>x.id!==c.id&&!draft.cards.some(y=>y.id===x.id))?.id||null;return n;}),'Repetir '+c.title),remove=btn('×',()=>saveAction(()=>({...draft,cards:draft.cards.filter(x=>x.id!==c.id)})),'Retirar '+c.title);
  reroll.disabled=remove.disabled=!!c.locked||busy;actions.append(reroll,lock,remove);card.append(actions);slot.append(card);host.append(slot);
 }
 rendered=newIds;
 showReading(draft.cards.some(c=>c.id===readingId)?readingId:draft.cards.at(-1)?.id);
}
function renderResults(){
 const host=$('oracleResults'),opened=new Set([...host.querySelectorAll('details[open]')].map(e=>e.dataset.card));host.replaceChildren();$('resultCount').textContent=draft.cards.length+' cartas';
 if(!draft.cards.length){host.append(el('p','Las cartas robadas aparecerán aquí.','muted'));return;}
 for(const c of draft.cards){
  const d=el('details',undefined,'oracle-result');d.dataset.card=c.id;styleDeck(d,c.deck);d.open=opened.has(c.id);const s=el('summary',c.context+' · '+c.title);d.append(s);
  const title=el('label','Título de la carta'),titleInput=el('input');titleInput.value=c.title;titleInput.oninput=()=>{c.title=titleInput.value;edited();s.textContent=c.context+' · '+c.title;};titleInput.onchange=renderCards;title.append(titleInput);
  const ctx=el('label','Contexto'),ctxInput=el('input');ctxInput.value=c.context;ctxInput.oninput=()=>{c.context=ctxInput.value;edited();s.textContent=c.context+' · '+c.title;};ctxInput.onchange=renderCards;ctx.append(ctxInput);
  const meaning=el('label','Significado'),meaningInput=el('textarea');meaningInput.value=c.meaning||'';meaningInput.rows=2;meaningInput.oninput=()=>{c.meaning=meaningInput.value;edited();};meaningInput.onchange=renderCards;meaning.append(meaningInput);
  const label=el('label','Tu interpretación'),input=el('textarea');input.rows=3;input.value=c.interpretation||'';input.placeholder='¿Qué significa en tu historia?';input.oninput=()=>{c.interpretation=input.value;edited();};label.append(input);d.append(title,ctx,meaning,label);host.append(d);
 }
}
function render(){
 renderTabs();const t=TYPES[draft.type];$('spreadTitle').textContent=draft.type==='free'?'Tirada libre':'Tirada de '+t.label;$('spreadHint').textContent=t.slots.length?'Elige una carta. La siguiente baraja se abrirá automáticamente.':'Escoge el mazo y roba tantas cartas como necesites.';
 $('questionRow').hidden=draft.type!=='oracle';$('oracleQuestion').value=draft.question||'';
 $('dealSpread').disabled=busy||!t.slots.some(d=>!draft.cards.some(c=>c.deck===d));$('rerollSpread').disabled=busy||!draft.cards.some(c=>!c.locked);$('resetSpread').disabled=busy||!draft.cards.length;
 $('encounterName').value=draft.name;$('encounterStory').value=draft.story;$('nameStyle').value=draft.style;$('encounterState').value=draft.state;
 $('draftBadge').textContent=currentEntry()?'Ficha existente':'Borrador';$('openFicha').hidden=!currentEntry();$('saveEncounter').disabled=busy;
 renderDeck();renderCards();renderResults();
}
function renderLibrary(){
 const host=$('encounterList');host.replaceChildren();const q=$('encounterSearch').value.trim().toLocaleLowerCase('es'),kind=$('libraryFilter').value,state=$('stateFilter').value;
 const rows=(campaign?.entries||[]).filter(isEncounter).filter(e=>(!kind||e.oracleEncounter.type===kind)&&(!state?e.oracleEncounter.state!=='archived':e.oracleEncounter.state===state)&&(!q||[e.name,e.descriptionMarkdown,TYPES[e.oracleEncounter.type].label].join(' ').toLocaleLowerCase('es').includes(q))).sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')));
 for(const e of rows){const meta=e.oracleEncounter,t=TYPES[meta.type],b=btn('',()=>openEntry(e));b.className='oracle-library-card';const art=el('span',undefined,'oracle-library-art'),copy=el('div',undefined,'oracle-library-card-copy');const artCard=meta.cards?.find(c=>cardArt(c.deck,c.cardId))||meta.cards?.find(c=>deckArt(c.deck));const artDeck=artCard?.deck||t.slots[0]||'theme';styleDeck(art,artDeck,artCard?.cardId);art.append(cardIllustration(),el('span',t.icon,'oracle-library-emblem'));copy.append(el('small',t.label+' · '+(stateLabels[meta.state]||'Preparado')),el('strong',e.name),el('p',e.descriptionMarkdown||'Sin historia escrita'),el('small',(meta.cards||[]).length+' cartas'));b.append(art,copy);host.append(b);}
 if(!rows.length){const empty=el('div',undefined,'oracle-empty');empty.append(el('strong','No hay encuentros en esta selección.'),btn('Crear una tirada',newDraft));host.append(empty);}
}
function openEntry(e){
 if(busy)return;persist();const existing=stored(e.oracleEncounter.type);
 if(existing.draft.id!==e.id&&(existing.draft.name||existing.draft.story||existing.draft.cards.length)){const storedEntry=campaign.entries?.find(x=>x.id===existing.draft.id);const clean=storedEntry&&storedEntry.name===existing.draft.name&&(storedEntry.descriptionMarkdown||'')===existing.draft.story&&JSON.stringify(storedEntry.oracleEncounter)===JSON.stringify(encounterMeta(existing.draft));if(!clean&&!confirm('Hay un borrador de este tipo. ¿Sustituirlo por la ficha guardada?'))return;}
 if(existing.draft.id===e.id&&existing.base!==signature(e)){if(!confirm('La ficha cambió desde que abriste este borrador. ¿Cargar la versión guardada y descartar el borrador anterior?'))return;draft=fromEntry(e);base=signature(e);}else if(existing.draft.id===e.id){({draft,base}=existing);}else {draft=fromEntry(e);base=signature(e);}
 activeDeck=TYPES[draft.type].slots[0]||Object.keys(DECKS)[0];rendered=new Set();fanKey='';readingId=null;persist();setView('table');status('Ficha abierta');
}
function newDraft(){
 if(busy)return;if(!confirmReplace())return;
 const prev=draft.cards.length?draft.cards.map(({deck,cardId})=>({deck,cardId})):draft.last||[];
 draft={...emptyDraft(draft.type),last:prev};base=null;activeDeck=TYPES[draft.type].slots[0]||Object.keys(DECKS)[0];rendered=new Set();fanKey='';readingId=null;persist();setView('table');status('Nueva tirada');
}
function confirmReplace(){const old=currentEntry();return !(draft.name||draft.story||draft.cards.length)||!!old&&draft.name===old.name&&draft.story===(old.descriptionMarkdown||'')&&JSON.stringify(encounterMeta(draft))===JSON.stringify(old.oracleEncounter)||confirm('¿Iniciar una ficha nueva? Se sustituirá el borrador de esta pestaña; las fichas ya guardadas no se borran.');}
function urlFor(file,query={}){const p=new URLSearchParams({campaign:campaign.id,...query});for(const k of ['mode','scene'])if(params.has(k))p.set(k,params.get(k));return './'+file+'?'+p;}
function openFicha(){if(!currentEntry())return;window.open(urlFor('forja-entities.html',{entity:JSON.stringify([campaign.id,'entries','',draft.id]),sheet:'1'}),'_blank');}
function plainHtml(text){return text.split(/\r?\n/).map(line=>'<p>'+line.replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x])+'</p>').join('');}
function applyDraft(value){
 const next={...value,name:draft.name.trim(),updatedAt:new Date().toISOString(),oracleEncounter:encounterMeta(draft)};
 if((value.descriptionMarkdown||'')!==draft.story){next.descriptionMarkdown=draft.story;next.descriptionHtml=plainHtml(draft.story);if(Object.hasOwn(value,'description'))next.description=draft.story;}
 return next;
}
async function save(){
 if(busy||!campaign)return;if(!draft.name.trim()){notice('Escribe un nombre o genera uno antes de guardar.');$('encounterName').focus();return;}
 if(draft.name.trim().length>120){notice('El nombre puede tener hasta 120 caracteres.');return;}
 busy=true;render();status('Guardando ficha…');
 try{
  const fresh=await readCandidateProfile(db),c=fresh.profile.campaigns.find(x=>x.id===campaign.id);if(!c)throw Error('Campaña no disponible');
  let id=draft.id||crypto.randomUUID(),old=c.entries?.find(e=>e.id===id);
  if(old){
   if(!isEncounter(old)||signature(old)!==base)throw Error('La ficha cambió en otra ventana. El borrador se conserva; vuelve a abrir la versión guardada antes de editar.');
   const record=splitProfile(fresh.profile).records.find(r=>JSON.stringify(r.key)===JSON.stringify([c.id,'entries','',id]));
   if(!record)throw Error('Ficha no disponible');
   await updateRecord(db,record.key,fresh.revision,applyDraft(record.value));
  }else{
   if(draft.id&&base)throw Error('La ficha ya no existe. Puedes iniciar una nueva tirada sin restaurarla accidentalmente.');
   const plan=planManualFicha(fresh.profile,c.id,{kind:'entries',id,name:draft.name,type:'things',subtype:'story'},new Date().toISOString());
   const target=plan.profile.campaigns.find(x=>x.id===c.id),i=target.entries.findIndex(e=>e.id===id);
   target.entries[i]=applyDraft(target.entries[i]);await appendGenerated(db,c.id,fresh.revision,target,plan.ref,'manualFicha');
  }
  draft.id=id;draft.name=draft.name.trim();snapshot=await readCandidateProfile(db);campaign=snapshot.profile.campaigns.find(x=>x.id===c.id);
  base=signature(currentEntry());persist();try{localStorage.setItem('forja-oracle-saved',JSON.stringify({campaignId:c.id,revision:snapshot.revision,at:Date.now()}));}catch{}status('Ficha guardada en Cuaderno y Encuentros');notice('Ya puedes seleccionarla desde Atlas.');
  import('./board-backup.mjs').then(m=>m.boardBackupChanged()).catch(()=>{});
 }catch(e){persist();status('No se pudo guardar: '+e.message,true);notice('Tu borrador sigue disponible en esta mesa.');}
 finally{busy=false;render();}
}
async function load(id,entryId=null){
 $('oracleContent').inert=true;$('campaign').disabled=true;status('Cargando campaña…');
 try{
  snapshot=await readCandidateProfile(db);campaign=snapshot.profile.campaigns.find(c=>c.id===id)||snapshot.profile.campaigns.find(c=>c.id===snapshot.profile.activeCampaignId);if(!campaign)throw Error('No hay campaña disponible');
  $('campaign').replaceChildren();for(const c of snapshot.profile.campaigns)addOption($('campaign'),c.id,c.campaignName||c.id);$('campaign').value=campaign.id;
  drafts=readDrafts(campaign.id);const type=Object.hasOwn(TYPES,drafts._active)?drafts._active:Object.keys(TYPES).find(k=>drafts[k]?.draft?.cards?.length)||'npc';({draft,base}=stored(type));
  activeDeck=TYPES[draft.type].slots[0]||Object.keys(DECKS)[0];rendered=new Set();fanKey='';readingId=null;
  syncCampaignNavigation(campaign.id,campaign.campaignName,params.get('scene')||'');$('worldBack').href=urlFor('forja-entities.html',{library:'world'});
  if(entryId){const e=campaign.entries?.find(e=>e.id===entryId&&isEncounter(e));if(e){openEntry(e);return;}notice('El encuentro no está disponible.');}
  setView(view);status('Campaña · '+(campaign.campaignName||campaign.id));
 }catch(e){status(e.message,true);}
 finally{$('oracleContent').inert=false;$('campaign').disabled=false;}
}
for(const [k,d] of Object.entries(DECKS))addOption($('deckSelect'),k,d.icon+' '+d.label);
for(const [k,t] of Object.entries(TYPES))addOption($('libraryFilter'),k,t.label);
for(const [k,label] of Object.entries(NAME_STYLES))addOption($('nameStyle'),k,label);
$('libraryTab').onclick=()=>{persist();setView('library');};$('tableTab').onclick=()=>setView('table');$('newEncounter').onclick=newDraft;
for(const id of ['encounterSearch','libraryFilter','stateFilter'])$(id).addEventListener(id==='encounterSearch'?'input':'change',renderLibrary);
$('deckSelect').onchange=()=>{activeDeck=$('deckSelect').value;fanKey='';renderDeck();};
$('shuffleDeck').onclick=()=>{if(!busy){fanKey='';renderDeck();notice('Baraja mezclada.');$('oracleFan').classList.remove('shuffled');requestAnimationFrame(()=>$('oracleFan').classList.add('shuffled'));}};
$('drawCard').onclick=()=>{if(fan.length)chooseFromFan(fan[randomIndex(fan.length)]);};$('dealSpread').onclick=()=>saveAction(()=>{const n=fillSpread(draft);readingId=n.cards.at(-1)?.id||null;fanKey='';return n;});$('rerollSpread').onclick=()=>saveAction(()=>rerollSpread(draft));
$('resetSpread').onclick=()=>{if(confirm('¿Retirar todas las cartas, incluidas las fijadas? El nombre y la historia se conservan.'))saveAction(()=>{fanKey='';readingId=null;return {...draft,cards:[],last:resetSpread(draft).last};});};
$('encounterName').oninput=()=>{draft.name=$('encounterName').value;edited();};$('encounterStory').oninput=()=>{draft.story=$('encounterStory').value;edited();};$('oracleQuestion').oninput=()=>{draft.question=$('oracleQuestion').value;edited();};$('encounterState').onchange=()=>{draft.state=$('encounterState').value;edited();};$('nameStyle').onchange=()=>{draft.style=$('nameStyle').value;edited();};
$('randomName').onclick=()=>saveAction(()=>({...draft,name:generateName(draft.style,draft.name)}));$('saveEncounter').onclick=save;$('openFicha').onclick=openFicha;
$('campaign').onchange=async()=>{if(busy){$('campaign').value=campaign.id;return;}persist();await load($('campaign').value);};
window.addEventListener('pagehide',persist);
window.addEventListener('focus',async()=>{if(busy||!campaign||view!=='library')return;try{const fresh=await readCandidateProfile(db);const c=fresh.profile.campaigns.find(x=>x.id===campaign.id);if(c){snapshot=fresh;campaign=c;renderLibrary();}}catch{}});
try{db=await openForjaDB();await load(params.get('campaign'),params.get('entry'));}catch(e){status('No se pudo abrir la campaña: '+e.message,true);}
