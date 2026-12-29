import test from 'node:test';
import assert from 'node:assert/strict';
import {forge} from '../src/creature-forge.mjs';
import {habitats,species} from '../src/creature-model.mjs';

// Exercise the real event handlers in the forge, including dialog transitions.
class Element {
 constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.listeners={};this.style={setProperty:()=>{}};this.classList={add:()=>{}};this.clientWidth=1000;this.files=[];}
 append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node)}}
 prepend(...nodes){for(const node of nodes)node.parentElement=this;this.children.unshift(...nodes)}
 replaceChildren(...nodes){this.children=[];this.append(...nodes)}
 get firstChild(){return this.children[0]}
 get lastChild(){return this.children.at(-1)}
 setAttribute(name,value){this.attributes[name]=value}
 addEventListener(name,fn){this.listeners[name]=fn}
 getBoundingClientRect(){return {x:0,y:0,width:150,height:200}}
 add(option){this.append(option);if(this.children.length===1)this.value=option.value}
 click(){if(!this.disabled)this.onclick?.()}
 showModal(){this.open=true}
 close(){this.open=false;this.onclose?.();this.listeners.close?.()}
 remove(){const parent=this.parentElement;if(parent)parent.children=parent.children.filter(n=>n!==this)}
 find(fn){if(fn(this))return this;for(const child of this.children){const found=child.find?.(fn);if(found)return found}}
 querySelector(selector){
  if(selector==='header h2')return this.find(n=>n.tagName==='header')?.find(n=>n.tagName==='h2');
  return this.find(n=>selector.startsWith('.')?n.className===selector.slice(1):n.tagName===selector);
 }
 scrollIntoView(){assert.fail(this.textContent)}
 getContext(){return {drawImage(){}}}
 toBlob(callback){callback(new Blob(['portrait'],{type:'image/webp'}))}
}
function byText(root,label){const found=root.find(n=>n.tagName==='button'&&n.textContent===label);assert.ok(found,'Missing button: '+label);return found}
function descendants(root,fn){return [...(fn(root)?[root]:[]),...root.children.flatMap(n=>descendants(n,fn))]}
const globals={
 document:{body:new Element('body'),createElement:tag=>new Element(tag)},
 Option:class extends Element {constructor(name,value){super('option');this.textContent=name;this.value=value}},
 ResizeObserver:class {observe(){} disconnect(){}},
 Image:class {async decode(){} naturalWidth=1280;naturalHeight=1280},
 innerWidth:1920,innerHeight:940,matchMedia:()=>({matches:true}),
 confirm:()=>true,window:{addEventListener(){},removeEventListener(){}}
};
async function withDom(fn){
 const before={};for(const [k,v] of Object.entries(globals)){before[k]=Object.getOwnPropertyDescriptor(globalThis,k);Object.defineProperty(globalThis,k,{configurable:true,writable:true,value:v})}
 globals.document.body.replaceChildren();
 try{await fn(globals.document.body)}finally{for(const [k,d] of Object.entries(before))d?Object.defineProperty(globalThis,k,d):delete globalThis[k]}
}
test('opens the creature table for each habitat and completes a full draw from the UI',async()=>withDom(async body=>{
 for(const habitat of habitats){
  let saved;
  const campaign={players:[],world:{creatureCategories:[]}};
  forge(campaign,'',()=>assert.fail('manual selected'),(host,kind,initial)=>{
   const title=new Element('input');title.className='entry-title';host.append(title);
   assert.equal(kind,'creatures');assert.ok(initial.stats.hp>0);
   return ()=>({name:initial.name});
  },async(...args)=>{saved=args});
  const dialog=body.firstChild;
  byText(dialog,'✦  Forja de criaturas').click();
  const cat=dialog.querySelector('select');cat.value=habitat;cat.onchange();
  byText(dialog,'Empezar tirada').click();
  assert.ok(dialog.querySelector('.cfboard'),'Table missing in '+habitat);
  const fan=dialog.querySelector('.cffan');assert.ok(fan.children.length>0);
  fan.firstChild.click();
  const lineage=dialog.querySelector('.cffield').firstChild.children[1].textContent;
  assert.ok(species.includes(lineage));
  byText(dialog,'Ver cartas').click();const review=dialog.find(n=>n.className==='cf cfhand');
  assert.ok(review.open);byText(review,'◆ Fijar').click();byText(review,'Volver a la mesa').click();
  byText(dialog,'Robar carta').click();
  byText(dialog,'Completar tirada').click();
  assert.equal(dialog.querySelector('.cffield').children.length,4);
  byText(dialog,'Crear ficha').click();
  const grid=dialog.querySelector('.cfgrid');assert.ok(grid);
  assert.equal(descendants(grid,n=>n.tagName==='article').length,15);
  assert.equal(descendants(grid,n=>n.className==='cfface').length,4);
  await dialog.querySelector('form').onsubmit({preventDefault(){}});
  assert.equal(saved[0],habitat);assert.ok(saved[1].startsWith(lineage+' '));assert.ok(saved[3] instanceof Blob);
  assert.equal(body.children.length,0);
 }
}));

test('El selector reconoce Bosque sombrio sin pedir otro hábitat',async()=>withDom(async body=>{
 forge({players:[],world:{creatureCategories:[{id:'a',name:'Bosque sombrio'},{id:'b',name:'Bosque sombrío'}]}},'a',()=>{},()=>{},()=>{});
 const dialog=body.firstChild;
 byText(dialog,'✦  Forja de criaturas').click();
 const [cat,env]=descendants(dialog,n=>n.tagName==='select');
 assert.equal(cat.value,'Bosque sombrío');
 assert.equal(cat.children.filter(n=>/sombr/.test(n.value)).length,1);
 assert.equal(env.value,cat.value);assert.equal(env.parentElement.hidden,true);
 byText(dialog,'Empezar tirada').click();assert.ok(dialog.querySelector('.cfboard'));
 dialog.close();
}));
