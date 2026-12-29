import {habitat,flipSheets} from './world-book.mjs?v=4';
const $=id=>document.getElementById(id);
function el(tag,cls,text){
 const n=document.createElement(tag);n.className=cls;
 if(text)n.textContent=text;
 return n;
}
function spread(host,index,titles){
 const book=el('div','cx-spread');
 host.append(book);
 return titles.map((title,i)=>{
  const page=el('div','cx-paper'),body=el('div','folio-content');
  page.dataset.side=i?'right':'left';
  page.append(el('div','folio-heading',title),body,el('div','folio-number','─  '+(index*2+i+1)+'  ─'));
  book.append(page);
  return body;
 });
}
// The form fields stay live. Only the outgoing sheet gets an inert visual copy.
function copyLeaf(page){
 // Do not duplicate the campaign's entire list of possible links.
 function snapshot(node){
  if(node.nodeType!==1)return node.cloneNode();
  const clone=node.cloneNode(false);
  for(const key of ['id','name','form'])clone.removeAttribute(key);
  if(node.tagName==='SELECT'){
   if(node.selectedIndex>=0)clone.append(node.options[node.selectedIndex].cloneNode(true));
  }else if(node.tagName==='TEXTAREA')clone.value=node.value;
  else for(const child of node.childNodes)clone.append(snapshot(child));
  return clone;
 }
 const copy=snapshot(page);
 copy.classList.add('folio-copy');
 return {copy,offset:page.querySelector('.folio-content').scrollLeft};
}

export function pageSteps(counts,single){
 if(single)return counts.flatMap((count,side)=>Array.from({length:count},(_,n)=>[side,n]));
 return Array.from({length:Math.max(...counts)},(_,n)=>counts.map(c=>Math.min(n,c-1)));
}

function pager(panel,panes,buttons,back,next,current,refresh){
 const mobile=matchMedia('(max-width:760px)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
 // Long prose flows across columns when reading. The same textarea remains
 // the only editable source, including while its draft has not been saved.
 function prose(box){
  const fields=[...box.querySelectorAll('label[data-field] > textarea')];
  const overflows=fields.map(input=>input.scrollHeight>input.clientHeight+1);
  fields.forEach((input,i)=>{
   const label=input.parentElement;
   let mirror=label.querySelector('.folio-prose');
   if(input===document.activeElement)return;
   if(!overflows[i]&&!mirror)return;
   if(!mirror){
    mirror=el('span','folio-prose');
    mirror.setAttribute('aria-hidden','true');
    label.append(mirror);
   }
   if(mirror.textContent!==input.value)mirror.textContent=input.value;
   label.classList.toggle('folio-long',!!input.value&&(overflows[i]||label.classList.contains('folio-long')));
  });
 }
 const counter=el('span','folio-counter');counter.setAttribute('aria-live','polite');next.before(counter);
 let index=0,steps=[],finish,pending;
 const active=()=>panes[current()].querySelector('.cx-spread');
 const leaves=()=>[...active().children].filter(n=>!n.classList.contains('folio-copy'));
 function fit(request=index){
  if(!active()||!active().clientWidth)return;
  const pages=leaves(),single=mobile.matches;
  const boxes=pages.map(n=>n.querySelector('.folio-content'));
  boxes.forEach(prose);
  const widths=boxes.map(n=>n.clientWidth);
  const counts=boxes.map((n,i)=>Math.max(1,Math.round(n.scrollWidth/Math.max(1,widths[i]))));
  steps=pageSteps(counts,single);
  index=Math.max(0,Math.min(request,steps.length-1));
  const step=steps[index];
  pages.forEach((page,i)=>{
   const hide=single&&step[0]!==i;
   page.classList.toggle('folio-away',hide);
   page.inert=hide;
   boxes[i].scrollLeft=widths[i]*(single?step[1]:step[i]);
  });
  refresh();
  back.disabled=!index&&!current();
  next.disabled=index===steps.length-1&&current()===buttons.length-1;
  const caption=buttons[current()].textContent+(steps.length>1?' · '+(index+1)+' / '+steps.length:'');
  if(counter.textContent!==caption)counter.textContent=caption;
 }
 const schedule=()=>{cancelAnimationFrame(pending);pending=requestAnimationFrame(()=>fit())};
 function turn(section,request,forward){
  if(!buttons[section])return;
  finish?.();finish=null;
  const before=reduced.matches||!panel.animate?[]:leaves().filter(p=>!p.inert).map(copyLeaf);
  if(section!==current())buttons[section].onclick();
  fit(request);
  if(before.length!==(mobile.matches?1:2))return;
  const spread=active();
  finish=flipSheets(spread,before.map(p=>p.copy),forward,mobile.matches);
  for(const {copy,offset} of before)copy.querySelector('.folio-content').scrollLeft=offset;
 }
 function move(delta){
  const n=index+delta;
  if(n<0)turn(current()-1,Infinity,false);
  else if(n>=steps.length)turn(current()+1,0,true);
  else turn(current(),n,delta>0);
 }
 back.onclick=()=>move(-1);next.onclick=()=>move(1);
 buttons.forEach((b,i)=>b.addEventListener('click',e=>{
  e.stopImmediatePropagation();
  if(i!==current()||index)turn(i,0,i>current());
 },true));
 panel.addEventListener('keydown',e=>{
  if(e.target.closest('input,textarea,select,[contenteditable]')||e.ctrlKey||e.altKey||e.metaKey)return;
  if(['ArrowLeft','ArrowRight','PageUp','PageDown'].includes(e.key)){
   e.preventDefault();move(['ArrowLeft','PageUp'].includes(e.key)?-1:1);
  }
 });
 panel.addEventListener('focusin',e=>{
  const box=e.target.closest('.folio-content');
  if(!box||!box.clientWidth)return;
  const rect=e.target.getBoundingClientRect(),bounds=box.getBoundingClientRect();
  const col=Math.max(0,Math.floor(box.scrollLeft/box.clientWidth+(rect.left-bounds.left+2)/bounds.width));
  const side=leaves().indexOf(box.parentElement);
  const target=steps.findIndex(s=>mobile.matches?s[0]===side&&s[1]===col:s[side]===col);
  if(target>=0&&(rect.left<bounds.left-2||rect.left>=bounds.right))fit(target);
 });
 panel.addEventListener('focusout',e=>{
  if(e.target.tagName==='TEXTAREA'){
   e.target.parentElement.classList.remove('folio-long');
   schedule();
  }
 });
 panel.addEventListener('toggle',schedule,true);
 panel.addEventListener('input',schedule);
 panel.addEventListener('change',schedule);
 new ResizeObserver(schedule).observe(panel);
 new MutationObserver(records=>{
  if(records.some(r=>!r.target.closest('.folio-copy')&&r.target.closest('.folio-content')))schedule();
 }).observe(panel,{childList:true,subtree:true});
 panel.updatePages=()=>{finish?.();finish=null;schedule()};
 schedule();
}

function mount(){
 const panel=$('panel'),nav=panel.querySelector('.sheet-tabs');
 document.body.classList.add('reading');
 panel.classList.add('codex');nav.className='cx-tabs';
 const panes=[...panel.querySelectorAll('[data-sheet-pane]')];
 const buttons=[...nav.children];
 const sections=[['Relaciones','Nuevo vínculo'],['Apariciones','Añadir a una escena'],['Detalles','Nueva anotación'],['Organizar','Archivo']];
 for(const [j,titles] of sections.entries()){
  const pane=panes[j+1],children=[...pane.children];
  const [left,right]=spread(pane,j+1,titles);
  if(j===3){
   left.append($('organizationControls'));
   right.append($('archivePanel'));
  }else{
   children[0].hidden=true;
   left.append(children[1]);right.append(children[2]);
   const empty=['Aún no hay vínculos.','Todavía no aparece en ninguna escena.','Todavía no hay anotaciones.'];
   left.append(el('p','folio-empty',empty[j]));
  }
 }
 const foot=el('div','cx-foot'),back=el('button','','‹ Anterior'),next=el('button','','Siguiente ›');
 const current=()=>buttons.findIndex(b=>b.getAttribute('aria-pressed')==='true');
 back.onclick=()=>buttons[current()-1]?.click();
 next.onclick=()=>buttons[current()+1]?.click();
 $('basicSave').setAttribute('form','basicForm');
 $('basicDiscard').textContent='Descartar';$('basicUndo').textContent='Deshacer ficha';
 $('save').textContent='Guardar vínculos y notas';$('reload').textContent='Recargar';$('undo').textContent='Deshacer vínculos';
 foot.append(back,$('basicSave'),$('basicDiscard'),$('basicUndo'),$('save'),next);
 panel.append(foot);
 const refresh=()=>{
  const i=current();
  back.disabled=i<=0;next.disabled=i===buttons.length-1;
  for(const id of ['basicSave','basicDiscard','basicUndo'])$(id).hidden=i!==0;
  $('save').hidden=i===0||i===4;

 };
 if(typeof ResizeObserver==='function')pager(panel,panes,buttons,back,next,current,refresh);
 else nav.addEventListener('click',refresh);
 panel.addEventListener('click',event=>{
  const page=event.target.closest('.cx-paper');
  if(!page||event.target.closest('button,input,textarea,select,summary,label,a'))return;
  const rect=page.getBoundingClientRect();
  if((page.dataset.side==='left'||matchMedia('(max-width:760px)').matches)&&event.clientX<rect.left+rect.width*.06)back.click();
  if((page.dataset.side==='right'||matchMedia('(max-width:760px)').matches)&&event.clientX>rect.right-rect.width*.06)next.click();
 });
 refresh();
}
export function renderTome(entity,campaign){
 const panel=$('panel'),host=$('expandedFields'),kind=entity.ref.kind;
 if(!panel.classList.contains('codex'))mount();
 const org=kind==='organisations',person=kind==='characters';
 const category=campaign.world.creatureCategories?.find(c=>c.id===entity.data.categoryId)?.name||'Sin categoría';
 const tone=org?(['ally','enemy'].includes(entity.data.bookRelation)?entity.data.bookRelation:'neutral'):person?'chronicle':habitat(category)[0];
 const title=org?'Organización':person?'Personaje':category;
 $('libraryHeading').textContent=entity.label;
 const original=[...host.children];
 const [left,right]=spread(host,0,[title,org?'Propósito y estructura':'Combate y conducta']);
 panel.dataset.tone=tone;
 for(const n of panel.querySelectorAll('.cx-paper,.cx-tabs button'))n.dataset.paper=tone;
 const field=k=>host.querySelector('[data-field="'+k+'"]');
 const take=(dest,...keys)=>{for(const key of keys){const n=field(key);if(n)dest.append(n)}};
 const name=host.querySelector('.entry-title');
 name.setAttribute('aria-label','Nombre');left.append(name);
 const difficulty=host.querySelector('.beast-difficulty');if(difficulty){left.append(difficulty);original.splice(original.indexOf(difficulty),1);}
 const hero=el('div','folio-hero'),bio=el('div','folio-bio');
 const picture=el('button','folio-picture');picture.type='button';picture.title='Editar imagen';
 picture.setAttribute('aria-label','Editar imagen');
 picture.append($('fichaImagePreview'),el('span','','✧ Añadir imagen'));
 const imageEditor=el('details','folio-image');
 imageEditor.addEventListener('toggle',()=>{if(imageEditor.open)$('fichaImageFile').focus()});
 imageEditor.append(el('summary','','Editar retrato'),$('fichaImagePanel'));
 picture.onclick=()=>{imageEditor.open=!imageEditor.open};
 hero.append(picture,bio);left.append(hero,imageEditor);
 take(bio,'type','disposition','bookRelation','headquarters','description');
 const stats=host.querySelector('.legacy-sheet-panel.stats');
 if(stats)left.append(stats);
 const notes=field('notes');
 if(notes&&!org)notes.firstChild.nodeValue='Punto débil y notas del DM';
 const action=field('actions');
 if(action)action.firstChild.nodeValue='Ataques y acciones';
 take(right,'actions','goals');
 for(const pair of [['combatStyle','nonAggression'],['reactions','abilities'],['notes','modifiers'],['attitude','bookLanguages']]){
  const row=el('div','folio-pair');take(row,...pair);if(row.children.length)right.append(row);
 }
 take(right,'bookSymbols');
 take(left,'tags','bookChapterId');
 // Keep collection editors and any future fields attached to their original readers.
 for(const section of original){
  if(!section.querySelector('input,select,textarea,button,p')){section.remove();continue}
  (section.classList.contains('loot')||section.classList.contains('reward-book')?right:left).append(section);
 }
 if(org)right.append($('orgStructure'));
 panel.updatePages?.();
 for(const input of host.querySelectorAll('textarea,input:not([type])')){
  if(!input.placeholder)input.placeholder='Escribir…';
 }
}
