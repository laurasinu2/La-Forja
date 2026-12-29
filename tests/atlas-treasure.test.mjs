import test from 'node:test';
import assert from 'node:assert/strict';
import {treasureSources,treasureTable,showTreasure} from '../src/atlas-treasure.mjs';
import {rewards,configure} from '../src/level-rewards.mjs';
import {rewardEditor} from '../src/reward-editor.mjs';
const players=[{id:'p',stats:{level:4}}],config={enabled:true,difficulty:'low',roll:2,generated:true};
const wolf=configure({id:'wolf',name:'Lobo',stats:{cr:1}},players,config);
const entry=configure({id:'quest',name:'La carta',oracleEncounter:{character:{}}},players,config);
const campaign={id:'c',world:{creatures:[wolf]},entries:[entry]};
test('Atlas resolves linked treasures, without duplicates or unrelated campaigns',()=>{
 const marker={worldRefType:'creature',worldRefId:'wolf',relatedEntryIds:['quest'],primaryEntryId:'quest'};
 assert.deepEqual(treasureSources(campaign,marker),[wolf,entry]);
 assert.deepEqual(treasureSources(campaign,{...marker,sheetMode:'notebook'}),[entry,wolf]);
 const ref={kind:'creatures',id:'wolf'};
 for(const m of [{appearanceRef:ref},{token:{entityRef:ref}},{entityRef:ref}])assert.deepEqual(treasureSources(campaign,m),[wolf]);
 assert.deepEqual(treasureSources(campaign,{entityRef:{...ref,campaignId:'other'}}),[]);
 assert.deepEqual(treasureSources(campaign,{}),[]);
});
test('Atlas reads the same d6 table, respecting saved rolls and deliveries',()=>{
 const t=treasureTable(wolf);assert.deepEqual(t.rows,rewards(wolf));assert.equal(t.found.face,2);
 const v=configure(wolf,players,{...config,claim:true});
 assert.deepEqual(treasureTable(v),{delivered:true,rows:[t.found],found:t.found});
});
class Element{
 get parentElement(){return this.parent}
 constructor(tag,text,cls){this.tag=tag;this.textContent=text;this.className=cls;this.children=[];this.dataset={}}
 append(...nodes){for(const node of nodes){node.remove();this.children.push(node);node.parent=this}}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this)}
 replaceChildren(...nodes){this.children=[];this.append(...nodes)}
 setAttribute(k,v){this[k]=v}
 focus(){}
 addEventListener(type,cb){this[type]=cb}
 closest(selector){return selector==='.'+this.className?this:this.parent?.closest(selector)}
 showModal(){this.open=true}
 close(){this.open=false;this.onclose()}
 add(){}
}
const el=(...args)=>new Element(...args);
test('Atlas consults other die faces without changing the saved reward',()=>{
 const menu=el('div'),before=structuredClone(wolf);
 showTreasure(menu,el('header'),[wolf],el,()=>{},()=>{});
 const [grid,out,roll]=menu.children[1].children.at(-1).children;
 assert.equal(grid.children.length,6);assert.match(out.children[0].textContent,/Guardada · 2/);
 grid.children[4].onclick();assert.match(out.children[0].textContent,/Consulta · 5/);
 roll.onclick();assert.match(out.children[0].textContent,/Consulta · [1-6]/);
 assert.deepEqual(wolf,before);
});
test('book keeps its summary on the page and retains the chosen face after closing and reopening',()=>{
 globalThis.document={body:el('body'),createElement:el};globalThis.Option=class {};
 try{
  const host=el('div',null,'folio-content'),control=rewardEditor(host,wolf,players,{},()=>{});
  const panel=host.children[0],head=panel.children[0];
  for(let i=0;i<2;i++){
   let prevented=false;head.click({preventDefault(){prevented=true}});
   const dialog=document.body.children[0];assert.ok(prevented&&dialog.open);assert.equal(panel.children.length,1);
   const grid=dialog.children[1].children.at(-1);
   if(!i)grid.children[3].onclick();
   assert.equal(grid.children[3]['aria-pressed'],'true');dialog.close();
   assert.equal(control.read().roll,4);assert.equal(panel.children.length,6);
  }
 }finally{delete globalThis.document;delete globalThis.Option}
});
