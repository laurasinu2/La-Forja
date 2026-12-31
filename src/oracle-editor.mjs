import {rewardEditor} from './reward-editor.mjs';
import {attachScale,configure} from './level-rewards.mjs';
import {showBook,closeBook,encounters} from './world-book.mjs?v=3';
import {createMediaURLCache,paintFinalPortrait,portraitRenderKey} from './oracle-portrait-render.mjs?v=11';
import {choosePortrait,portraitContext,portraitById,portraitHints,portraitMatch,attachPortraitGallery,renderFinalCard} from './oracle-portraits.mjs?v=11';
import {inscribe,scatter,renderFanButtons,orderedReferenceCards,renderFinalReference} from './oracle-interaction.mjs?v=9b';
import {syncCampaignNavigation} from './forja-theme.mjs?v=oracle-1';
import {openForjaDB,readCandidateProfile,appendGenerated,splitProfile,updateRecord,readCandidateMedia,hashBlob} from './forja-db.mjs';
import {planManualFicha} from './ficha-authoring.mjs';
import {DECKS,deckArt,cardArt,TYPES,NAME_STYLES,emptyDraft,nextGuidedDeck,fanCandidates,tableFan,pickFanCard,randomIndex,fillSpread,rerollCard,rerollSpread,resetSpread,generateName,encounterMeta,fromEntry,isEncounter} from './oracle-model.mjs?v=portrait-10';
import {createOracleCharacter,validateOracleCharacter,characterFields,oracleReference,oracleBudget,DIFFICULTIES} from './oracle-character.mjs?v=6';
import {CR_VALUES,crXP,crLabel,playerLevel} from './dnd-encounter.mjs';
const $=id=>document.getElementById(id),params=new URLSearchParams(location.search);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const btn=(text,action,title)=>{const b=el('button',text);b.type='button';b.onclick=action;if(title){b.title=title;b.setAttribute('aria-label',title);}return b;};
const addOption=(select,value,label)=>select.add(new Option(label,value));
const clone=structuredClone;
let notebookOpen=false,resultsDirty=true;const portraitURLs=createMediaURLCache(id=>readCandidateMedia(db,id));let db,campaign,snapshot,draft=emptyDraft(),base=null,view=params.get('view')==='library'?'library':'table',busy=false,activeDeck='lineage',rendered=new Set(),drafts={},fan=[],fanKey='',readingId=null;
const stateLabels={prepared:'Preparado',used:'Utilizado',archived:'Archivado'};
const status=(text,error=false)=>{$('oracleStatus').textContent=text;$('oracleStatus').title=text;$('oracleStatus').dataset.error=String(error);};
const notice=text=>$('cardNotice').textContent=text||'';
const key=cid=>'forja-oracle-drafts-v1:'+cid;
const legacySignature=e=>e?JSON.stringify([e.name,e.descriptionMarkdown||'',e.descriptionHtml||'',e.oracleEncounter]):null;
const signature=e=>e?JSON.stringify([e.name,e.descriptionMarkdown||'',e.descriptionHtml||'',e.oracleEncounter,e.imageId,e.stats,e.attack]):null;
const signatureMatches=(e,value)=>value===signature(e)||!e?.oracleEncounter?.character&&value===legacySignature(e);
function restorePortrait(){const saved=currentEntry();if(!draft.portrait&&saved?.imageId)draft.portrait={kind:'existing',imageId:saved.imageId,...(saved.oracleEncounter?.portrait||{})};}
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
function saveAction(fn){if(busy)return false;try{const next=fn();if(next)draft=next;edited();notice('');render();return true;}catch(e){notice(e.message);return false;}}
function setNotebook(open){notebookOpen=open;$('oracleNotebook').hidden=!open;$('oracleWorkspace').dataset.notebook=String(open);$('toggleNotebook').setAttribute('aria-expanded',String(open));if(open&&resultsDirty)renderResults();}
function setView(next){view=next;$('toggleNotebook').hidden=next!=='table';$('resetSpread').hidden=next!=='table';$('tableView').hidden=next!=='table';$('libraryView').hidden=next!=='library';$('tableTab').setAttribute('aria-pressed',String(next==='table'));$('libraryTab').setAttribute('aria-pressed',String(next==='library'));if(next==='library')renderLibrary();else {closeBook($('encounterList'));render();}}
function selectType(type){
 if(!TYPES[type]||type===draft.type||busy)return;persist();({draft,base}=stored(type));restorePortrait();activeDeck=TYPES[type].slots[0]||Object.keys(DECKS)[0];rendered=new Set(draft.cards.map(c=>c.id));fanKey='';readingId=null;notice('');render();status('Borrador de '+TYPES[type].label.toLowerCase());
}
function renderTabs(){
 const host=$('createTabs');
 if(!host.children.length)for(const [id,t] of Object.entries(TYPES)){const b=btn(t.icon+' '+t.label,()=>selectType(id));b.dataset.type=id;host.append(b);}
 for(const b of host.children)b.setAttribute('aria-pressed',String(b.dataset.type===draft.type));
}
function currentDeck(){return draft.type==='free'?activeDeck:nextGuidedDeck(draft);}
function styleDeck(node,deck,cardId){
 const art=deckArt(deck);if(!art)return node;
 node.dataset.deck=deck;node.style.setProperty('--suit',art.color);node.style.setProperty('--deck-tone',art.back);
 const specific=cardArt(deck,cardId),visual=specific||art;
 if(visual.file)node.style.setProperty('--art-image','url("'+new URL('../assets/'+visual.file,import.meta.url).href+'")');else node.style.removeProperty('--art-image');
 node.style.setProperty('--art-x',visual.x+'%');node.style.setProperty('--art-y',visual.y+'%');return node;
}
function cardIllustration(){const art=el('span',undefined,'oracle-card-picture');art.setAttribute('aria-hidden','true');art.append(el('span',undefined,'oracle-card-illustration'));return art;}
function cardBack(){
 const back=el('span',undefined,'oracle-back');back.setAttribute('aria-hidden','true');
 const frame=el('span',undefined,'oracle-back-frame'),top=el('span','☾','oracle-back-moon'),middle=el('span','✦','oracle-back-star'),bottom=el('span','☽','oracle-back-moon');frame.append(top,middle,bottom);back.append(frame);return back;
}
function chooseFromFan(cardId,source,expectedDeck=currentDeck()){
 const deck=currentDeck();if(!deck||deck!==expectedDeck||busy||!fan.includes(cardId))return false;
 // Capture optional visuals first, but the pick must not depend on them.
 let from=null,back=null;
 try{const visual=source?.querySelector('.oracle-back')||source,rect=visual?.getBoundingClientRect();if(rect){from={x:rect.left+rect.width/2,y:rect.top+rect.height/2,w:visual.offsetWidth,h:visual.offsetHeight};back=source.cloneNode(true);}}catch{}
 const ok=saveAction(()=>{const next=pickFanCard(draft,deck,cardId);readingId=next.cards.at(-1).id;fanKey='';return next;});
 if(ok&&from&&back&&readingId)try{flyCard(from,back,readingId);}catch(err){console.warn('No se pudo animar la carta',err);}
 return ok;
}
function flyCard(from,back,id){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches||!Element.prototype.animate)return;
 const target=[...$('oracleCards').querySelectorAll('[data-card-id]')].find(e=>e.dataset.cardId===id);if(!target)return;
 const face=target.querySelector('.oracle-card-face');
 target.classList.remove('new-card');
 const to=face.getBoundingClientRect();
 if(!to.width||!from.w||!from.h||to.bottom<0||to.top>innerHeight){target.classList.add('new-card');return;}
 const card=draft.cards.find(c=>c.id===id);if(!card)return;
 // The object has two independent faces and four thickness panels. It flips
 // as a solid instead of stretching a flat back into a differently shaped card.
 const flight=el('div',undefined,'oracle-flight');flight.setAttribute('aria-hidden','true');styleDeck(flight,card.deck,card.cardId);
 const solid=el('div',undefined,'oracle-flight-solid'),rear=el('div',undefined,'oracle-flight-back'),front=el('div',undefined,'oracle-flight-front');
 rear.append(back.firstElementChild);
 front.append(cardIllustration());inscribe(front,card.title);
 solid.append(rear,front);
 for(const side of ['left','right','top','bottom'])solid.append(el('span',undefined,'oracle-flight-edge oracle-flight-edge-'+side));
 flight.append(solid);
 Object.assign(flight.style,{left:from.x-from.w/2+'px',top:from.y-from.h/2+'px',width:from.w+'px',height:from.h+'px'});
 const landingScale=Math.min(to.width/from.w,to.height/from.h,1.18),landX=to.left+to.width/2,landY=to.top+Math.min(to.height,from.h*landingScale)/2;
 const dx=landX-from.x,dy=landY-from.y,dir=dx<0?-1:1,curve=Math.min(32,Math.abs(dx)*.08),lift=Math.min(27,from.h*.15),duration=600;
 const point=t=>({x:dx*t+Math.sin(Math.PI*t)*curve*dir,y:dy*t-Math.sin(Math.PI*t)*lift});
 const shadow=el('div',undefined,'oracle-flight-shadow');shadow.setAttribute('aria-hidden','true');
 Object.assign(shadow.style,{left:from.x-from.w*.45+'px',top:from.y-from.h*.30+'px',width:from.w*.90+'px',height:from.h*.60+'px'});
 const particles=[];let cleaned=false,timer;
 const reveal=()=>{if(cleaned)return;cleaned=true;clearTimeout(timer);flight.remove();shadow.remove();particles.forEach(x=>x.remove());target.style.visibility='';if(target.isConnected)try{face.animate([{transform:'translateY(-2px) rotateX(5deg)',opacity:.85},{transform:'none',opacity:1}],{duration:150,easing:'ease-out'});}catch{}};
 // A failed or interrupted animation must never leave a card invisible.
 timer=setTimeout(reveal,duration+400);
 try{document.body.append(shadow,flight);target.style.visibility='hidden';
 const times=[0,.18,.38,.58,.78,1];
 const motion=times.map(t=>{const p=point(t);return {offset:t,transform:'translate('+p.x+'px,'+p.y+'px)'};});
 const pitch=parseFloat(getComputedStyle(target).getPropertyValue('--pitch'))||0; const lay=parseFloat(getComputedStyle(target).getPropertyValue('--lay'))||0;
 const spin=times.map(t=>{const s=1+(landingScale-1)*t+Math.sin(Math.PI*t)*.045;return {offset:t,transform:'rotateZ('+(lay*t-9*(1-t)+Math.sin(Math.PI*t)*12*dir)+'deg) rotateX('+(34*(1-t)+pitch*t+Math.sin(Math.PI*t)*22)+'deg) rotateY('+(180*(t*t*(3-2*t)))+'deg) scale('+s+')'};});
 const shadows=times.map(t=>{const p=point(t),height=Math.sin(Math.PI*t);return {offset:t,transform:'translate('+p.x+'px,'+(p.y+height*22+5)+'px) scale('+(1-height*.20)+')',opacity:.36-height*.19};});
 for(let i=1;i<=7;i++){const t=i/8,p=point(t),star=el('i',undefined,'oracle-flight-spark');star.setAttribute('aria-hidden','true');Object.assign(star.style,{left:from.x+p.x+'px',top:from.y+p.y+'px',width:'2px',height:'2px'});document.body.append(star);particles.push(star);const a=star.animate([{opacity:0},{opacity:.72,offset:.24},{opacity:0,transform:'translateY(7px)'}],{duration:260,delay:t*duration,fill:'both'});a.finished.then(()=>star.remove(),()=>star.remove());}
 const timing={duration,easing:'cubic-bezier(.25,.55,.35,1)',fill:'forwards'};
 shadow.animate(shadows,timing);solid.animate(spin,timing);const animation=flight.animate(motion,timing);
 animation.finished.then(reveal,reveal);
 }catch(err){reveal();console.warn('Animación omitida',err);}
}
function renderDeck(){
 const deck=currentDeck(),guided=draft.type!=='free',slots=TYPES[draft.type].slots,done=slots.filter(d=>draft.cards.some(c=>c.deck===d)).length;
 $('freeDeckBar').hidden=guided;$('deckSelect').value=activeDeck;
 $('spreadProgress').hidden=!guided;$('spreadProgress').max=slots.length||1;$('spreadProgress').value=done;
 $('deckCount').textContent=guided?done+' de '+slots.length+' cartas':draft.cards.length+' cartas elegidas';
 $('deckStep').textContent=guided?(deck?'Siguiente carta · '+(done+1)+' de '+slots.length:'Tirada completa'):'Tirada libre';
 $('deckName').textContent=deck?DECKS[deck].label:'Todas las cartas reveladas';if(deck)styleDeck($('deckName').parentElement.parentElement,deck);
 const host=$('oracleFan'),candidates=deck?fanCandidates(draft,deck):[],key=deck+'|'+candidates.join(',');
 const changedDeck=fanKey!==key;if(changedDeck){fan=deck?tableFan(draft,deck):[];fanKey=key;}
 host.setAttribute('aria-label',deck?fan.length+' cartas de '+candidates.length+' disponibles':'Tirada completa');
 if(deck)$('deckStep').textContent+=' · '+candidates.length+' disponibles';
 host.replaceChildren();host.classList.toggle('new-deck',changedDeck&&!!deck);host.dataset.complete=String(!deck);
 if(!deck){const msg=el('div',undefined,'oracle-complete');msg.append(el('span','✧'),el('strong','Tu tirada está completa'),el('small','Escribe tu historia en el Cuaderno o repite las cartas que quieras cambiar.'));host.append(msg);}
 else if(!fan.length){host.append(el('p','No quedan cartas disponibles en este mazo.','oracle-complete'));}
 else renderFanButtons(host,fan,deck,{label:DECKS[deck].label,styleDeck,cardBack,onChoose:chooseFromFan,disabled:busy||draft.cards.length>=60});
 $('drawCard').disabled=busy||!fan.length||draft.cards.length>=60;$('shuffleDeck').disabled=busy||fan.length<2;
 $('drawCard').hidden=!deck;$('dealSpread').hidden=!guided||!deck;$('dealSpread').disabled=busy||!deck;
}
function showReading(id,open=false){
 const c=draft.cards.find(x=>x.id===id);readingId=c?.id||null;$('oracleReading').hidden=true;if(!c)return;
 styleDeck($('oracleReading'),c.deck);$('readingContext').textContent=c.context;$('readingTitle').textContent=c.title;$('readingMeaning').textContent=c.meaning;
 if(open){setNotebook(true);const detail=[...$('oracleResults').children].find(x=>x.dataset.card===id);if(detail)detail.open=true;}
}
function renderCards(){
 const host=$('oracleCards');host.replaceChildren();
 const slots=TYPES[draft.type].slots,next=currentDeck(),newIds=new Set();
 const rows=draft.type==='free'?draft.cards.map(c=>({deck:c.deck,card:c})):[...slots.map(deck=>({deck,card:draft.cards.find(c=>c.deck===deck)})),...draft.cards.filter(c=>!slots.includes(c.deck)||draft.cards.find(x=>x.deck===c.deck)!==c).map(c=>({deck:c.deck,card:c}))];
 host.dataset.free=String(draft.type==='free');host.dataset.long=String(rows.length>9);host.dataset.dense=String(draft.cards.length>14);host.style.setProperty('--slot-count',Math.max(1,Math.min(rows.length,10)));host.style.setProperty('--balanced-columns',String(Math.ceil(rows.length/2)));let dealOrder=0;
 if(!rows.length){host.append(el('p','Elige la primera carta para comenzar tu tirada libre.','oracle-free-empty'));}
 for(const {deck,card:c} of rows){
  const d=DECKS[deck],slot=el('div',undefined,'oracle-slot');styleDeck(slot,deck,c?.cardId);slot.dataset.active=String(!c&&deck===next);slot.append(el('span',c?.context||d.label,'oracle-slot-label'));
  if(!c){
   const b=btn('',()=>{const fanCard=$('oracleFan').querySelector('button');fanCard?.focus();},'Baraja de '+d.label);b.className='oracle-slot-back';b.disabled=deck!==next||busy;const mark=el('span','✧','oracle-slot-mark');mark.setAttribute('aria-hidden','true');b.append(mark);slot.append(b);host.append(slot);continue;
  }
  const card=el('article',undefined,'oracle-card');card.dataset.locked=String(!!c.locked);card.dataset.cardId=c.id;if(!rendered.has(c.id)){card.classList.add('new-card');card.style.setProperty('--deal-order',String(dealOrder++));}newIds.add(c.id);
  const face=btn('',()=>showReading(c.id,true),'Leer '+c.title);face.className='oracle-card-face';const emblem=el('span',d.icon,'oracle-card-emblem');emblem.setAttribute('aria-hidden','true');face.append(cardIllustration(),el('strong',c.title,'oracle-card-title'),el('span',c.meaning,'oracle-card-meaning'));card.append(face);
  const actions=el('div',undefined,'oracle-card-buttons'),lock=btn(c.locked?'🔒':'♧',()=>saveAction(()=>({...draft,cards:draft.cards.map(x=>x.id===c.id?{...x,locked:!x.locked}:x)})),c.locked?'Desbloquear '+c.title:'Fijar '+c.title);lock.setAttribute('aria-pressed',String(!!c.locked));
  const reroll=btn('⟳',()=>saveAction(()=>{const n=rerollCard(draft,c.id);if(n===draft)throw Error('No quedan alternativas libres en este mazo.');readingId=n.cards.find(x=>x.id!==c.id&&!draft.cards.some(y=>y.id===x.id))?.id||null;return n;}),'Repetir '+c.title),remove=btn('×',()=>saveAction(()=>({...draft,cards:draft.cards.filter(x=>x.id!==c.id)})),'Retirar '+c.title);
  reroll.disabled=remove.disabled=!!c.locked||busy;actions.append(reroll,lock,remove);card.append(actions);slot.append(card);host.append(slot);
 }
 scatter(host,draft,slots,{styleDeck,cardIllustration,cardBack,deckLabel:d=>DECKS[d].label});rendered=newIds;
 showReading(draft.cards.some(c=>c.id===readingId)?readingId:draft.cards.at(-1)?.id);
}
function renderResults(){
 resultsDirty=false;const host=$('oracleResults'),opened=new Set([...host.querySelectorAll('details[open]')].map(e=>e.dataset.card));host.replaceChildren();$('resultCount').textContent=draft.cards.length+' cartas';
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
 resultsDirty=true;renderDeck();renderCards();if(notebookOpen)renderResults();$('finishSpread').hidden=!(draft.cards.length&&(draft.type==='free'||!nextGuidedDeck(draft)));
}
function renderLibrary(){
 const host=$('encounterList');host.replaceChildren();const q=$('encounterSearch').value.trim().toLocaleLowerCase('es'),kind=$('libraryFilter').value,state=$('stateFilter').value;
 const rows=(campaign?.entries||[]).filter(isEncounter).filter(e=>(!kind||e.oracleEncounter.type===kind)&&(!state?e.oracleEncounter.state!=='archived':e.oracleEncounter.state===state)&&(!q||[e.name,e.descriptionMarkdown,TYPES[e.oracleEncounter.type].label].join(' ').toLocaleLowerCase('es').includes(q))).sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')));
 showBook(host,encounters(rows,TYPES,stateLabels),{
  campaignId:campaign?.id,key:JSON.stringify([campaign?.id,'encounters',kind,state,q?'search':'all']),title:'Encuentros',
  empty:'No hay encuentros en esta selección. Usa «Nueva tirada» para crear uno.',
  open:({entry:e})=>{openEntry(e);if(draft.id===e.id&&view==='table')openCharacter();},
  art:(pic,x)=>{
   const m=x.entry.oracleEncounter,card=m.cards?.find(c=>cardArt(c.deck,c.cardId))||m.cards?.[0];
   styleDeck(pic,card?.deck||TYPES[m.type].slots[0]||'theme',card?.cardId);
   pic.append(cardIllustration());if(x.imageId)attachPortrait(pic,x.imageId,x.name);
  }
 });
}
function openEntry(e){
 if(busy)return;persist();const existing=stored(e.oracleEncounter.type);
 if(existing.draft.id!==e.id&&(existing.draft.name||existing.draft.story||existing.draft.cards.length)){const storedEntry=campaign.entries?.find(x=>x.id===existing.draft.id);const clean=storedEntry&&storedEntry.name===existing.draft.name&&(storedEntry.descriptionMarkdown||'')===existing.draft.story&&JSON.stringify(storedEntry.oracleEncounter)===JSON.stringify(encounterMeta(existing.draft));if(!clean&&!confirm('Hay un borrador de este tipo. ¿Sustituirlo por la ficha guardada?'))return;}
 if(existing.draft.id===e.id&&!signatureMatches(e,existing.base)){if(!confirm('La ficha cambió desde que abriste este borrador. ¿Cargar la versión guardada y descartar el borrador anterior?'))return;draft=fromEntry(e);base=signature(e);}else if(existing.draft.id===e.id){({draft,base}=existing);}else {draft=fromEntry(e);base=signature(e);}
 restorePortrait();activeDeck=TYPES[draft.type].slots[0]||Object.keys(DECKS)[0];rendered=new Set(draft.cards.map(c=>c.id));fanKey='';readingId=null;persist();setView('table');status('Ficha abierta');
}
function newDraft(){
 if(busy)return;if(!confirmReplace())return;
 const prev=draft.cards.length?draft.cards.map(({deck,cardId})=>({deck,cardId})):draft.last||[];
 draft={...emptyDraft(draft.type),last:prev};base=null;activeDeck=TYPES[draft.type].slots[0]||Object.keys(DECKS)[0];rendered=new Set(draft.cards.map(c=>c.id));fanKey='';readingId=null;persist();setView('table');status('Nueva tirada');
}
function confirmReplace(){const old=currentEntry();return !(draft.name||draft.story||draft.cards.length)||!!old&&draft.name===old.name&&draft.story===(old.descriptionMarkdown||'')&&JSON.stringify(encounterMeta(draft))===JSON.stringify(old.oracleEncounter)||confirm('¿Iniciar una ficha nueva? Se sustituirá el borrador de esta pestaña; las fichas ya guardadas no se borran.');}
function urlFor(file,query={}){const p=new URLSearchParams({campaign:campaign.id,...query});for(const k of ['mode','scene'])if(params.has(k))p.set(k,params.get(k));return './'+file+'?'+p;}
function openFicha(){if(!currentEntry())return;window.open(urlFor('forja-entities.html',{entity:JSON.stringify([campaign.id,'entries','',draft.id]),sheet:'1'}),'_blank');}
function plainHtml(text){return text.split(/\r?\n/).map(line=>'<p>'+line.replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x])+'</p>').join('');}
function applyDraft(value,media){
 const next={...characterFields(value,draft.character),name:draft.name.trim(),updatedAt:new Date().toISOString(),oracleEncounter:encounterMeta(draft),...(media?{imageId:media.id}:{})};
 if((value.descriptionMarkdown||'')!==draft.story){next.descriptionMarkdown=draft.story;next.descriptionHtml=plainHtml(draft.story);if(Object.hasOwn(value,'description'))next.description=draft.story;}
 if(!draft.character){delete next.forjaScale;return next}
 const pc=draft.character,settings={...pc.rewardOptions,difficulty:pc.difficulty,playerId:pc.playerId,enabled:pc.levelOverride==null};
 attachScale(next,campaign.players||[],settings);
 return configure(next,campaign.players||[],settings);
}
async function save(){
 if(busy||!campaign)return false;if(!draft.name.trim()){notice('Escribe un nombre o genera uno antes de guardar.');if($('characterDialog').open)$('finalName').focus();else{setNotebook(true);$('encounterName').focus();}return false;}
 if(draft.name.trim().length>120){notice('El nombre puede tener hasta 120 caracteres.');return false;}
 try{if(draft.character)draft.character=validateOracleCharacter(draft.character);}catch(e){finalStatus(e.message,true);notice(e.message);return false;}
 busy=true;render();status('Guardando ficha…');
 try{
  const fresh=await readCandidateProfile(db),c=fresh.profile.campaigns.find(x=>x.id===campaign.id);if(!c)throw Error('Campaña no disponible');
  let id=draft.id||crypto.randomUUID(),old=c.entries?.find(e=>e.id===id);
  const media=await preparePortrait(draft.portrait);
  if(old){
   if(!isEncounter(old)||!signatureMatches(old,base))throw Error('La ficha cambió en otra ventana. El borrador se conserva; vuelve a abrir la versión guardada antes de editar.');
   const record=splitProfile(fresh.profile).records.find(r=>JSON.stringify(r.key)===JSON.stringify([c.id,'entries','',id]));
   if(!record)throw Error('Ficha no disponible');
   await updateRecord(db,record.key,fresh.revision,applyDraft(record.value,media),media);
  }else{
   if(draft.id&&base)throw Error('La ficha ya no existe. Puedes iniciar una nueva tirada sin restaurarla accidentalmente.');
   const plan=planManualFicha(fresh.profile,c.id,{kind:'entries',id,name:draft.name,type:'things',subtype:'story'},new Date().toISOString());
   const target=plan.profile.campaigns.find(x=>x.id===c.id),i=target.entries.findIndex(e=>e.id===id);
   target.entries[i]=applyDraft(target.entries[i],media);await appendGenerated(db,c.id,fresh.revision,target,plan.ref,'manualFicha',media);
  }
  draft.id=id;draft.name=draft.name.trim();if(media){const p=draft.portrait;draft.portrait={kind:'existing',imageId:media.id,...(p?.catalogId?{catalogId:p.catalogId,lineageId:p.lineageId,vocationId:p.vocationId}:{})};}snapshot=await readCandidateProfile(db);campaign=snapshot.profile.campaigns.find(x=>x.id===c.id);
  base=signature(currentEntry());persist();try{localStorage.setItem('forja-oracle-saved',JSON.stringify({campaignId:c.id,revision:snapshot.revision,at:Date.now()}));}catch{}status('Ficha guardada en Cuaderno y Encuentros');notice('Ya puedes seleccionarla desde Atlas.');
  import('./board-backup.mjs').then(m=>m.boardBackupChanged()).catch(()=>{});finalStatus('Carta guardada en Encuentros');return true;
 }catch(e){persist();status('No se pudo guardar: '+e.message,true);notice('Tu borrador sigue disponible en esta mesa.');finalStatus(e.message,true);return false;}
 finally{busy=false;render();}
}
async function load(id,entryId=null){
 $('oracleContent').inert=true;$('campaign').disabled=true;status('Cargando campaña…');
 try{
  snapshot=await readCandidateProfile(db);campaign=snapshot.profile.campaigns.find(c=>c.id===id)||snapshot.profile.campaigns.find(c=>c.id===snapshot.profile.activeCampaignId);if(!campaign)throw Error('No hay campaña disponible');
  $('campaign').replaceChildren();for(const c of snapshot.profile.campaigns)addOption($('campaign'),c.id,c.campaignName||c.id);$('campaign').value=campaign.id;
  drafts=readDrafts(campaign.id);const type=Object.hasOwn(TYPES,drafts._active)?drafts._active:Object.keys(TYPES).find(k=>drafts[k]?.draft?.cards?.length)||'npc';({draft,base}=stored(type));restorePortrait();
  activeDeck=TYPES[draft.type].slots[0]||Object.keys(DECKS)[0];rendered=new Set(draft.cards.map(c=>c.id));fanKey='';readingId=null;
  syncCampaignNavigation(campaign.id,campaign.campaignName,params.get('scene')||'');$('worldBack').href=urlFor('forja-entities.html',{library:'world'});
  if(entryId){const e=campaign.entries?.find(e=>e.id===entryId&&isEncounter(e));if(e){openEntry(e);return;}notice('El encuentro no está disponible.');}
  setView(view);status('Campaña · '+(campaign.campaignName||campaign.id));
 }catch(e){status(e.message,true);}
 finally{$('oracleContent').inert=false;$('campaign').disabled=false;}
}
function finalStatus(message='',error=false){$('finalStatus').textContent=message;$('finalStatus').dataset.error=String(error);}
const signed=n=>Number(n)>=0?'+'+n:String(n);
function attachPortrait(host,id,alt){
 if(!id)return;
 portraitURLs.get(id).then(src=>{
  if(!src||!host.isConnected)return;
  const img=el('img');img.alt=alt||'Retrato';img.onerror=()=>{img.remove();portraitURLs.forget(id);};img.src=src;host.append(img);
 });
}
function previewFinal(force=false){
 const portrait=draft.portrait,entry=portraitById(portrait?.catalogId),host=$('finalPreview');
 if(force)delete host._portraitKey;
 renderFinalCard(host,draft,{crLabel,artKey:portraitRenderKey(draft),paintArt:art=>{
  paintFinalPortrait(art,draft,{getMediaURL:id=>portraitURLs.get(id),forgetMedia:id=>portraitURLs.forget(id),onState:result=>{
   $('portraitStatus').textContent=result.text;
   $('portraitStatus').hidden=!result.text;
   $('retryPortrait').hidden=!['fallback','unavailable'].includes(result.kind);
   $('portraitRepair').hidden=!result.choice;
   $('portraitRepair').onclick=result.choice?()=>{draft.portrait=result.choice;edited();previewFinal(true);}:null;
  }});
 }});
 $('portraitTags').textContent=entry?entry.lineage+' · '+entry.vocation+(portraitMatch(entry,portraitHints(draft))==='Sin coincidencia'?'':' · '+portraitMatch(entry,portraitHints(draft))):portrait?.kind==='upload'?'Retrato propio':portrait?.kind==='oracleArt'?'Ilustración de la tirada':portrait?.kind==='existing'?'Retrato guardado':'';
}
$('retryPortrait').onclick=()=>previewFinal(true);
const openPortraitGallery=attachPortraitGallery($('portraitDialog'),{getDraft:()=>draft,onSelect:p=>{draft.portrait=p;edited();previewFinal();}});
$('browsePortraits').onclick=openPortraitGallery;
function optionsFromForm(){
 const v=$('characterReference').value;
 return {difficulty:$('characterDifficulty').value,playerId:$('characterPlayer').value,levelOverride:v===''?null:Math.max(1,Math.min(20,Math.round(Number(v)||1)))};
}
function budgetLabel(){
 const o=optionsFromForm(),level=o.levelOverride??oracleReference(campaign,o.playerId),budget=oracleBudget(campaign,o.difficulty,o.playerId,o.levelOverride);
 $('characterBudget').textContent='Referencia: nivel '+level+' · Presupuesto '+budget.toLocaleString('es')+' XP'+(o.difficulty==='challenge'?' · Desafío propio ×1,5 Alto':'')+' · Estadísticas orientativas y editables.';
}
function drawTreasure(){
 const host=$('characterTreasure'),pc=draft.character;
 if(!host||!pc)return;
 host.replaceChildren();
 const settings={...pc.rewardOptions,difficulty:pc.difficulty,playerId:pc.playerId,enabled:pc.levelOverride==null};
 const v={stats:{maxhp:pc.hp,ac:pc.ac,cr:pc.cr,xp:pc.xp},oracleEncounter:{character:pc},name:draft.name,type:'Humanoide'};
 attachScale(v,campaign.players||[],settings,currentEntry()?.forjaScale);
 const control=rewardEditor(host,v,campaign.players||[],settings,()=>{pc.rewardOptions=control.read();edited()},{locked:true});
 pc.rewardOptions=control.read();
}
function drawCharacterFields(){
 drawTreasure();
 const host=$('characterFields');host.replaceChildren();const p=draft.character;if(!p)return;
 const defs=[['className','Clase u oficio','text'],['level','Nivel del PNJ','number',1,20],['hp','Puntos de vida','number',1,1000000],['ac','Clase de armadura','number',0,1000],['cr','Valor de desafío','cr'],['xp','XP de recompensa','number',0,1000000000],['attackName','Ataque','text'],['hitBonus','Bonificador de acierto','number',-1000,1000],['damageDice','Dados de daño','text'],['damageBonus','Bonificador de daño','number',-1000,1000]];
 for(const [key,label,type,min,max] of defs){
  const l=el('label',label),input=el(type==='cr'?'select':'input');input.dataset.characterField=key;
  if(type==='cr'){for(const cr of CR_VALUES)addOption(input,String(cr),crLabel(cr));}
  else {input.type=type;if(type==='number'){input.min=min;input.max=max;input.step=1;}else input.maxLength=120;}
  input.value=p[key]??'';input.oninput=()=>{p[key]=type==='number'||type==='cr'?(input.value===''?'':Number(input.value)):input.value;if(key==='cr'){p.xp=crXP(p.cr);host.querySelector('[data-character-field=xp]').value=p.xp;}edited();previewFinal();};
  if(['cr','hp','xp'].includes(key))input.onchange=drawTreasure;l.append(input);host.append(l);
 }
}
function regenerateCharacter(){
 const o=optionsFromForm(),rewardOptions=draft.character?.rewardOptions;draft.character=createOracleCharacter(campaign,draft.cards,{...o,className:draft.character?.className,attackName:draft.character?.attackName});draft.character.rewardOptions=rewardOptions;$('includeCombat').checked=true;$('characterCombat').hidden=false;drawCharacterFields();budgetLabel();edited();previewFinal();
}
function renderFinalSpread(){
 renderFinalReference($('finalSpreadCards'),$('finalSpreadDetail'),$('finalSpreadCount'),orderedReferenceCards(draft.cards,TYPES[draft.type]?.slots),{styleDeck,cardIllustration,deckLabel:deck=>DECKS[deck]?.label||deck,showMeaning:true});
}
function openCharacter(){
 if(busy||!campaign)return;
 if(!draft.name.trim())draft.name=generateName(draft.style,draft.name);
 restorePortrait();if(!draft.portrait||draft.portrait.kind==='random'||draft.portrait.auto&&draft.portrait.context!==portraitContext(draft))draft.portrait=choosePortrait(draft);
 if(['fallback','unavailable'].includes($('finalPreview').querySelector('.oracle-final-art')?.dataset.portraitState))delete $('finalPreview')._portraitKey;
 $('finalName').value=draft.name;$('finalStory').value=draft.story;
 const select=$('characterPlayer');select.replaceChildren();addOption(select,'','Jugadores activos');
 for(const p of campaign.players||[])addOption(select,p.id,(p.characterName||p.name||'Jugador')+' · nivel '+playerLevel(p));
 const character=draft.character;$('characterDifficulty').value=character?.difficulty||'moderate';select.value=character?.playerId||'';$('characterReference').value=character?.levelOverride??'';
 $('includeCombat').checked=!!character||['npc','encounter'].includes(draft.type);$('characterCombat').hidden=!$('includeCombat').checked;
 if($('includeCombat').checked&&!character)regenerateCharacter();else {drawCharacterFields();budgetLabel();previewFinal();}
 $('portraitUpload').value='';finalStatus();renderFinalSpread();edited();$('encounterName').value=draft.name;$('characterDialog').showModal();
}
async function loadImage(src){const img=new Image();img.src=src;await img.decode();return img;}
async function canvasBlob(canvas,type='image/webp',quality=.84){const blob=await new Promise(resolve=>canvas.toBlob(resolve,type,quality));if(!blob)throw Error('No se pudo preparar el retrato');return blob;}
async function makeUpload(file){
 if(!file||!['image/png','image/jpeg','image/webp','image/avif'].includes(file.type)||file.size>25*1024*1024||!file.size)throw Error('Selecciona PNG, JPEG, WebP o AVIF de hasta 25 MB.');
 const url=URL.createObjectURL(file);try{
  const img=await loadImage(url);if(img.naturalWidth*img.naturalHeight>50000000)throw Error('Imagen demasiado grande');
  const ratio=Math.min(1,900/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  return {kind:'upload',data:canvas.toDataURL('image/webp',.82),name:file.name.slice(0,160)};
 }finally{URL.revokeObjectURL(url);}
}
async function preparePortrait(p){
 if(!p||p.kind==='existing')return null;
 let blob,name;
 if(p.kind==='upload'){if(!/^data:image\/(?:webp|png|jpeg);base64,/.test(p.data))throw Error('Retrato no válido');blob=await (await fetch(p.data)).blob();name=p.name||'Retrato del encuentro';}
 else if(p.kind==='catalog'){
  const entry=portraitById(p.catalogId);if(!entry)throw Error('Retrato no válido');
  const img=await loadImage(new URL('../assets/'+entry.file,import.meta.url).href),canvas=document.createElement('canvas'),w=img.naturalWidth/4,h=img.naturalHeight/2;
  canvas.width=Math.floor(w);canvas.height=Math.floor(h);canvas.getContext('2d').drawImage(img,entry.index%4*w,Math.floor(entry.index/4)*h,w,h,0,0,canvas.width,canvas.height);blob=await canvasBlob(canvas,'image/webp',.9);name='Retrato · '+entry.lineage+' · '+entry.vocation+'.webp';
 }
 else if(p.kind==='oracleArt'){
  const art=cardArt(p.deck,p.cardId);if(!art)throw Error('Ilustración no válida');
  const img=await loadImage(new URL('../assets/'+art.file,import.meta.url).href),canvas=document.createElement('canvas'),w=img.naturalWidth/4,h=img.naturalHeight/6;
  canvas.width=Math.floor(w);canvas.height=Math.floor(h);canvas.getContext('2d').drawImage(img,art.index%4*w,Math.floor(art.index/4)*h,w,h,0,0,canvas.width,canvas.height);blob=await canvasBlob(canvas);name='Ilustración del oráculo.webp';
 }
 else if(p.kind==='random'){
  const index=Number(p.index);if(!Number.isInteger(index)||index<0||index>=20)throw Error('Retrato no válido');
  const art=cardArt(index<10?'lineage':'vocation',String(index%10)),img=await loadImage(new URL('../assets/'+art.file,import.meta.url).href),canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const w=img.naturalWidth/4,h=img.naturalHeight/6;canvas.getContext('2d').drawImage(img,art.index%4*w,Math.floor(art.index/4)*h,w,h,0,0,256,256);blob=await canvasBlob(canvas);name='Retrato del oráculo';
 }else throw Error('Retrato no válido');
 const id=crypto.randomUUID();return {id,index:{id,name,type:blob.type,path:'media/'+id},blob,sha256:await hashBlob(blob)};
}
$('toggleNotebook').onclick=()=>setNotebook(!notebookOpen);$('closeNotebook').onclick=()=>setNotebook(false);
$('finishSpread').onclick=openCharacter;$('finalCard').onclick=openCharacter;
$('closeCharacter').onclick=()=>{if(!busy)$('characterDialog').close();};$('characterDialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('finalName').oninput=()=>{draft.name=$('finalName').value;$('encounterName').value=draft.name;edited();previewFinal();};
$('finalStory').oninput=()=>{draft.story=$('finalStory').value;$('encounterStory').value=draft.story;edited();previewFinal();};
$('randomPortrait').onclick=()=>{draft.portrait=choosePortrait(draft,draft.portrait);edited();previewFinal();};
$('portraitUpload').onchange=async()=>{const file=$('portraitUpload').files[0];if(!file)return;const originalDraft=draft;$('saveFinalCard').disabled=true;try{const p=await makeUpload(file);if(draft!==originalDraft||!$('characterDialog').open)return;draft.portrait=p;edited();previewFinal();finalStatus('Retrato preparado');}catch(e){finalStatus(e.message,true);}finally{$('saveFinalCard').disabled=false;}};
$('includeCombat').onchange=()=>{if($('includeCombat').checked){regenerateCharacter();}else{if(currentEntry()?.oracleEncounter?.character&&!confirm('¿Quitar el perfil de combate de esta carta?')){$('includeCombat').checked=true;return;}draft.character=null;$('characterCombat').hidden=true;edited();previewFinal();}};
for(const id of ['characterDifficulty','characterPlayer','characterReference'])$(id).onchange=regenerateCharacter;
$('generateCharacter').onclick=regenerateCharacter;
$('saveFinalCard').onclick=async()=>{if(busy)return;$('saveFinalCard').disabled=true;const form=$('characterDialog').querySelector('.oracle-character-form');form.inert=true;try{if(await save()){$('characterDialog').close();setNotebook(false);setView('library');}}finally{form.inert=false;$('saveFinalCard').disabled=false;}};
window.addEventListener('pagehide',event=>{if(!event.persisted)portraitURLs.dispose();});

for(const [k,d] of Object.entries(DECKS))addOption($('deckSelect'),k,d.icon+' '+d.label);
for(const [k,t] of Object.entries(TYPES))addOption($('libraryFilter'),k,t.label);
for(const [k,label] of Object.entries(NAME_STYLES))addOption($('nameStyle'),k,label);
$('tableTab').after(btn('↓ PDF',async()=>{
 if(!campaign||busy)return;
 try{const {exportBooks}=await import('./book-pdf.mjs');exportBooks(db,campaign.id,'oracle')}
 catch(e){status(e.message,true)}
},'Exportar la Mesa del Oráculo a PDF'));
$('libraryTab').onclick=()=>{persist();setView('library');};$('tableTab').onclick=()=>setView('table');$('newEncounter').onclick=newDraft;
for(const id of ['encounterSearch','libraryFilter','stateFilter'])$(id).addEventListener(id==='encounterSearch'?'input':'change',renderLibrary);
$('deckSelect').onchange=()=>{activeDeck=$('deckSelect').value;fanKey='';renderDeck();};
$('shuffleDeck').onclick=()=>{if(!busy){fanKey='';renderDeck();notice('Baraja mezclada.');$('oracleFan').classList.remove('shuffled');requestAnimationFrame(()=>$('oracleFan').classList.add('shuffled'));}};
$('drawCard').onclick=()=>{if(fan.length){const i=randomIndex(fan.length);chooseFromFan(fan[i],$('oracleFan').children[i]);}};$('dealSpread').onclick=()=>saveAction(()=>{const n=fillSpread(draft);readingId=n.cards.at(-1)?.id||null;fanKey='';return n;});$('rerollSpread').onclick=()=>saveAction(()=>rerollSpread(draft));
$('resetSpread').onclick=()=>{if(confirm('¿Retirar todas las cartas, incluidas las fijadas? El nombre y la historia se conservan.'))saveAction(()=>{fanKey='';readingId=null;return {...draft,cards:[],last:resetSpread(draft).last};});};
$('encounterName').oninput=()=>{draft.name=$('encounterName').value;edited();};$('encounterStory').oninput=()=>{draft.story=$('encounterStory').value;edited();};$('oracleQuestion').oninput=()=>{draft.question=$('oracleQuestion').value;edited();};$('encounterState').onchange=()=>{draft.state=$('encounterState').value;edited();};$('nameStyle').onchange=()=>{draft.style=$('nameStyle').value;edited();};
$('randomName').onclick=()=>saveAction(()=>({...draft,name:generateName(draft.style,draft.name)}));$('saveEncounter').onclick=save;$('openFicha').onclick=openFicha;
$('campaign').onchange=async()=>{if(busy){$('campaign').value=campaign.id;return;}persist();await load($('campaign').value);};
window.addEventListener('pagehide',persist);
window.addEventListener('focus',async()=>{if(busy||!campaign||view!=='library')return;try{const fresh=await readCandidateProfile(db);const c=fresh.profile.campaigns.find(x=>x.id===campaign.id);if(c){snapshot=fresh;campaign=c;renderLibrary();}}catch{}});
try{db=await openForjaDB();await load(params.get('campaign'),params.get('entry'));}catch(e){status('No se pudo abrir la campaña: '+e.message,true);}
