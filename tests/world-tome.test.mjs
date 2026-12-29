import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderTome} from '../src/world-tome.mjs';
import {renderExpanded} from '../src/ficha-editor.mjs';

// Minimal DOM for the real field readers and page mounting logic.
class Node {
 constructor(tag,id){
  this.tag=tag;this.id=id;this.className='';this.dataset={};this.children=[];this.attrs={};this.events={};
  this.classList={contains:key=>this.className.split(' ').includes(key),add:key=>this.className+=' '+key,toggle:()=>{}};
 }
 append(...children){for(const c of children){c.remove();this.children.push(c);c.parentElement=this}}
 add(c){this.append(c)}
 before(c){const p=this.parentElement;p.children.splice(p.children.indexOf(this),0,c);c.parentElement=p}
 get clientWidth(){return 400}
 get scrollWidth(){return this.width||400}
 click(){if(!this.disabled)this.onclick?.()}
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
 const restore={};
 const small={matches:false};
 for(const [key,val] of Object.entries({
  ResizeObserver:class{observe(){}},MutationObserver:class{observe(){}},
  matchMedia:q=>q.includes('max-width')?small:{matches:true},
  requestAnimationFrame:()=>1,cancelAnimationFrame:()=>{}
 })){restore[key]=globalThis[key];globalThis[key]=val}
 t.after(()=>{for(const key in restore)if(restore[key]===undefined)delete globalThis[key];else globalThis[key]=restore[key]});
 const panel=add('panel'),nav=add('tabs',panel);nav.className='sheet-tabs';
 for(const id of ['ficha','relations','appearances','details','organize']){
  const b=add(id+'Button',nav);b.setAttribute('aria-pressed',String(id==='ficha'));
  const pane=add(id+'Pane',panel);pane.dataset.sheetPane=id;
  b.onclick=()=>nav.children.forEach(n=>n.setAttribute('aria-pressed',String(n===b)));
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
   const foot=panel.querySelector('.cx-foot'),next=foot.children.at(-1),back=foot.children[0];
   const box=right.querySelector('.folio-content');
   box.width=1200;
   panel.events.change();
   $('relationsButton').events.click({stopImmediatePropagation(){}});
   assert.equal($('relationsButton').attrs['aria-pressed'],'true');
   back.click();assert.equal(box.scrollLeft,800);
   back.click();assert.equal(box.scrollLeft,400);
   back.click();assert.equal(box.scrollLeft,0);
   next.click();assert.equal(box.scrollLeft,400);
   next.click();next.click();assert.equal($('relationsButton').attrs['aria-pressed'],'true');
   small.matches=true;back.click();assert.equal(box.scrollLeft,800);
   assert.equal(left.inert,true);assert.equal(right.inert,false);
   panel.events.keydown({target:{closest:()=>true},key:'ArrowLeft',preventDefault:()=>assert.fail()});
   assert.equal(box.scrollLeft,800);
   $('fichaButton').events.click({stopImmediatePropagation(){}});
   assert.equal(left.inert,false);assert.equal(right.inert,true);
   assert.deepEqual(read(),{actions:'Mordisco'});
  }
 }
});

import {pageSteps} from '../src/world-tome.mjs';
test('Every continuation is reachable on desktop and on a single mobile leaf',()=>{
 assert.deepEqual(pageSteps([1,1],false),[[0,0]]);
 assert.deepEqual(pageSteps([1,3],false),[[0,0],[0,1],[0,2]]);
 assert.deepEqual(pageSteps([3,2],false),[[0,0],[1,1],[2,1]]);
 assert.deepEqual(pageSteps([2,3],true),[[0,0],[0,1],[1,0],[1,1],[1,2]]);
});
