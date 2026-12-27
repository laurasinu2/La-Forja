import test from 'node:test';
import assert from 'node:assert/strict';
import {inscribe,renderFanButtons,orderedReferenceCards,renderFinalReference} from '../src/oracle-interaction.mjs';

class Element {
 constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.listeners={};this.style={setProperty:(name,value)=>{this.style[name]=value;}};}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 setAttribute(name,value){this.attributes[name]=value;}
 addEventListener(name,fn){this.listeners[name]=fn;}
 click(){if(!this.disabled)this.listeners.click?.();}
}
const withDocument=fn=>{const previous=globalThis.document;globalThis.document={createElement:tag=>new Element(tag)};try{fn();}finally{globalThis.document=previous;}};
const styleDeck=(node,deck,id)=>{node.deck=deck;node.cardId=id;};
const makeArt=()=>new Element('span');

test('each physical fan button dispatches its own card and original deck exactly once',()=>withDocument(()=>{
 const host=new Element('div'),ids=['2','9','3','12'],calls=[];
 renderFanButtons(host,ids,'actor',{label:'Participante',styleDeck,cardBack:makeArt,onChoose:(id,b,deck)=>calls.push([id,b.dataset.fanCard,deck])});
 assert.equal(host.children.length,ids.length);
 for(const b of host.children)b.click();
 assert.deepEqual(calls,ids.map(id=>[id,id,'actor']));
 const disabled=new Element('div');renderFanButtons(disabled,ids,'actor',{label:'Participante',styleDeck,cardBack:makeArt,onChoose:()=>assert.fail('disabled draw'),disabled:true});for(const b of disabled.children){assert.equal(b.disabled,true);b.click();}
}));

test('reference strip retains every drawn card and updates full meaning when selected',()=>withDocument(()=>{
 const cards=[{id:'b',deck:'consequence',title:'Deuda',meaning:'Una deuda que reclamar',interpretation:'El mercader volverá'},{id:'a',deck:'actor',title:'Viajero',meaning:'Un testigo'}];
 const ordered=orderedReferenceCards(cards,['actor','consequence']);
 assert.deepEqual(ordered.map(c=>c.id),['a','b']);
 const host=new Element('div'),detail=new Element('div'),count=new Element('span');
 renderFinalReference(host,detail,count,ordered,{styleDeck,cardIllustration:makeArt,deckLabel:x=>x});
 assert.equal(host.children.length,2);assert.equal(count.textContent,'2 cartas');
 host.children[1].click();assert.equal(host.children[1].attributes['aria-pressed'],'true');assert.equal(host.children[0].attributes['aria-pressed'],'false');
 assert.equal(detail.children[1].textContent,'Una deuda que reclamar');assert.equal(detail.children[2].textContent,'El mercader volverá');
 assert.equal(cards[0].id,'b');
}));

test('dealt and flying faces get a single matching bottom title',()=>withDocument(()=>{
 const face=new Element('button');
 inscribe(face,'Camino de ceniza');
 assert.equal(face.children.length,1);
 assert.equal(face.children[0].textContent,'Camino de ceniza');
 assert.equal(face.children[0].className,'gilt-name south');
 assert.equal(face.children[0].attributes['aria-hidden'],'true');
}));

test('final editor card excerpts preserve the selected full reading and ordered contexts',()=>withDocument(()=>{
 const cards=[
  {id:'c',deck:'consequence',title:'Una deuda',meaning:'El pacto exige que regrese al amanecer.',interpretation:'La promesa fue hecha en la torre.'},
  {id:'a',deck:'actor',context:'Quién interviene',title:'Viajero',meaning:'Un testigo conoce la salida.'}
 ];
 const host=new Element('div'),detail=new Element('div'),count=new Element('span');
 renderFinalReference(host,detail,count,orderedReferenceCards(cards,['actor','consequence']),{styleDeck,cardIllustration:makeArt,deckLabel:x=>x,showMeaning:true});
 const [first,second]=host.children;
 assert.equal(first.children.at(-1).className,'oracle-reference-excerpt');
 assert.equal(first.children.at(-1).textContent,cards[1].meaning);
 second.click();
 assert.equal(detail.children[1].textContent,cards[0].meaning);
 assert.equal(detail.children[2].textContent,cards[0].interpretation);
 assert.equal(second.attributes['aria-pressed'],'true');
 assert.equal(first.attributes['aria-pressed'],'false');
}));

test('only spreads above eight cards enable the dense editor layout',()=>withDocument(()=>{
 const host=new Element('div'),detail=new Element('div'),count=new Element('span');
 const cards=Array.from({length:10},(_,i)=>({id:String(i),deck:'actor',title:'Viajero '+i,meaning:'Un testigo'}));
 const options={styleDeck,cardIllustration:makeArt,deckLabel:x=>x,showMeaning:true};
 renderFinalReference(host,detail,count,cards,options);
 assert.equal(host.dataset.dense,'true');assert.equal(host.children.length,10);
 renderFinalReference(host,detail,count,cards.slice(0,8),options);
 assert.equal(host.dataset.dense,'false');assert.equal(host.children.length,8);
}));
