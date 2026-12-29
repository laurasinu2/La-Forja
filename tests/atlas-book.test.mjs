import test from 'node:test';
import assert from 'node:assert/strict';
import {openAtlasBook,atlasVolumes,reference} from '../src/atlas-book.mjs';
import {volumes,tabColors} from '../src/world-book.mjs';
import {sourceNodes,flattenNodes} from '../src/atlas-pickers.mjs';
import {publicPlayer,dmPlayer} from '../src/party-items.mjs';
const campaign={id:'a',world:{
 creatureCategories:[{id:'forest',name:'Bosque',color:'#b2ff48'},{id:'winter',name:'Nieve',color:'#104072'}],
 creatures:[{id:'w',categoryId:'forest',name:'Lobo'},{id:'bear',categoryId:'winter',name:'Oso'}],
 characters:[{id:'c',name:'Iona',bookChapterId:'i'}],
 organisations:[{id:'o',name:'Cofradía',members:[{characterId:'c'}]}]
},history:{chapters:[{id:'i',title:'Inicio'}]},entries:[
 {id:'e',name:'Viaje',oracleEncounter:{type:'mission',state:'prepared',version:1}},
 {id:'old',name:'Pasado',oracleEncounter:{type:'npc',state:'archived',version:1}}]};
test('DM item descriptions never enter the public snapshot',()=>{
 const p={id:'a',forjaItems:[{id:'i',name:'Guante',detail:'Maldición oculta',gold:33}]};
 assert.deepEqual(publicPlayer({},p).items,[{id:'i',name:'Guante'}]);
 assert.equal(dmPlayer({},p).items[0].detail,'Maldición oculta');
});
test('both books use the same category colors with contrasting text',()=>{
 const groups=atlasVolumes(campaign,'creatures');assert.deepEqual(groups,volumes(campaign,'creatures'));
 assert.deepEqual(groups.map(g=>tabColors(g.color)),[{paper:'#b2ff48',ink:'#100c07'},{paper:'#104072',ink:'#fff'}]);
 assert.equal(tabColors('bad'),null);
});
test('book selections use actual marker form keys, preserve campaign data and filter archived pages',()=>{
 const original=structuredClone(campaign),available=flattenNodes(sourceNodes(campaign)).map(n=>n.value);
 const choices=['creatures','characters','organisations','entries'].map(kind=>atlasVolumes(campaign,kind).flatMap(g=>g.pages.flatMap(p=>p.rows.filter(x=>x.id).map(reference))));
 for(const key of choices.flat())assert.ok(available.includes(key));
 assert.deepEqual(choices.map(k=>JSON.parse(k[0])[0]),['creature','character','organisation','entry']);
 assert.equal(choices[3].length,1);assert.deepEqual(campaign,original);
});
class Element{
 constructor(){this.children=[];this.dataset={};this.style={setProperty:(k,v)=>this.style[k]=v};this.classList={add:()=>{}}}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 setAttribute(k,v){this[k]=v}
 showModal(){this.open=true}
 close(){this.open=false;this.onclose()}
 remove(){}
}
const tree=n=>[n,...n.children.flatMap(tree)];
test('modal switches volumes, selects a row and closes with no editor or favorites',()=>{
 globalThis.document={body:new Element(),createElement:()=>new Element()};
 globalThis.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
 try{
  let result='';
  openAtlasBook(campaign,null,'["",""]',v=>result=v);
  const dialog=document.body.children[0],nav=dialog.children[0].children[0];
  assert.ok(dialog.open);assert.equal(nav.children.length,4);
  const find=name=>tree(dialog).find(x=>x.className===name);
  assert.equal(find('cx-tabs').children[0].style['--category'],'#b2ff48');
  for(const tab of nav.children){
   tab.onclick();assert.ok(find('cx-row'));assert.ok(!find('cx-atlas')&&!find('cx-pin'));
  }
  find('cx-row').onclick();assert.equal(result,'["entry","e"]');assert.equal(dialog.open,false);
 }finally{delete globalThis.document;delete globalThis.matchMedia}
});
