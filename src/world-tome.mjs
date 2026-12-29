import {habitat} from './world-book.mjs?v=3';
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
  buttons[i]?.scrollIntoView({block:'nearest'});
 };
 nav.addEventListener('click',refresh);
 panel.addEventListener('click',event=>{
  const page=event.target.closest('.cx-paper');
  if(!page||event.target!==page)return;
  const rect=page.getBoundingClientRect();
  if(page.dataset.side==='left'&&event.clientX<rect.left+rect.width*.06)back.click();
  if(page.dataset.side==='right'&&event.clientX>rect.right-rect.width*.06)next.click();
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
 const hero=el('div','folio-hero'),bio=el('div','folio-bio');
 const picture=el('button','folio-picture');picture.type='button';picture.title='Editar imagen';
 picture.setAttribute('aria-label','Editar imagen');
 picture.append($('fichaImagePreview'),el('span','','✧ Añadir imagen'));
 const imageEditor=el('details','folio-image');
 imageEditor.addEventListener('toggle',()=>{if(imageEditor.open)imageEditor.scrollIntoView({block:'nearest'})});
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
 take(right,'actions','combatStyle','nonAggression','reactions','abilities','notes','modifiers','goals','attitude','bookLanguages','bookSymbols');
 take(left,'tags','bookChapterId');
 // Keep collection editors and any future fields attached to their original readers.
 for(const section of original){
  if(!section.querySelector('input,select,textarea,button,p')){section.remove();continue}
  (section.classList.contains('loot')?right:left).append(section);
 }
 if(org)right.append($('orgStructure'));
 for(const input of host.querySelectorAll('textarea,input:not([type])')){
  if(!input.placeholder)input.placeholder='Escribir…';
 }
}
