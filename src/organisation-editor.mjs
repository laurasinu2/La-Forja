import {orderedLevels,parentChoices,effectiveParents,OBJECT_RELATIONS} from './organisation-model.mjs';
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;}
function button(text,fn){const b=el('button',text);b.type='button';b.onclick=fn;return b;}
function input(form,label,value='',max=3000,multi=false){const l=el('label',label),n=el(multi?'textarea':'input');n.value=value??'';n.maxLength=max;l.append(n);form.append(l);return n;}
function select(form,label,options,value='',multiple=false){const l=el('label',label),s=el('select');s.multiple=multiple;for(const [id,name] of options)s.add(new Option(name,id));if(multiple){for(const o of s.options)o.selected=(value||[]).includes(o.value);}else s.value=value;l.append(s);form.append(l);return s;}
function submit(form,label,fn){const b=el('button',label);form.append(b);form.onsubmit=e=>{e.preventDefault();fn();};}
const hierarchyObservers=new WeakMap();
function editDialog(title,build,save){
 const dialog=el('dialog');dialog.className='world-editor-modal';dialog.setAttribute('aria-label',title);
 const form=el('form');form.className='world-editor-dialog';const header=el('div');header.className='world-editor-head';header.append(el('h2',title),button('×',()=>dialog.close()));form.append(header);dialog.append(form);document.body.append(dialog);
 const read=build(form),actions=el('div');actions.className='world-editor-actions';const cancel=button('Cancelar',()=>dialog.close()),submitButton=el('button','Guardar');submitButton.type='submit';submitButton.disabled=!read;actions.append(cancel,submitButton);form.append(actions);const error=el('p');error.setAttribute('role','status');form.append(error);
 let busy=false;dialog.oncancel=e=>{if(busy)e.preventDefault();};dialog.onclose=()=>dialog.remove();
 form.onsubmit=async e=>{e.preventDefault();if(busy||!read)return;busy=true;submitButton.disabled=true;cancel.disabled=true;try{const ok=await save(read());if(ok!==false)dialog.close();else error.textContent=document.getElementById('status')?.textContent||'No se ha podido guardar.';}catch(err){error.textContent=err.message;}finally{busy=false;submitButton.disabled=false;cancel.disabled=false;}};
 dialog.showModal();
}
export function renderOrganisation(host,campaign,orgId,save,open,options={}){
 hierarchyObservers.get(host)?.disconnect();host.replaceChildren();const org=campaign?.world?.organisations?.find(o=>o.id===orgId);host.hidden=!org;if(!org)return;
 const levels=orderedLevels(org),members=org.members||[],objects=org.objects||[],characters=campaign.world.characters||[],things=(campaign.entries||[]).filter(e=>e.type==='things');
 const charName=id=>characters.find(c=>c.id===id)?.name||'(personaje no disponible)';
 const memberName=id=>{const m=members.find(m=>m.id===id);return m?charName(m.characterId)+(m.role?' · '+m.role:''):id;};
 const levelOpts=levels.map((l,i)=>[l.id,l.name||'Nivel '+(i+1)]);
 const nav=el('nav');nav.className='world-organisation-tabs';const panel=el('section');panel.className='world-organisation-panel';host.append(nav,panel);let tab=options.activeTab==='objects'?'objects':'hierarchy';
 const rankBtn=button('Jerarquía · '+members.length,()=>switchTab('hierarchy')),objectBtn=button('Objetos · '+objects.length,()=>switchTab('objects'));nav.append(rankBtn,objectBtn);
 function switchTab(next){tab=next;options.onTab?.(next);rankBtn.classList.toggle('is-active',tab==='hierarchy');objectBtn.classList.toggle('is-active',tab==='objects');rankBtn.setAttribute('aria-pressed',String(tab==='hierarchy'));objectBtn.setAttribute('aria-pressed',String(tab==='objects'));hierarchyObservers.get(host)?.disconnect();panel.replaceChildren();if(tab==='hierarchy')hierarchy();else objectCards();}
 function rankForm(rank=null){editDialog(rank?'Editar nivel':'Nuevo nivel',form=>{const n=input(form,'Nombre del nivel',rank?.name||'',100);n.required=true;return ()=>({type:rank?'levelEdit':'levelAdd',id:rank?.id||crypto.randomUUID(),name:n.value});},save);}
 function memberForm(m=null){editDialog(m?'Editar miembro':'Añadir personaje',form=>{
  if(!levels.length||!characters.length){form.append(el('p','Crea primero un nivel y un personaje en Mundo.'));return null;}
  const ch=select(form,'Personaje',characters.map(c=>[c.id,c.name]),m?.characterId||characters[0].id),role=input(form,'Cargo',m?.role||'',140),level=select(form,'Nivel',levelOpts,m?.levelId||levels[0].id),mode=select(form,'Dependencia',[['none','Independiente'],['previous-level','Todo el rango anterior'],['members','Miembros concretos']],m?.dependencyMode||((m?.parentMemberIds||[]).length||m?.parentMemberId?'members':'none'));
  const box=el('div');form.append(box);let parents;function refresh(initial=[]){box.replaceChildren();const top=level.value===levels[0].id;if(top)mode.value='none';mode.disabled=top;parents=select(box,'Superiores concretos',parentChoices(org,level.value,m?.id).map(x=>[x.id,memberName(x.id)]),initial,true);box.hidden=mode.value!=='members';}
  refresh(m?.parentMemberIds||[m?.parentMemberId].filter(Boolean));level.onchange=()=>refresh();mode.onchange=()=>refresh();
  return ()=>({type:m?'memberEdit':'memberAdd',id:m?.id||crypto.randomUUID(),characterId:ch.value,role:role.value,levelId:level.value,mode:mode.value,parents:mode.value==='members'?[...parents.selectedOptions].map(x=>x.value):[]});
 },save);}
 function objectForm(o=null){editDialog(o?'Editar objeto vinculado':'Añadir objeto del Cuaderno',form=>{
  if(!things.length){form.append(el('p','Crea primero una ficha de Elementos en el Cuaderno.'));return null;}
  const entry=select(form,'Ficha del objeto',things.map(t=>[t.id,t.name]),o?.notebookEntryId||things[0].id),relationship=select(form,'Relación con la organización',OBJECT_RELATIONS.map(x=>[x,({symbol:'Símbolo / insignia',standard:'Equipo estándar',relic:'Reliquia',rank:'Rango',uniform:'Uniforme',document:'Documento',currency:'Moneda',secret:'Secreto',other:'Otro'})[x]||x]),o?.relationship||'other'),assigned=select(form,'Miembros asociados',members.map(m=>[m.id,memberName(m.id)]),o?.memberIds||[],true),purpose=input(form,'Finalidad',o?.purpose||'',3000,true),finding=input(form,'Cómo encontrarlo',o?.finding||'',3000,true),notes=input(form,'Notas del objeto',o?.notes||'',3000,true);
  return ()=>({type:o?'objectEdit':'objectAdd',id:o?.id||crypto.randomUUID(),entryId:entry.value,relationship:relationship.value,members:[...assigned.selectedOptions].map(x=>x.value),purpose:purpose.value,finding:finding.value,notes:notes.value});
 },save);}
 function heading(title,actions){const row=el('div');row.className='world-hierarchy-heading';const h=el('h3',title),tools=el('div');tools.className='world-hierarchy-heading__actions';tools.append(...actions);row.append(h,tools);panel.append(row);}
 function hierarchy(){
  heading('Jerarquía',[button('+ Nivel',()=>rankForm()),button('+ Personaje',()=>memberForm())]);
  const viewport=el('div');viewport.className='world-hierarchy world-hierarchy--levels';const canvas=el('div');canvas.className='world-hierarchy-canvas';const list=el('div');list.className='world-hierarchy-levels';viewport.append(canvas);canvas.append(list);panel.append(viewport);
  const nodes=new Map();
  for(const [i,l] of levels.entries()){
   const level=el('section');level.className='world-hierarchy-level';const top=el('div');top.className='world-hierarchy-level__header';top.append(el('strong',l.name||'Nivel '+(i+1)));const controls=el('span');controls.className='world-hierarchy-level__actions';const edit=button('✎',()=>rankForm(l)),up=button('↑',()=>save({type:'levelMove',id:l.id,delta:-1})),down=button('↓',()=>save({type:'levelMove',id:l.id,delta:1}));edit.title='Editar nivel';up.title='Subir nivel';down.title='Bajar nivel';up.disabled=i===0;down.disabled=i===levels.length-1;controls.append(edit,up,down);top.append(controls);level.append(top);
   const row=el('div');row.className='world-hierarchy-level__members';for(const m of members.filter(m=>m.levelId===l.id)){const ch=characters.find(c=>c.id===m.characterId);const node=el('article');node.className='world-member-node';const avatar=el('span','♟');avatar.className='world-member-node__avatar';options.image?.(avatar,ch?.imageId,ch?.name||'Personaje');const main=el('div');main.className='world-member-node__main';main.append(el('strong',charName(m.characterId)),el('small',m.role||'Miembro'));const tools=el('div');tools.className='world-member-node__actions';const see=button('↗',()=>open('characters',m.characterId)),edit=button('✎',()=>memberForm(m));see.title='Abrir personaje';edit.title='Editar miembro';tools.append(see,edit);node.append(avatar,main,tools);node.title='Depende de: '+(effectiveParents(org,m).map(memberName).join(', ')||'Nadie');nodes.set(m.id,node);row.append(node);}
   if(!row.children.length){const empty=el('div','Sin miembros');empty.className='world-hierarchy-level__empty';row.append(empty);}level.append(row);list.append(level);
  }
  for(const m of members.filter(m=>!levels.some(l=>l.id===m.levelId))){const row=el('div');row.append(el('span','Miembro sin rango: '+memberName(m.id)),button('Reparar rango',()=>memberForm(m)));list.append(row);}
  if(!levels.length)list.append(el('p','Añade un nivel para organizar los personajes.'));
  if(typeof document.createElementNS!=='function')return;
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.classList.add('world-hierarchy-lines');svg.setAttribute('aria-hidden','true');canvas.prepend(svg);
  function draw(){if(!canvas.isConnected)return;svg.replaceChildren();const rect=canvas.getBoundingClientRect();svg.setAttribute('width',String(canvas.scrollWidth));svg.setAttribute('height',String(canvas.scrollHeight));for(const m of members){const child=nodes.get(m.id);if(!child)continue;const c=child.getBoundingClientRect();for(const id of effectiveParents(org,m)){const parent=nodes.get(id);if(!parent)continue;const p=parent.getBoundingClientRect(),x=p.left+p.width/2-rect.left,y=p.bottom-rect.top,xx=c.left+c.width/2-rect.left,yy=c.top-rect.top,mid=(y+yy)/2;const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d','M '+x+' '+y+' V '+mid+' H '+xx+' V '+yy);path.classList.add('world-hierarchy-line');svg.append(path);}}}
  requestAnimationFrame(draw);if(typeof ResizeObserver==='function'){const observer=new ResizeObserver(draw);observer.observe(list);hierarchyObservers.set(host,observer);}
 }
 function objectCards(){
  heading('Objetos característicos',[button('+ Objeto',()=>objectForm())]);const list=el('div');list.className='world-org-object-list';panel.append(list);
  for(const o of objects){const item=things.find(t=>t.id===o.notebookEntryId),row=el('article');row.className='world-org-object-card';const image=el('span','♦');image.className='world-org-object-card__image';options.image?.(image,o.imageId||item?.imageId,item?.name||'Objeto');const copy=el('div');copy.className='world-org-object-card__body';copy.append(el('strong',item?.name||'(ficha no disponible)'),el('small',({symbol:'Símbolo / insignia',standard:'Equipo estándar',relic:'Reliquia',rank:'Rango',uniform:'Uniforme',document:'Documento',currency:'Moneda',secret:'Secreto',other:'Otro'})[o.relationship]||o.relationship||'Objeto'));
   for(const [l,v] of [['Descripción',item?.descriptionMarkdown||item?.description],['Finalidad',o.purpose],['Cómo encontrarlo',o.finding],['Notas DM',o.notes],['Miembros',(o.memberIds||[]).map(memberName).join(', ')]])if(v){const line=el('div');line.className='world-org-object-card__field';line.append(el('b',l),el('span',v));copy.append(line);}
   const related=(campaign.diary?.missions||[]).filter(m=>(m.objectEntryIds||[]).includes(o.notebookEntryId));if(related.length){const missions=el('div');missions.className='world-org-object-card__missions';missions.append(el('b','Misiones'));for(const m of related)missions.append(button(m.title,()=>open('missions',m.id)));copy.append(missions);}
   const actions=el('div');actions.className='world-org-object-card__actions';const see=button('↗',()=>open('entries',o.notebookEntryId)),edit=button('✎',()=>objectForm(o));see.title='Abrir ficha del objeto';edit.title='Editar objeto vinculado';actions.append(see,edit);row.append(image,copy,actions);list.append(row);
  }
  if(!objects.length)list.append(el('p','La organización todavía no tiene objetos vinculados.'));
 }
 switchTab(tab);
}
