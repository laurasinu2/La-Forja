/* Hierarchical Atlas selection. Existing select values remain the form source of truth. */
const names={locations:'Localizaciones',creatures:'Criaturas y PNJ',items:'Objetos',objects:'Objetos',organisations:'Organizaciones',organizations:'Organizaciones',missions:'Misiones',notes:'Notas',misc:'Otros',lore:'Lore'};
const label=r=>String(r.name||r.title||r.label||r.id||'Sin nombre');
const cmp=(a,b)=>a.label.localeCompare(b.label,'es',{numeric:true});
export const encodeRef=(kind,id)=>JSON.stringify([kind,id]);
export const noRef=encodeRef('','');
export function group(label,children){return {label,children:children.filter(Boolean)};}
export function leaf(value,label){return {value,label,children:[]};}
export function hierarchy(rows,parentKey,value=r=>r.id){
 const byId=new Map(rows.map(r=>[r.id,r])),children=new Map(),seen=new Set();
 for(const r of rows){const parent=r[parentKey];const key=parent!==r.id&&byId.has(parent)?parent:'';if(!children.has(key))children.set(key,[]);children.get(key).push(r);}
 function visit(r,depth=0){if(seen.has(r.id))return null;seen.add(r.id);return {value:value(r),label:label(r),children:depth>=48?[]:(children.get(r.id)||[]).map(x=>visit(x,depth+1)).filter(Boolean).sort(cmp)};}
 const roots=(children.get('')||[]).map(r=>visit(r)).filter(Boolean);
 for(const r of rows)if(!seen.has(r.id))roots.push(visit(r));
 return roots.filter(Boolean).sort(cmp);
}
export function sceneNodes(c){return hierarchy(c.atlas?.scenes||[],'parentSceneId');}
export function notebookNodes(c,value=r=>r.id){
 const groups=new Map();for(const e of c.entries||[]){const type=e.oracleEncounter?.version===1?'encounters':e.type||'misc';if(!groups.has(type))groups.set(type,[]);groups.get(type).push(e);}
 return [...groups].map(([type,rows])=>group((type==='encounters'?'Encuentros':names[type]||type),hierarchy(rows,'parentId',value))).sort(cmp);
}
export function historyNodes(c){
 const events=c.history?.events||[],chapters=c.history?.chapters||[],known=new Set(chapters.map(a=>a.id));
 const out=chapters.map(a=>group(label(a),events.filter(e=>e.chapterId===a.id).map(e=>leaf(e.id,label(e))).sort(cmp))).filter(a=>a.children.length);
 const other=events.filter(e=>!known.has(e.chapterId)).map(e=>leaf(e.id,label(e))).sort(cmp);if(other.length)out.push(group('Sin capítulo',other));return out;
}
export function worldNodes(c){
 const w=c.world||{},cats=w.creatureCategories||[],ids=new Set(cats.map(x=>x.id));
 const beasts=(w.creatures||[]),creatures=cats.map(x=>group(label(x),beasts.filter(e=>e.categoryId===x.id).map(e=>leaf(encodeRef('creature',e.id),label(e))).sort(cmp))).filter(x=>x.children.length).sort(cmp);
 const other=beasts.filter(e=>!ids.has(e.categoryId)).map(e=>leaf(encodeRef('creature',e.id),label(e))).sort(cmp);if(other.length)creatures.push(group('Sin categoría',other));
 return [group('Bestiario',creatures),group('Personajes (PNJ)',(w.characters||[]).map(e=>leaf(encodeRef('character',e.id),label(e))).sort(cmp)),group('Organizaciones',(w.organisations||[]).map(e=>leaf(encodeRef('organisation',e.id),label(e))).sort(cmp))].filter(x=>x.children.length);
}
export function sourceNodes(c){const notes=notebookNodes(c,e=>encodeRef('entry',e.id)),encounters=notes.filter(n=>n.label==='Encuentros');return [...worldNodes(c),...encounters,group('Cuaderno',notes.filter(n=>n.label!=='Encuentros'))].filter(n=>n.children.length);}
export function flattenNodes(nodes,path=[]){return nodes.flatMap(n=>[...(n.value!==undefined?[{value:n.value,label:n.label,path:path.join(' › ')}]:[]),...flattenNodes(n.children||[],[...path,n.label])]);}
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es');
export function searchNodes(nodes,query){const words=normalize(query).trim().split(/\s+/).filter(Boolean);return flattenNodes(nodes).filter(n=>words.every(w=>normalize(n.path+' '+n.label).includes(w)));}
const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n;};
const makeButton=(txt,fn,cls)=>{const b=el('button',txt,cls);b.type='button';b.onclick=fn;return b;};
const bindings=new WeakMap();let modal=null,search=null,body=null,heading=null,done=null,current=null,bookButton=null;
function ensureModal(){
 if(modal)return;
 modal=el('dialog',undefined,'atlas-tree-picker');modal.setAttribute('aria-labelledby','atlasTreePickerHeading');
 const head=el('header'),h=el('h2','Elegir ficha');h.id='atlasTreePickerHeading';heading=h;const close=makeButton('×',()=>modal.close(),'atlas-picker-close');close.setAttribute('aria-label','Cerrar selector');head.append(h,close);
 search=el('input');search.type='search';search.placeholder='Buscar por nombre o categoría…';search.setAttribute('aria-label','Buscar en el árbol');search.oninput=render;body=el('div',undefined,'atlas-picker-tree');
 const foot=el('footer');done=makeButton('Listo',()=>modal.close(),'f-primary');foot.append(done);bookButton=makeButton('▤  Elegir del tomo',()=>current?.openBook?.(()=>modal.close()),'atlas-book-button');
 modal.append(head,bookButton,search,body,foot);document.body.append(modal);
 modal.addEventListener('close',()=>{current?.trigger.focus();current=null;});
}
function selection(b){return [...b.select.selectedOptions].map(o=>o.value);}
function updateButton(b){
 const selected=[...b.select.selectedOptions],lookup=new Map(flattenNodes(b.nodes).map(n=>[n.value,n]));
 const row=selected[0]&&lookup.get(selected[0].value),main=b.select.multiple?(selected.length?selected.length+' seleccionadas':b.placeholder):(row?.label||selected[0]?.textContent||b.placeholder);
 b.titleText.textContent=main;b.pathText.textContent=b.select.multiple?'':row?.path||'';b.pathText.hidden=!b.pathText.textContent;
 b.trigger.disabled=b.select.disabled;
}
export function bindTreePicker(select,nodes,{title='Elegir',placeholder='Seleccionar…',openBook=null,newScene=null}={}){
 let b=bindings.get(select);
 if(!b){const trigger=makeButton('',e=>{e.preventDefault();open(b);},'atlas-picker-trigger');const content=el('span'),titleText=el('strong'),pathText=el('small');content.append(titleText,pathText);trigger.append(content,el('span','⌄','atlas-picker-chevron'));select.hidden=true;select.dataset.treeSelect='true';select.after(trigger);b={select,trigger,titleText,pathText};bindings.set(select,b);select.addEventListener('change',()=>updateButton(b));}
 b.newScene=newScene;b.openBook=openBook;b.nodes=nodes;b.title=title;b.placeholder=placeholder;b.trigger.setAttribute('aria-label',title);updateButton(b);return b.trigger;
}
function open(b){if(b.select.disabled)return;ensureModal();current=b;bookButton.hidden=!b.openBook;heading.textContent=b.title;search.value='';done.hidden=!b.select.multiple;render();modal.showModal();search.focus();}
function render(){
 if(!current)return;const b=current,selected=new Set(selection(b)),allowed=new Map([...b.select.options].map(x=>[x.value,x])),found=new Set(flattenNodes(b.nodes).map(n=>n.value)),extra=[...allowed].filter(([v])=>!found.has(v)).map(([v,o])=>leaf(v,o.textContent));
 const usable=n=>(allowed.has(n.value)&&!allowed.get(n.value).disabled)||(n.children||[]).some(usable);
 const nodes=[...extra,...b.nodes].filter(usable);body.replaceChildren();
 if(b.newScene)body.append(makeButton('＋ Nueva escena',()=>{modal.close();b.newScene()},'f-primary atlas-full-action'));
 function choose(n,path=''){const opt=allowed.get(n.value);if(!opt||opt.disabled)return null;const pick=makeButton('',()=>{if(b.select.multiple)opt.selected=!opt.selected;else b.select.value=n.value;b.select.dispatchEvent(new Event('change',{bubbles:true}));updateButton(b);if(b.select.multiple){pick.dataset.selected=String(opt.selected);pick.setAttribute('aria-pressed',String(opt.selected));}else modal.close();},'atlas-picker-choice');pick.dataset.selected=String(selected.has(n.value));if(b.select.multiple)pick.setAttribute('aria-pressed',String(selected.has(n.value)));pick.append(el('span',n.label));if(path)pick.append(el('small',path));return pick;}
 function containsSelected(n){return selected.has(n.value)||(n.children||[]).some(containsSelected);}
 function draw(n,host){
  const children=(n.children||[]).filter(usable),pick=n.value!==undefined?choose(n):null;
  if(children.length){const d=el('details',undefined,'atlas-picker-branch'),s=el('summary');s.append(el('span',n.label));d.append(s);d.open=containsSelected(n);const inner=el('div',undefined,'atlas-picker-children');if(pick){pick.firstChild.textContent='Seleccionar '+n.label;inner.append(pick);}for(const child of children)draw(child,inner);d.append(inner);host.append(d);}
  else if(pick)host.append(pick);
 }
 if(search.value.trim()){const hits=searchNodes(nodes,search.value).filter(n=>allowed.has(n.value)&&!allowed.get(n.value).disabled);for(const n of hits.slice(0,70)){const pick=choose(n,n.path);if(pick)body.append(pick);}if(hits.length>70)body.append(el('p','Hay '+hits.length+' coincidencias. Afina la búsqueda.','muted'));if(!hits.length)body.append(el('p','No hay coincidencias.','muted'));}
 else {for(const n of nodes)draw(n,body);if(!body.children.length)body.append(el('p','No hay elementos disponibles.','muted'));}
}
