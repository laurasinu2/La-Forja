import {syncCampaignNavigation} from './forja-theme.mjs?v=lore-load-2';
import {openForjaDB,readLoreCampaigns,writeLore,equal} from './forja-db.mjs?v=notes-4';
import {validateLore,loreMatches,filteredNotes,NOTE_TYPES} from './lore-model.mjs?v=notes-4';
const notifyBackup=()=>import('./board-backup.mjs').then(m=>m.boardBackupChanged()).catch(()=>{});
const $=id=>document.getElementById(id),copy=structuredClone;
let db,campaign,base,doc,chapterId,noteId,tab='book',filter='all',timer,saving=null,conflict=false,localOK=true,switching=false,reading=false,darkPaper=false;
const status=(text,error=false)=>{$('loreStatus').textContent=text;$('loreStatus').dataset.error=String(error);};
const key=id=>'forja-lore-draft-v1:'+id;
function readDraft(id){try{const raw=localStorage.getItem(key(id));return raw?JSON.parse(raw):null;}catch{return null;}}
function persist(){
 if(!campaign||!doc)return;
 try{const id=key(campaign.id);if(equal(base,doc)){const stored=readDraft(campaign.id);if(stored&&equal(stored.document,doc))localStorage.removeItem(id);}else localStorage.setItem(id,JSON.stringify({base,document:doc}));localOK=true;}catch{localOK=false;}
}
function changed(){persist();status(localOK?'Borrador local · guardando…':'Guardando…');clearTimeout(timer);if(!conflict)timer=setTimeout(()=>flush(),650);}
function showConflict(){conflict=true;$('loreConflict').hidden=false;status('Borrador conservado; hay cambios en otra pestaña.',true);}
async function flush(){
 clearTimeout(timer);
 if(!doc||!campaign||conflict)return !conflict;
 if(saving){await saving;return conflict?false:flush();}
 if(equal(base,doc))return true;
 const previous=copy(base),next=copy(doc),id=campaign.id;
 saving=(async()=>{try{await writeLore(db,id,previous,next);base=next;persist();notifyBackup();status(equal(base,doc)?'Guardado en este dispositivo':'Guardando…');return true;}catch(e){if(e.message==='LORE_CONFLICT')showConflict();else status('No se pudo guardar: '+e.message+(localOK?' · borrador local conservado':''),true);return false;}})();
 const result=await saving;saving=null;if(result&&!equal(base,doc))return flush();return result;
}
function make(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function button(text,fn,label){const b=make('button',text);b.type='button';b.onclick=fn;if(label){b.title=label;b.setAttribute('aria-label',label);}return b;}
function currentChapter(){return doc?.chapters.find(c=>c.id===chapterId);}
function currentNote(){return doc?.notes.find(n=>n.id===noteId);}
function renderChapters(){
 const host=$('chapterList');host.replaceChildren();$('chapterCount').textContent=doc.chapters.length===1?'1 página':doc.chapters.length+' páginas';
 for(const [i,c] of doc.chapters.entries()){if(!loreMatches(c,$('chapterSearch').value))continue;const b=button('',()=>{chapterId=c.id;renderChapters();renderChapter();});b.append(make('span',String(i+1).padStart(2,'0')),make('span',c.title||'Sin título'));b.setAttribute('aria-current',String(c.id===chapterId));host.append(b);}
 if(!host.children.length)host.append(make('p','Sin páginas que mostrar.','muted'));
}
function updateWords(){const n=(currentChapter()?.body.match(/\S+/g)||[]).length;$('chapterWords').textContent=n+(n===1?' palabra':' palabras');}
function renderReadMode(){const c=currentChapter();$('chapterWriting').hidden=reading;$('chapterReading').hidden=!reading;$('bookMode').setAttribute('aria-pressed',String(reading));$('bookMode').textContent=reading?'Editar página':'Modo lectura';if(c&&reading){$('chapterReadTitle').textContent=c.title||'Sin título';$('chapterReadBody').textContent=c.body||'Esta página está vacía.';$('chapterReadBody').dataset.empty=String(!c.body);$('chapterReading').scrollTop=0;}}
function renderChapter(){
 const c=currentChapter();$('chapterEditor').hidden=!c;$('chapterEmpty').hidden=!!c;$('bookMode').disabled=!c;if(!c)return;
 const i=doc.chapters.indexOf(c);$('chapterPosition').textContent='Página '+(i+1)+' de '+doc.chapters.length;$('chapterTitle').value=c.title;$('chapterBody').value=c.body;$('chapterBody').scrollTop=0;$('chapterUp').disabled=i===0;$('chapterDown').disabled=i===doc.chapters.length-1;$('prevChapter').disabled=i===0;$('nextChapter').disabled=i===doc.chapters.length-1;$('chapterOptions').open=false;updateWords();renderReadMode();
}
function turnPage(delta){const c=currentChapter(),i=doc.chapters.indexOf(c),next=doc.chapters[i+delta];if(i<0||!next)return;chapterId=next.id;$('chapterSearch').value='';renderChapters();renderChapter();const host=$('chapterList'),active=host.querySelector('[aria-current=true]');if(active){const y=active.getBoundingClientRect(),r=host.getBoundingClientRect();if(y.bottom>r.bottom)host.scrollTop+=y.bottom-r.bottom;if(y.top<r.top)host.scrollTop-=r.top-y.top;}}
$('prevChapter').onclick=()=>turnPage(-1);$('nextChapter').onclick=()=>turnPage(1);
$('lorePdf').onclick=async()=>{
 if(!campaign||!doc)return;
 try{const {exportBooks}=await import('./book-pdf.mjs');exportBooks(db,campaign.id,'lore',doc)}
 catch(e){status(e.message,true)}
};
$('bookMode').onclick=()=>{reading=!reading;renderReadMode();};
function applyPaper(){ $('book').dataset.paper=darkPaper?'dark':'light';$('paperTone').textContent=darkPaper?'Papel claro':'Papel oscuro';$('paperTone').setAttribute('aria-pressed',String(darkPaper)); }
try{darkPaper=localStorage.getItem('forja-lore-paper')==='dark';}catch{}applyPaper();$('paperTone').onclick=()=>{darkPaper=!darkPaper;applyPaper();try{localStorage.setItem('forja-lore-paper',darkPaper?'dark':'light');}catch{}};
function addChapter(){const c={id:crypto.randomUUID(),title:'Nueva página',body:''};if(doc.chapters.length>=500)return status('Límite de páginas alcanzado.',true);doc.chapters.push(c);chapterId=c.id;reading=false;$('chapterSearch').value='';changed();renderChapters();renderChapter();$('chapterTitle').focus();$('chapterTitle').select();}
function moveChapter(delta){const c=currentChapter(),i=doc.chapters.indexOf(c),j=i+delta;if(i<0||j<0||j>=doc.chapters.length)return;doc.chapters.splice(i,1);doc.chapters.splice(j,0,c);changed();renderChapters();renderChapter();}
$('newChapter').onclick=addChapter;$('chapterSearch').oninput=renderChapters;
$('chapterTitle').oninput=()=>{const c=currentChapter();if(c){c.title=$('chapterTitle').value;changed();renderChapters();}};
$('chapterBody').oninput=()=>{const c=currentChapter();if(c){c.body=$('chapterBody').value;changed();updateWords();}};
$('chapterUp').onclick=()=>moveChapter(-1);$('chapterDown').onclick=()=>moveChapter(1);
$('chapterDelete').onclick=()=>{const c=currentChapter();if(!c||!confirm('¿Eliminar la página «'+(c.title||'Sin título')+'»?'))return;const i=doc.chapters.indexOf(c);doc.chapters.splice(i,1);chapterId=doc.chapters[Math.min(i,doc.chapters.length-1)]?.id;changed();renderChapters();renderChapter();};
const typeLabel=id=>NOTE_TYPES.find(([v])=>v===id)?.[1]||'Nota';
const filters=[['all','Todas'],['idea','Ideas'],['note','Notas'],['task','Tareas'],['pending','Pendientes'],['done','Completadas']];
function renderFilters(){const host=$('noteFilters');host.replaceChildren();for(const [id,label] of filters){const b=button(label,()=>{filter=id;renderFilters();renderNotes();});b.setAttribute('aria-pressed',String(filter===id));host.append(b);}}
// Place cards in original priority order, always in the shortest column.
function noteMasonryPlan(heights,columns,gap){
 const bottoms=Array(columns).fill(0),positions=[];
 for(const height of heights){let col=0;for(let i=1;i<columns;i++)if(bottoms[i]<bottoms[col])col=i;
  positions.push({col,top:bottoms[col]});bottoms[col]+=height+gap;
 }
 return {positions,height:heights.length?Math.max(...bottoms)-gap:0};
}
let notesLayoutFrame=0,notesLayoutWidth=-1;
function scheduleNotesLayout(){if(notesLayoutFrame)return;notesLayoutFrame=requestAnimationFrame(()=>{notesLayoutFrame=0;layoutNotes();});}
function layoutNotes(){
 const host=$('noteList'),width=host.clientWidth;
 if(!width||$('notes').hidden)return;
 notesLayoutWidth=width;
 const cards=[...host.querySelectorAll('.lore-note')];
 if(!cards.length){delete host.dataset.masonry;host.style.height='';return;}
 const gap=12,minimum=240,columns=Math.max(1,Math.floor((width+gap)/(minimum+gap))),cardWidth=(width-gap*(columns-1))/columns;
 host.dataset.masonry='true';
 // First set every width, then measure in one layout pass.
 for(const card of cards)card.style.width=cardWidth+'px';
 const heights=cards.map(card=>card.getBoundingClientRect().height),plan=noteMasonryPlan(heights,columns,gap);
 for(const [i,card] of cards.entries()){const p=plan.positions[i];card.style.transform='translate('+p.col*(cardWidth+gap)+'px,'+p.top+'px)';}
 host.style.height=Math.ceil(plan.height)+'px';
}
if(typeof ResizeObserver!=='undefined'){
 const notesObserver=new ResizeObserver(()=>{if($('noteList').clientWidth!==notesLayoutWidth)scheduleNotesLayout();});notesObserver.observe($('noteList'));
}else window.addEventListener('resize',scheduleNotesLayout);
document.fonts?.ready.then(scheduleNotesLayout);
function renderNotes(){
 const host=$('noteList');host.replaceChildren();
 for(const n of filteredNotes(doc.notes,filter,$('noteSearch').value)){
  const row=make('article',undefined,'lore-note');row.dataset.selected=String(n.id===noteId);row.dataset.type=n.type;row.dataset.done=String(n.type==='task'&&n.done);
  const top=make('div',undefined,'lore-note-top');top.append(make('span',typeLabel(n.type),'lore-type'));
  const actions=make('div',undefined,'lore-actions');if(n.type==='task'){const check=button(n.done?'✓':'○',()=>{n.done=!n.done;touch(n);renderNotes();if(noteId===n.id)renderNote();},n.done?'Marcar pendiente':'Completar tarea');check.setAttribute('aria-pressed',String(n.done));actions.append(check);}
  const pin=button(n.pinned?'★':'☆',()=>{n.pinned=!n.pinned;touch(n);renderNotes();if(noteId===n.id)renderNote();},n.pinned?'Desfijar nota':'Fijar nota');pin.setAttribute('aria-pressed',String(n.pinned));actions.append(pin);top.append(actions);
  const title=button(n.title||'Sin título',()=>{noteId=n.id;renderNotes();renderNote();});title.className='lore-note-title';row.append(top,title);if(n.body)row.append(make('p',n.body));host.append(row);
 }
 if(!host.children.length)host.append(make('div',doc.notes.length?'No hay notas con este filtro.':'Todavía no tienes notas. Añade tu primera idea.','lore-empty'));
 scheduleNotesLayout();
}
function renderNote(){const n=currentNote();$('noteEditor').hidden=!n;if(!n)return;$('noteTitle').value=n.title;$('noteType').value=n.type;$('noteBody').value=n.body;$('notePin').textContent=n.pinned?'Desfijar':'Fijar';$('noteDone').hidden=n.type!=='task';$('noteDone').textContent=n.done?'Marcar pendiente':'Completar';}
function touch(n){n.updatedAt=Date.now();changed();}
$('capture').onsubmit=e=>{e.preventDefault();const title=$('captureTitle').value.trim();if(!title)return;if(doc.notes.length>=5000)return status('Límite de notas alcanzado.',true);const n={id:crypto.randomUUID(),type:$('captureType').value,title,body:'',done:false,pinned:false,updatedAt:Date.now()};doc.notes.push(n);noteId=n.id;filter='all';$('captureTitle').value='';$('noteSearch').value='';changed();renderFilters();renderNotes();renderNote();$('captureTitle').focus();};
$('noteSearch').oninput=renderNotes;
$('noteTitle').oninput=()=>{const n=currentNote();if(n){n.title=$('noteTitle').value;touch(n);renderNotes();}};
$('noteBody').oninput=()=>{const n=currentNote();if(n){n.body=$('noteBody').value;touch(n);renderNotes();}};
$('noteType').onchange=()=>{const n=currentNote();if(n){n.type=$('noteType').value;if(n.type!=='task')n.done=false;touch(n);renderNotes();renderNote();}};
$('notePin').onclick=()=>{const n=currentNote();if(n){n.pinned=!n.pinned;touch(n);renderNotes();renderNote();}};
$('noteDone').onclick=()=>{const n=currentNote();if(n){n.done=!n.done;touch(n);renderNotes();renderNote();}};
$('noteClose').onclick=()=>{noteId=null;renderNotes();renderNote();};
$('noteDelete').onclick=()=>{const n=currentNote();if(!n||!confirm('¿Eliminar la nota «'+(n.title||'Sin título')+'»?'))return;doc.notes=doc.notes.filter(x=>x.id!==n.id);noteId=null;changed();renderNotes();renderNote();};
function setTab(id){tab=id;$('bookTools').hidden=id!=='book';for(const b of document.querySelectorAll('[data-lore-tab]'))b.setAttribute('aria-pressed',String(b.dataset.loreTab===id));$('book').hidden=id!=='book';$('notes').hidden=id!=='notes';if(id==='notes')scheduleNotesLayout();}
for(const b of document.querySelectorAll('[data-lore-tab]'))b.onclick=()=>setTab(b.dataset.loreTab);
function renderAll(){renderChapters();renderChapter();renderFilters();renderNotes();renderNote();}
async function load(id){
 const snapshot=await readLoreCampaigns(db,id);campaign=snapshot.campaign;
 $('campaign').replaceChildren();for(const c of snapshot.campaigns){const o=make('option',c.campaignName||c.id);o.value=c.id;$('campaign').append(o);}$('campaign').value=campaign.id;
 base=validateLore(campaign.forjaLore);doc=copy(base);conflict=false;$('loreConflict').hidden=true;
 const draft=readDraft(campaign.id);if(draft){try{const draftDoc=validateLore(draft.document),draftBase=validateLore(draft.base);if(!equal(draftDoc,base)){doc=draftDoc;if(!equal(draftBase,base)){base=draftBase;showConflict();}}else localStorage.removeItem(key(campaign.id));}catch(e){status('Borrador antiguo no válido; se conserva en almacenamiento local.',true);}}
 chapterId=doc.chapters[0]?.id;noteId=null;filter='all';$('chapterSearch').value='';$('noteSearch').value='';$('loreCampaignName').textContent=campaign.campaignName||'Campaña';syncCampaignNavigation(campaign.id,campaign.campaignName);renderAll();$('loreContent').inert=false;$('campaign').disabled=false;
 if(!conflict){status('Guardado en este dispositivo');if(!equal(base,doc))changed();}
}
$('campaign').onchange=async()=>{if(switching)return;const id=$('campaign').value,old=campaign?.id;switching=true;$('loreContent').inert=true;$('campaign').disabled=true;try{if(await flush())await load(id);else $('campaign').value=old;}catch(e){status(e.message,true);$('campaign').value=old;}finally{switching=false;$('loreContent').inert=false;$('campaign').disabled=false;}};
async function resolveConflict(keep){if(!conflict||switching)return;switching=true;try{const s=await readLoreCampaigns(db,campaign.id),c=s.campaign;if(c.id!==campaign.id)throw Error('La campaña ya no está disponible');base=validateLore(c.forjaLore);if(!keep)doc=copy(base);conflict=false;$('loreConflict').hidden=true;persist();if(!keep){try{localStorage.removeItem(key(campaign.id));}catch{}chapterId=doc.chapters[0]?.id;noteId=null;renderAll();status('Versión guardada cargada');}else {changed();await flush();}}catch(e){status(e.message,true);}finally{switching=false;}}
$('keepDraft').onclick=()=>{if(confirm('¿Conservar tu borrador en lugar del libro guardado?'))resolveConflict(true);};
$('useSaved').onclick=()=>{if(confirm('¿Descartar tu borrador y usar la versión guardada?'))resolveConflict(false);};
window.addEventListener('beforeunload',e=>{if(doc&&!equal(base,doc)){persist();if(!localOK){e.preventDefault();e.returnValue='';}}});
window.addEventListener('pagehide',()=>{if(doc&&!equal(base,doc))persist();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});
window.addEventListener('forja-boards-backup',e=>{$('loreBackup').textContent=e.detail;});
export async function startLore(){db=await openForjaDB();await load(new URLSearchParams(location.search).get('campaign'));}
