import {coins} from './party-items.mjs';
export const node=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;n.className=cls;return n};
export const button=(label,fn)=>{const b=node('button',label);b.type='button';b.onclick=fn;return b};
export function money(balance){
 const strip=node('div','','chest-coins');
 for(const [key,name,tint] of coins){
  const cell=node('span'),icon=node('i',name==='Platino'?'Pt':name[0]);
  cell.title=name;cell.setAttribute('aria-label',balance[key]+' de '+name);icon.style.setProperty('--metal',tint);
  cell.append(icon,document.createTextNode(String(balance[key])));strip.append(cell);
 }
 return strip;
}
export function openChest(player,perform,dm=false,coinsOnly=false){
 const dialog=node('dialog','','chest-modal'),bar=node('div','','chest-bar'),content=node('div'),status=node('p');
 status.setAttribute('role','status');
 bar.append(node('strong',(coinsOnly&&dm?'Monedas · ':'Mochila · ')+player.name),button('Cerrar ×',()=>dialog.close()));
 dialog.append(bar,status,content);dialog.onclose=()=>dialog.remove();document.body.append(dialog);
 let pending=false;
 async function apply(op){
  if(pending)return;
  pending=true;content.inert=true;status.textContent='Guardando…';
  try{
   const next=await perform(op);if(next)render(next);
   status.textContent=next?(op.type==='setCoins'?'Monedas actualizadas.':op.type==='sell'?'Venta realizada.':op.type==='add'?'Objeto añadido.':'Objeto eliminado.'):'Esperando al DM…';
  }catch(e){status.textContent=e.message}finally{pending=false;content.inert=false}
 }
 function coinForm(row,item,balance){
  content.querySelector('[data-coin-form]')?.remove();
  const form=node('form','','chest-sale'),grid=node('div','','chest-values'),inputs={};
  form.dataset.coinForm='';
  for(const [key,name] of coins){
   const label=node('label',name),input=node('input');input.type='number';input.min='0';input.max=item?'1000000000':String(Number.MAX_SAFE_INTEGER);input.step='1';input.placeholder='0';
   if(!item){input.required=true;input.value=String(balance[key])}
   label.append(input);grid.append(label);inputs[key]=input;
  }
  const submit=node('button',item?'Vender':'Guardar monedas');submit.type='submit';
  form.append(node('strong',item?'¿Por cuánto quieres venderlo?':'Saldo total de cada moneda'),grid,submit,button('Cancelar',()=>coinsOnly?dialog.close():form.remove()));
  form.onsubmit=e=>{
   e.preventDefault();
   const values=Object.fromEntries(coins.map(([k])=>[k,Number(inputs[k].value)]));
   apply(item?{type:'sell',itemId:item.id,price:values}:{type:'setCoins',balance:values,previous:balance});
  };
  row.append(form);inputs.gp.focus();inputs.gp.select();
 }
 function render(p){
  const strip=money(p.coins);
  content.replaceChildren(strip);
  if(dm){
   const editor=node('div');
   const edit=button('✎',()=>coinForm(editor,null,p.coins));
   edit.title='Editar monedas';edit.setAttribute('aria-label',edit.title);
   strip.classList.add('chest-coins-editable');strip.append(edit);
   content.append(editor);
   if(coinsOnly){coinForm(editor,null,p.coins);return}
   const add=node('details'),form=node('form','','chest-sale'),name=node('input'),note=node('textarea'),save=node('button','Añadir');
   name.placeholder='Nombre del objeto';name.required=true;name.maxLength=120;note.maxLength=500;note.placeholder='Descripción privada del DM';
   form.append(name,note,save);add.append(node('summary','+ Añadir objeto'),form);content.append(add);
   form.onsubmit=e=>{e.preventDefault();apply({type:'add',name:name.value,detail:note.value})};
  }
  if(!p.items.length)content.append(node('p','El baúl está vacío.'));
  for(const item of p.items){
   const row=node('article'),title=node('strong',item.name);
   row.append(title);
   if(dm&&item.detail)row.append(node('p',item.detail));
   if(dm)row.append(button('Vender',()=>coinForm(row,item)));
   row.append(button('Eliminar',()=>{if(confirm('¿Eliminar «'+item.name+'» del baúl sin recibir monedas?'))apply({type:'remove',itemId:item.id})}));
   content.append(row);
  }
 }
 dialog.showModal();render(player);
 return {update(p,message=''){render(p);status.textContent=message},close(){dialog.close()},dialog};
}
