import {mountRichEditor} from './rich-description.mjs';
import {fichaFields,getField,TRAITS} from './ficha-model.mjs';
function element(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;}
function button(text,fn){const b=element('button',text);b.type='button';b.onclick=fn;return b;}
function inputFor(f,value,notify){
 const label=element('label',f.label),type=f.type;
 if(type==='traits'){
  const group=element('div'),choices=new Map(),initial=Array.isArray(value)?value:[];
  for(const key of TRAITS){const l=element('label'),c=element('input');c.type='checkbox';c.checked=initial.includes(key);c.onchange=notify;l.append(c,document.createTextNode(' '+key));group.append(l);choices.set(key,c);}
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
 input.addEventListener('input',notify);input.addEventListener('change',notify);label.append(input);
 return {label,read:()=>type==='boolean'?input.checked:['number','nonnegative','quantity'].includes(type)?(input.value===''?'':input.valueAsNumber):input.value};
}
export function renderExpanded(host,kind,data,changed){
 host.replaceChildren();const fields=fichaFields(kind,data),readers=[];
 if(!fields.length)return null;
 function group(title){const details=element('details'),summary=element('summary',title),body=element('div');details.append(summary,body);host.append(details);return {details,body};}
 const groups=new Map();
 function section(f){
  const key=f.type==='rows'?f.label:f.key.startsWith('personality.')?'Personalidad':f.key.startsWith('stats.')?'Estadísticas':f.key.startsWith('secret.')?'Secreto':f.key.startsWith('mission.')?'Misión interna':f.key.startsWith('container.')?'Cofre y tesoro':'Ficha general';
  if(!groups.has(key)){const g=group(key);if(key==='Ficha general')g.details.open=true;groups.set(key,g.body);}return groups.get(key);
 }
 for(const f of fields){
  if(f.type==='rich')continue;
  const body=section(f),original=getField(data,f.key);
  if(f.type==='richHtml'){let edited=false;const control=mountRichEditor(body,data,()=>{edited=true;changed();});readers.push(patch=>{if(edited)patch[f.key]=control.read();});continue;}
  if(f.type!=='rows'){
   let edited=false;const control=inputFor(f,original,()=>{edited=true;changed();});
   body.append(control.label);if(f.type==='rich')body.append(element('p','Se conserva la descripción enriquecida original si no modificas este campo. Editarlo sustituye el formato anterior por texto seguro.'));
   readers.push(patch=>{if(edited)patch[f.key]=control.read();});continue;
  }
  if(original!==undefined&&(!Array.isArray(original)||original.some(r=>!r||typeof r.id!=='string')||new Set(original.map(r=>r.id)).size!==original.length)){
   body.append(element('p','Formato antiguo no compatible con este editor. Se conserva sin modificar.'));continue;
  }
  const rows=new Map(),removed=new Set();
  function add(row,isNew){
   const item=element('div');item.className='f-panel';const edits=new Set(),controls=new Map();
   for(const c of f.columns){const x=inputFor(c,row[c.key],()=>{edits.add(c.key);changed();});controls.set(c.key,x);item.append(x.label);}
   rows.set(row.id,{isNew,edits,controls});
   item.append(button('Retirar fila',()=>{if(!confirm('¿Retirar esta fila del borrador?'))return;rows.delete(row.id);if(!isNew)removed.add(row.id);item.remove();changed();}));body.insertBefore(item,addButton);
  }
  const addButton=button('Añadir fila',()=>{add({id:crypto.randomUUID()},true);changed();});body.append(addButton);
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
 return ()=>{const patch={};for(const read of readers)read(patch);return patch;};
}
