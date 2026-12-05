import {orderedLevels,parentChoices,effectiveParents,OBJECT_RELATIONS} from './organisation-model.mjs';
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;}
function button(text,fn){const b=el('button',text);b.type='button';b.onclick=fn;return b;}
function input(form,label,value='',max=3000,multi=false){const l=el('label',label),n=el(multi?'textarea':'input');n.value=value??'';n.maxLength=max;l.append(n);form.append(l);return n;}
function select(form,label,options,value='',multiple=false){const l=el('label',label),s=el('select');s.multiple=multiple;for(const [id,name] of options)s.add(new Option(name,id));if(multiple){for(const o of s.options)o.selected=(value||[]).includes(o.value);}else s.value=value;l.append(s);form.append(l);return s;}
function submit(form,label,fn){const b=el('button',label);form.append(b);form.onsubmit=e=>{e.preventDefault();fn();};}
export function renderOrganisation(host,campaign,orgId,save,open){
 host.replaceChildren();const org=campaign?.world?.organisations?.find(o=>o.id===orgId);host.hidden=!org;if(!org)return;
 const levels=orderedLevels(org),members=org.members||[],objects=org.objects||[],characters=campaign.world.characters||[],things=(campaign.entries||[]).filter(e=>e.type==='things');
 const title=el('h2','Jerarquía y objetos de la organización');host.append(title,el('p','Cada operación se guarda por separado. Los personajes y objetos del Cuaderno mantienen sus fichas originales.'));
 const charName=id=>characters.find(c=>c.id===id)?.name||'(personaje no disponible)';
 const memberName=id=>{const m=members.find(m=>m.id===id);return m?charName(m.characterId)+(m.role?' · '+m.role:''):id;};
 const levelOpts=levels.map((l,i)=>[l.id,l.name||'Nivel '+(i+1)]);
 const ranks=el('section');ranks.append(el('h3','Rangos y dependencias'));host.append(ranks);
 levels.forEach((l,i)=>{
  const card=el('article');card.className='f-panel';card.append(el('h3',l.name||'Nivel '+(i+1)));
  const rename=button('Renombrar rango',()=>{const name=prompt('Nombre del rango',l.name||'');if(name!==null)save({type:'levelEdit',id:l.id,name});});
  const up=button('Subir rango',()=>save({type:'levelMove',id:l.id,delta:-1})),down=button('Bajar rango',()=>save({type:'levelMove',id:l.id,delta:1}));up.disabled=i===0;down.disabled=i===levels.length-1;card.append(rename,up,down);
  for(const m of members.filter(m=>m.levelId===l.id)){
   const row=el('div');row.append(el('strong',memberName(m.id)),el('p','Depende de: '+(effectiveParents(org,m).map(memberName).join(', ')||'Nadie')),button('Editar miembro',()=>memberForm(m)),button('Abrir personaje',()=>open('characters',m.characterId)));card.append(row);
  }
  ranks.append(card);
 });
 for(const m of members.filter(m=>!levels.some(l=>l.id===m.levelId)))ranks.append(el('p','Miembro sin rango válido: '+memberName(m.id)),button('Reparar rango',()=>memberForm(m)));
 const levelForm=el('form'),levelName=input(levelForm,'Nombre del nuevo rango','',100);submit(levelForm,'Añadir rango',()=>save({type:'levelAdd',id:crypto.randomUUID(),name:levelName.value}));host.append(levelForm);
 const memberHost=el('section');host.append(memberHost);
 function memberForm(m=null){
  memberHost.replaceChildren();const form=el('form');form.className='f-panel';form.append(el('h3',m?'Editar miembro':'Añadir miembro existente'));memberHost.append(form);
  if(!levels.length||!characters.length){form.append(el('p','Crea primero un rango y un personaje en Mundo.'));return;}
  const ch=select(form,'Personaje',characters.map(c=>[c.id,c.name]),m?.characterId||characters[0].id),role=input(form,'Cargo',m?.role||'',140),level=select(form,'Rango',levelOpts,m?.levelId||levels[0].id),mode=select(form,'Dependencia',[['none','Independiente'],['previous-level','Todo el rango anterior'],['members','Miembros concretos']],m?.dependencyMode||((m?.parentMemberIds||[]).length||m?.parentMemberId?'members':'none'));
  const box=el('div');form.append(box);let parents;
  function refresh(initial=[]){box.replaceChildren();const top=level.value===levels[0].id;if(top)mode.value='none';mode.disabled=top;parents=select(box,'Superiores concretos',parentChoices(org,level.value,m?.id).map(x=>[x.id,memberName(x.id)]),initial,true);box.hidden=mode.value!=='members';}
  refresh(m?.parentMemberIds||[m?.parentMemberId].filter(Boolean));level.onchange=()=>refresh();mode.onchange=()=>refresh();
  submit(form,m?'Guardar miembro':'Añadir miembro',()=>save({type:m?'memberEdit':'memberAdd',id:m?.id||crypto.randomUUID(),characterId:ch.value,role:role.value,levelId:level.value,mode:mode.value,parents:mode.value==='members'?[...parents.selectedOptions].map(x=>x.value):[]}));
  if(m)form.append(button('Cancelar edición',()=>memberForm()));
 }
 memberForm();
 const objectList=el('section');objectList.append(el('h3','Objetos vinculados'));host.append(objectList);
 for(const o of objects){const row=el('article');row.className='f-panel';row.append(el('strong',things.find(t=>t.id===o.notebookEntryId)?.name||'(ficha no disponible)'),el('p',o.relationship+' · '+(o.purpose||'')+' · '+(o.memberIds||[]).map(memberName).join(', ')),button('Editar objeto vinculado',()=>objectForm(o)),button('Abrir ficha del objeto',()=>open('entries',o.notebookEntryId)));objectList.append(row);}
 const objectHost=el('section');host.append(objectHost);
 function objectForm(o=null){
  objectHost.replaceChildren();const form=el('form');form.className='f-panel';form.append(el('h3',o?'Editar objeto vinculado':'Añadir objeto del Cuaderno'));objectHost.append(form);
  if(!things.length){form.append(el('p','Crea primero una ficha de Elementos en el Cuaderno.'));return;}
  const entry=select(form,'Ficha del objeto',things.map(t=>[t.id,t.name]),o?.notebookEntryId||things[0].id),relationship=select(form,'Relación con la organización',OBJECT_RELATIONS.map(x=>[x,x]),o?.relationship||'other'),assigned=select(form,'Miembros asociados',members.map(m=>[m.id,memberName(m.id)]),o?.memberIds||[],true),purpose=input(form,'Finalidad',o?.purpose||'',3000,true),finding=input(form,'Cómo encontrarlo',o?.finding||'',3000,true),notes=input(form,'Notas del objeto',o?.notes||'',3000,true);
  submit(form,o?'Guardar objeto vinculado':'Añadir objeto vinculado',()=>save({type:o?'objectEdit':'objectAdd',id:o?.id||crypto.randomUUID(),entryId:entry.value,relationship:relationship.value,members:[...assigned.selectedOptions].map(x=>x.value),purpose:purpose.value,finding:finding.value,notes:notes.value}));
  if(o)form.append(button('Cancelar edición',()=>objectForm()));
 }
 objectForm();
}
