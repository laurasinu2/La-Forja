import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderTome} from '../src/world-tome.mjs';
import {renderExpanded} from '../src/ficha-editor.mjs';

// Minimal DOM for the real field readers and page mounting logic.
class Node {
 constructor(tag,id){
  this.tag=tag;this.id=id;this.className='';this.dataset={};this.children=[];this.attrs={};this.events={};
  this.classList={contains:key=>this.className.split(' ').includes(key),add:key=>this.className+=' '+key};
 }
 append(...children){for(const c of children){c.remove();this.children.push(c);c.parentElement=this}}
 add(c){this.append(c)}
 remove(){const p=this.parentElement;if(p)p.children=p.children.filter(v=>v!==this)}
 replaceChildren(){this.children=[]}
 setAttribute(k,v){this.attrs[k]=v}
 getAttribute(k){return this.attrs[k]}
 addEventListener(k,fn){this.events[k]=fn}
 get firstChild(){return {nodeValue:this.textContent}}
 get lastElementChild(){return this.children.at(-1)}
 get valueAsNumber(){return Number(this.value)}
 scrollIntoView(){}
 querySelector(s){return this.querySelectorAll(s)[0]}
 querySelectorAll(s){
  const match=n=>s.split(',').some(q=>q===n.tag||q==='.'+n.className||q==='#'+n.id||q==='[data-sheet-pane]'&&n.dataset.sheetPane||q==='[data-field="'+n.dataset.field+'"]'||q.startsWith('.')&&n.classList.contains(q.slice(1)));
  return this.children.flatMap(n=>[...(match(n)?[n]:[]),...n.querySelectorAll(s)]);
 }
}
test('World tome keeps all five spreads, paper, inputs, and original patch readers',t=>{
 const body=new Node('body');
 const add=(id,parent=body)=>{const n=new Node('div',id);parent.append(n);return n};
 const $=id=>body.querySelector('#'+id);
 globalThis.document={body,createElement:tag=>new Node(tag),getElementById:$,createTextNode:()=>new Node('text')};
 globalThis.Option=class extends Node{constructor(name,v){super('option');this.value=v}};
 t.after(()=>{delete globalThis.document;delete globalThis.Option});
 const panel=add('panel'),nav=add('tabs',panel);nav.className='sheet-tabs';
 for(const id of ['ficha','relations','appearances','details','organize']){
  const b=add(id+'Button',nav);b.setAttribute('aria-pressed',String(id==='ficha'));
  const pane=add(id+'Pane',panel);pane.dataset.sheetPane=id;
  if(id!=='ficha'&&id!=='organize')for(const s of ['Heading','','Form'])add(id+s,pane);
 }
 for(const key of ['organizationControls','archivePanel','basicSave','basicDiscard','basicUndo','save','undo','reload','libraryHeading','orgStructure','fichaImagePanel'])add(key);
 add('fichaImagePreview',$('fichaImagePanel'));
 const host=add('expandedFields',$('fichaPane'));
 for(const [kind,tone] of [['creatures','shade'],['characters','chronicle'],['organisations','ally']]){
  body.append($('fichaImagePanel'),$('orgStructure'));
  $('fichaImagePanel').append($('fichaImagePreview'));
  const data={name:'Loran',bookRelation:'ally',categoryId:'a',notes:'Debilidad: luz',stats:{hp:30}};
  const read=renderExpanded(host,kind,data,()=>{},{chapters:[]});
  const fields=host.querySelectorAll('input,textarea,select');
  renderTome({label:data.name,ref:{kind},data},{world:{creatureCategories:[{id:'a',name:'Bosque sombrío'}]}});
  const pages=panel.querySelectorAll('.cx-paper');
  assert.equal(pages.length,10);
  assert.ok(pages.every(n=>n.dataset.paper===tone));
  assert.ok(fields.every(n=>host.querySelectorAll('input,textarea,select').includes(n)));
  assert.deepEqual(read(),{});
  if(kind==='creatures'){
   const [left,right]=host.querySelectorAll('.cx-paper');
   assert.ok(left.querySelector('[data-field="stats.hp"]'));
   const input=right.querySelector('[data-field="actions"]').querySelector('textarea');
   input.value='Mordisco';input.events.input();
   assert.deepEqual(read(),{actions:'Mordisco'});
  }
 }
});
