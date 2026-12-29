import test from 'node:test';
import assert from 'node:assert/strict';
import {habitats,choices,candidates,finish,redraw,spread} from '../src/creature-model.mjs?v=6';
import {drawMemory} from '../src/creature-variety.mjs?v=2';
import {cardArt} from '../src/creature-art.mjs?v=1';

const cfg={habitat:'Bosque sombrío',style:'Fantástico',difficulty:'moderate'};
function draw(memory,config){
 const values=[];
 for(let j=0;j<4;j++){
  const offers=memory.offer(config,values);
  assert.ok(offers.length);
  values.push(offers[0]);
  memory.record(config,values,j);
 }
 return values;
}
test('cycles through every lineage and keeps history on restart, even for abandoned draws',()=>{
 let data;
 const storage={getItem:()=>data,setItem:(key,v)=>data=v};
 for(const habitat of habitats)for(const style of ['Natural','Fantástico','Quimérico']){
  const config={...cfg,habitat,style},all=choices(config,[]);
  data=undefined;
  let previous;
  for(let n=0;n<3;n++){
   const used=new Set();
   for(let j=0;j<all.length;j++){
    const memory=drawMemory(storage);
    const pool=memory.offer(config,[]);
    const next=pool.at(-1);
    assert.ok(pool.every(v=>!used.has(v)));
    assert.notEqual(next,previous);
    used.add(next);memory.record(config,[next]);previous=next;
   }
   assert.deepEqual(used,new Set(all));
  }
 }
});
test('all four visible cards change, generated details vary where possible and always fit the creature',()=>{
 const memory=drawMemory({});
 for(const habitat of habitats)for(const style of ['Natural','Fantástico','Quimérico'])for(const difficulty of ['moderate','challenge']){
  const config={habitat,style,difficulty};
  let previous=[];
  for(let j=0;j<25;j++){
   const values=draw(memory,config);
   values.forEach((v,i)=>assert.notEqual(v,previous[i]));
   const result=finish(config,values,memory);
   assert.deepEqual(spread.map(k=>result[k]),values);
   const other=finish(config,values,memory);
   for(const [i,v] of other.entries()){
    const valid=candidates(config,other.slice(0,i));
    assert.ok(valid.includes(v));
    if(i===0)assert.equal(v,result[i]); // Type follows the selected lineage.
    else if(!spread.includes(i)&&valid.length>1)assert.notEqual(v,result[i]);
   }
   previous=values;
  }
 }
});
test('reroll respects locks and refreshes unlocked cards, with disabled browser storage',()=>{
 const memory=drawMemory({getItem(){throw Error()},setItem(){throw Error()}});
 let values=draw(memory,cfg);
 for(let j=0;j<50;j++){
  const next=redraw(cfg,values,new Set(),-1,memory);
  assert.ok(next.every((v,k)=>v!==values[k]));
  memory.record(cfg,next,0,values);
  const locked=redraw(cfg,next,new Set([0,2]),-1,memory);
  assert.equal(locked[0],next[0]);assert.equal(locked[2],next[2]);
  assert.notEqual(locked[1],next[1]);assert.notEqual(locked[3],next[3]);
  memory.record(cfg,locked,0,next);values=locked;
 }
});
test('illustrations follow the actual nature, attitude and attack',()=>{
 const titles=new Set(),tiles=new Set();
 for(const habitat of ['Cualquier entorno','Océano'])for(const style of ['Natural','Fantástico','Quimérico']){
  const config={habitat,style};
  for(const name of choices(config,[])){
   for(const prior of [[name],[name,'a'],[name,'a','b']]){
    for(const v of choices(config,prior)){
     const tile=cardArt(v);assert.ok(tile,v);
     assert.ok(Number.isInteger(tile.size)&&tile.index<tile.size**2);
     titles.add(v);tiles.add(tile.url+'#'+tile.index);
    }
   }
  }
 }
 assert.equal(titles.size,347);assert.ok(tiles.size>=115);
});
test('the essence of a creature keeps a single preposition',()=>{
 for(const [nature,expected] of [['De las runas','Esencia de las runas'],['Del eclipse','Esencia del eclipse'],['Ojos de ópalo','Esencia de ojos de ópalo']]){
  const prior=['No muerto','Banshee del espino','Grande',nature];prior.length=14;
  assert.ok(candidates(cfg,prior).includes(expected));
 }
});
