import {mountRichEditor} from './rich-description.mjs';
import {fichaFields,getField,TRAITS} from './ficha-model.mjs';
export const CLASSIC_SUBTYPES={"locations":{"world":["◉","Mundo / Plano"],"country":["⚜","País / Continente"],"region":["🗺","Región"],"settlement":["♜","Pueblo / Ciudad"],"building":["⌂","Edificio"],"shop":["⚖","Tienda / Comercio"],"castle":["♖","Castillo / Fuerte"],"route":["⤳","Ruta / Camino"],"water":["≋","Río / Masa de agua"],"landmark":["⟁","Lugar destacado"],"dungeon":["⚿","Mazmorra / Ruina"],"other":["⌖","Otro"],"information":["✧","Información"],"scene":["◫","Escena / Encuentro"]},"organisations":{"government":["♛","Gobierno"],"faith":["☩","Fe / Religión"],"education":["✒","Educación"],"military":["⛨","Militar"],"mercenary":["⚔","Mercenarios"],"criminal":["☠","Criminal"],"artisan":["⚒","Artesanos"],"society":["♟","Sociedad / Cultura"],"other":["⌘","Otra"],"information":["✧","Información"]},"creatures":{"player":["♕","Personaje jugador"],"friendly":["☼","PNJ amistoso"],"vendor":["⚖","PNJ vendedor / Comerciante"],"neutral":["◈","PNJ neutral"],"hostile":["☠","PNJ hostil / Enemigo"],"beast":["♞","Bestia"],"other":["⚝","Otra criatura"],"information":["✧","Información"]},"quests":{"main":["?","Misión principal"],"secondary":["?","Misión secundaria"],"task":["✓","Tarea"],"commission":["⚑","Encargo"],"information":["⌘","Información"],"historical":["⌛","Evento histórico"],"scene":["◫","Escena / Encuentro"]},"things":{"story":["☷","Evento de historia"],"information":["✧","Información"],"scene":["◫","Escena"],"dialogue":["❝","Diálogo / Cita"],"document":["✒","Documento / Libro"],"item":["⬡","Objeto"],"treasure":["▣","Tesoro"],"tool":["⚒","Herramienta"],"weapon":["⚔","Arma"],"armour":["⛨","Armadura"],"clothing":["♢","Ropa"],"spell":["✹","Hechizo"],"potion":["⚗","Poción"],"food":["♨","Comida / Bebida"],"vehicle":["⚙","Vehículo"],"mechanic":["⚄","Juego / Mecánica"]}};
function element(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;}
function button(text,fn){const b=element('button',text);b.type='button';b.onclick=fn;return b;}
function inputFor(f,value,notify){
 const label=element('label',f.label),type=f.type;label.dataset.field=f.key;
 if(type==='traits'){
  const group=element('div');group.className='personality-trait-grid';const choices=new Map(),initial=Array.isArray(value)?value:[];
  for(const key of TRAITS){const l=element('label'),c=element('input');c.type='checkbox';c.checked=initial.includes(key);c.onchange=notify;l.append(c,document.createTextNode(' '+(({sarcastico:'Sarcástico',excentrico:'Excéntrico'})[key]||key.charAt(0).toUpperCase()+key.slice(1))));group.append(l);choices.set(key,c);}
  label.append(group);if(initial.some(x=>!TRAITS.includes(x)))label.append(element('p','Hay rasgos antiguos no reconocidos; no se modifican hasta que edites los rasgos.'));return {label,read:()=>[...choices].filter(([,c])=>c.checked).map(([k])=>k)};
 }
 let input;
 if(type==='select'){
  input=element('select');input.setAttribute('aria-label',f.label);for(const [v,t] of f.options)input.add(new Option(t,v));
  if(value!==undefined&&!f.options.some(([v])=>v===value))input.add(new Option('Valor anterior: '+String(value),String(value)));
  if(value!==undefined)input.value=String(value);
 }else{
  input=element(['area','rich'].includes(type)?'textarea':'input');
  if(type==='boolean'){input.type='checkbox';input.checked=value===true;}
  else if(['number','nonnegative','quantity'].includes(type)){input.type='number';input.step=type==='quantity'||f.integer?'1':'any';if(type==='quantity')input.min='1';if(type==='nonnegative')input.min='0';if(f.minValue!==undefined)input.min=String(f.minValue);if(f.maxValue!==undefined)input.max=String(f.maxValue);input.value=value??(type==='number'?'':type==='quantity'?1:0);}
  else{input.value=value??'';input.maxLength=f.max||100000;if(type==='color')input.placeholder='#6b7f8f';}
 }
 input.setAttribute('aria-label',f.label);input.addEventListener('input',notify);input.addEventListener('change',notify);label.append(input);
 return {label,read:()=>type==='boolean'?input.checked:['number','nonnegative','quantity'].includes(type)?(input.value===''?'':input.valueAsNumber):input.value};
}
export function renderExpanded(host,kind,data,changed,options={}){
 host.replaceChildren();const fields=fichaFields(kind,data),readers=[];
 if(!fields.length)return null;
 host.classList.add('legacy-ficha');
 const heading=element('div');heading.className='entry-heading';host.append(heading);
 const icon=element('span',CLASSIC_SUBTYPES[data.type]?.[data.subtype]?.[0]||({locations:'⌖',organisations:'⚑',creatures:'♞',quests:'✦',things:'◆'})[data.type]||({characters:'♟',creatures:'♞',organisations:'⚑',markerSheets:'◆'})[kind]||'✦');icon.className='entry-heading__icon';icon.setAttribute('aria-hidden','true');heading.append(icon);
 const groups=new Map();
 function group(key,title,fold=false){
  if(groups.has(key))return groups.get(key);
  const panel=element(fold?'details':'section');panel.className='legacy-sheet-panel '+key.replaceAll('.','-');
  const header=element(fold?'summary':'div');header.className='legacy-panel-titlebar';header.append(element(fold?'span':'h2',title));
  const body=element('div');body.className='legacy-panel-body';panel.append(header,body);host.append(panel);groups.set(key,body);return body;
 }
 const keys=['general','description','personality','communication','vendor','stats','obtainable','loot','secret','mission','container','consumables','thingDetails.location','thingDetails.lore','thingDetails.abilities','journal','other'];
 function sectionKey(f){
  if(f.key==='name')return 'name';
  if(f.key==='description'||f.type==='richHtml')return 'description';
  if(f.key.startsWith('personality.'))return 'personality';
  if(f.key==='communication')return 'communication';
  if(f.key==='vendorItems')return 'vendor';
  if(f.key.startsWith('stats.'))return 'stats';
  if(f.key==='obtainableItems')return 'obtainable';
  if(f.key==='loot')return 'loot';
  if(f.key.startsWith('secret.'))return 'secret';
  if(f.key.startsWith('mission.'))return 'mission';
  if(f.key.startsWith('container.'))return 'container';
  return f.type==='rows'?f.key:['type','tags','disposition','headquarters','characterName','role','active','color','relationship'].includes(f.key)?'general':'other';
 }
 const titles={general:'Información general',description:'Descripción',personality:'🎭 Personalidad e interpretación',communication:'🗣 Cómo se comunica',stats:'Estadísticas',vendor:'Items para vender',obtainable:'Items que se pueden conseguir',loot:'Botín',secret:'Secreto',mission:'Misión',container:'Cofre y tesoro',consumables:'Items que lleva encima','thingDetails.location':'⌖ Ubicación','thingDetails.lore':'✧ Leyenda o qué se sabe','thingDetails.abilities':'✹ Habilidades que tiene',journal:'Journal',other:'Notas y detalles'};
 const rank=f=>{const key=sectionKey(f);return key==='name'?-1:keys.includes(key)?keys.indexOf(key):keys.length;};
 for(const f of [...fields].sort((a,b)=>rank(a)-rank(b))){
  if(f.type==='rich')continue;
  if(kind==='entries'){
   const person=data.type==='creatures'&&['player','friendly','vendor','neutral','hostile'].includes(data.subtype);
   const beast=data.type==='creatures'&&['beast','other'].includes(data.subtype);
   const seller=(data.type==='creatures'&&data.subtype==='vendor')||(data.type==='locations'&&data.subtype==='shop');
   // The old Cuaderno only displayed the applicable panels. Existing nonempty data is never hidden.
   if(f.key.startsWith('personality.')&&!person&&!Object.entries(data.personality||{}).some(([k,v])=>k!=='fullEnabled'&&(Array.isArray(v)?v.length:typeof v==='string'&&v.trim())))continue;
   if(f.key==='communication'&&!beast&&!data.communication)continue;
   if(f.key==='vendorItems'&&!seller&&!data.vendorItems?.length)continue;
   if(f.key==='consumables'&&data.type==='things'&&!data.consumables?.length)continue;
  }
  const key=sectionKey(f),original=getField(data,f.key),body=key==='name'?heading:group(key,titles[key]||f.label,['personality','communication','other'].includes(key)||(!keys.includes(key)&&f.type==='rows'));
  if(f.type==='richHtml'){let edited=false;const control=mountRichEditor(body,data,()=>{edited=true;changed();});const toolbar=body.querySelector('.f-row'),editor=body.querySelector('.f-rich-editor');if(toolbar&&editor){toolbar.classList.add('editor-toolbar');editor.classList.add('rich-editor');body.insertBefore(editor,toolbar);body.firstElementChild.hidden=true;const labels=['B','I','U','S','H1','H2','¶','• Lista','1. Lista','▌ Nota','Tx','↗'];[...toolbar.children].forEach((b,i)=>{b.title=b.textContent;b.setAttribute('aria-label',b.textContent);b.textContent=labels[i]||b.textContent;});}readers.push(patch=>{if(edited)patch[f.key]=control.read();});continue;}
  if(f.type!=='rows'){
   let edited=false;const control=inputFor(f,original,()=>{edited=true;changed();});
   if(key==='name'){const input=control.label.querySelector('input');input.className='entry-title';heading.append(input);}
   else if(key==='stats'){
    const ability=['str','dex','con','int','wis','cha'].includes(f.key.split('.').at(-1));let grid=body.querySelector(ability?'.abilities':'.stats-primary');if(!grid){grid=element('div');grid.className=ability?'abilities':'stats-primary';body.append(grid);}
    if(ability){control.label.classList.add('ability');const input=control.label.querySelector('input'),out=element('output');const update=()=>{const v=input.valueAsNumber,mod=Math.floor((v-10)/2);out.textContent=Number.isFinite(v)?(mod>=0?'+':'')+mod:'—';};input.addEventListener('input',update);update();control.label.append(out);}
    grid.append(control.label);
   }else if(key==='personality'){
    const field=f.key.split('.').at(-1);const subgroup=['traits','fullEnabled'].includes(field)?'Rasgos':['speech','conduct','appearance','wants','past','origin','reactionToPlayers','contradictions'].includes(field)?'Quién es':'Cómo interpretarlo';
    let block=[...body.children].find(x=>x.dataset.group===subgroup);if(!block){block=element('section');block.dataset.group=subgroup;block.className='personality-subsection';block.append(element('h3',subgroup));const grid=element('div');grid.className='personality-field-grid';block.append(grid);body.append(block);}block.lastElementChild.append(control.label);
   }else body.append(control.label);
   readers.push(patch=>{if(edited)patch[f.key]=control.read();});continue;
  }
  if(original!==undefined&&(!Array.isArray(original)||original.some(r=>!r||typeof r.id!=='string')||new Set(original.map(r=>r.id)).size!==original.length)){
   body.append(element('p','Formato antiguo no compatible con este editor. Se conserva sin modificar.'));continue;
  }
  const rows=new Map(),removed=new Set();
  const vendor=f.key==='vendorItems',obtainable=f.key==='obtainableItems',loot=f.key==='loot',compact=vendor||obtainable||loot;
  const hasLinks=obtainable&&typeof options.linkItem==='function';
  const columns=vendor?['Nombre','Precio','Descripción','']:obtainable?['Item','Rareza','Cómo conseguirlo',...(hasLinks?['Relacionado con']:[]),'']:loot?[...f.columns.map(c=>c.label),'']:[];
  let list=body;
  if(compact){
   body.classList.add('classic-item-table');const head=element('div');head.className='classic-item-head '+(vendor?'merchant-table-head':loot?'treasure-table-head':'loot-table-head')+(hasLinks?' with-link':'')+(loot&&f.columns.length>3?' with-checks':'');
   for(const name of columns)head.append(element('span',name));head.setAttribute('aria-hidden','true');body.append(head);
   list=element('div');list.className='classic-item-list';body.append(list);
  }
  function compactControl(c,row,notify){
   const x=inputFor(c,row[c.key]??(vendor&&c.key==='currency'?'gp':undefined),notify);
   if(!compact)return x;
   const control=x.label.querySelector('input, select, textarea');
   if(control){
    x.label.replaceChildren(control);control.placeholder=c.label;control.setAttribute('aria-label',c.label);
    if(control.tagName==='TEXTAREA')control.rows=1;
   }
   return x;
  }
  function add(row,isNew){
   const item=element('div');item.className=compact?'classic-item-row '+(vendor?'merchant-table-row':loot?'treasure-table-row':'loot-table-row')+(hasLinks?' with-link':'')+(loot&&f.columns.length>3?' with-checks':''):'legacy-sheet-row';
   if(isNew)item.classList.add('new-item');const edits=new Set(),controls=new Map();
   for(const c of f.columns){const x=compactControl(c,row,()=>{edits.add(c.key);changed();});controls.set(c.key,x);}
   if(vendor){
    const amount=controls.get('priceAmount').label.querySelector('input'),currency=controls.get('currency').label.querySelector('select');
    const price=element('div');price.className='merchant-price-control';
    const coin=element('span');coin.setAttribute('aria-hidden','true');
    const names={cp:'Cobre',sp:'Plata',gp:'Oro',ptp:'Platino'};
    const updateCoin=()=>{coin.className='coin-icon coin-icon--'+(Object.hasOwn(names,currency.value)?currency.value:'unknown');coin.title=names[currency.value]||'Moneda anterior';};
    for(const opt of currency.options){if(Object.hasOwn(names,opt.value))opt.textContent=opt.value.toUpperCase()+' · '+names[opt.value];}
    amount.classList.add('merchant-price-amount');currency.classList.add('merchant-currency-select');currency.addEventListener('change',updateCoin);updateCoin();
    price.append(amount,coin,currency);item.append(controls.get('name').label,price,controls.get('description').label);
   }else{
    for(const x of controls.values())item.append(x.label);
    if(hasLinks){
     const link=button(isNew?'Guardar objeto primero':options.entryLabel?.(row.relatedId)||'✦ Elegir relación',()=>options.linkItem(row.id,row.relatedId||'',row.name||'Objeto'));
     link.className='classic-item-link';link.disabled=isNew;link.title=isNew?'Guarda la ficha para poder vincular el objeto':'Cambiar ficha relacionada';item.append(link);
    }
   }
   rows.set(row.id,{isNew,edits,controls});
   const remove=button(compact?'×':'Eliminar',()=>{if(!confirm('¿Retirar esta fila del borrador?'))return;rows.delete(row.id);if(!isNew)removed.add(row.id);item.remove();changed();});if(compact){remove.className='classic-item-remove';remove.title=vendor?'Eliminar artículo':'Eliminar objeto';remove.setAttribute('aria-label',remove.title);}item.append(remove);
   if(compact)list.append(item);else body.insertBefore(item,addButton);
  }
  const addButton=button('Añadir '+(vendor?'artículo':obtainable||f.key==='loot'?'objeto':'entrada'),()=>{add({id:crypto.randomUUID()},true);changed();});
  if(compact)addButton.className='classic-item-add';body.append(addButton);
  for(const row of original||[])add(row,false);
  readers.push(patch=>{
   const ops=[...removed].map(id=>({action:'remove',id}));
   for(const [id,r] of rows){
    if(!r.isNew&&!r.edits.size)continue;
    const columns=r.isNew?[...r.controls.keys()]:[...r.edits];
    ops.push({action:r.isNew?'add':'edit',id,patch:Object.fromEntries(columns.map(k=>[k,r.controls.get(k).read()]))});
   }
   if(ops.length)patch[f.key]=ops;
  });
 }
 if(!heading.querySelector('input'))heading.remove();
 return ()=>{const patch={};for(const read of readers)read(patch);return patch;};
}
