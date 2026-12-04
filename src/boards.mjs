/* Tramas: board-local positions, references to existing entities, no duplicated fichas. */
import {entityKey,resolveEntity,validateRelation} from './entities.mjs';
export const CARD={width:216,height:104,gap:20};
export const LIMIT=20000;
const clone=x=>structuredClone(x);
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const str=(v,max=200)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const number=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const ids=(items)=>{const s=new Set();for(const i of items){check(str(i.id)&&!s.has(i.id),'Duplicate or invalid ID');s.add(i.id);}};
export function emptyBoards(){return {version:1,boards:[]};}
export function newBoard(id,title){
 check(str(id)&&str(title),'Invalid board');
 return {id,title,nodes:[],edges:[],groups:[],viewport:{x:0,y:0,zoom:1}};
}
export function overlaps(a,b,gap=CARD.gap){
 return a.x<b.x+CARD.width+gap&&a.x+CARD.width+gap>b.x&&a.y<b.y+CARD.height+gap&&a.y+CARD.height+gap>b.y;
}
export function freePosition(nodes,x,y,except){
 const clamp=(v,max)=>Math.min(max,Math.max(0,Math.round(v)));
 check(Number.isFinite(x)&&Number.isFinite(y),'Invalid coordinates');
 const origin={x:clamp(x,LIMIT-CARD.width),y:clamp(y,LIMIT-CARD.height)};
 const free=p=>!nodes.some(n=>n.id!==except&&overlaps(n,p));
 if(free(origin))return origin;
 for(let ring=1;ring<=85;ring++){
  for(let dy=-ring;dy<=ring;dy++)for(let dx=-ring;dx<=ring;dx++){
   if(Math.max(Math.abs(dx),Math.abs(dy))!==ring)continue;
   const p={x:origin.x+dx*(CARD.width+CARD.gap),y:origin.y+dy*(CARD.height+CARD.gap)};
   if(p.x<0||p.y<0||p.x>LIMIT-CARD.width||p.y>LIMIT-CARD.height)continue;
   if(free(p))return p;
  }
 }
 throw Error('No free space in board');
}
export function validateBoards(registry,campaignId,doc,rules=[]){
 check(doc?.version===1&&Array.isArray(doc.boards)&&doc.boards.length<=100,'Invalid boards');
 ids(doc.boards);
 for(const b of doc.boards){
  check(str(b.title)&&Array.isArray(b.nodes)&&b.nodes.length<=500&&Array.isArray(b.edges)&&b.edges.length<=3000&&Array.isArray(b.groups)&&b.groups.length<=100,'Invalid board');
  check(b.viewport&&number(b.viewport.x,0,LIMIT*2)&&number(b.viewport.y,0,LIMIT*2)&&number(b.viewport.zoom,.25,2),'Invalid viewport');
  ids(b.nodes);ids(b.edges);ids(b.groups);
  const keys=new Set(),nodeIds=new Set(b.nodes.map(n=>n.id)),groups=new Set(b.groups.map(g=>g.id));
  for(const g of b.groups)check(str(g.name)&&color(g.color),'Invalid legend group');
  for(const n of b.nodes){
   const key=entityKey(n.ref);check(n.ref.campaignId===campaignId&&resolveEntity(registry,n.ref)&&!keys.has(key),'Invalid or duplicate board entity');keys.add(key);
   check(number(n.x,0,LIMIT-CARD.width)&&number(n.y,0,LIMIT-CARD.height)&&typeof n.notes==='string'&&n.notes.length<=8000&&(n.groupId===null||groups.has(n.groupId)),'Invalid node');
  }
  for(const e of b.edges){
   check(nodeIds.has(e.from)&&nodeIds.has(e.to)&&e.from!==e.to&&str(e.label)&&typeof e.description==='string'&&e.description.length<=8000&&['directed','bidirectional'].includes(e.direction),'Invalid edge');
   check(e.relationId===null||str(e.relationId,4096),'Invalid central relation reference');
   check(e.ruleId===null||rules.some(r=>r.id===e.ruleId),'Unknown narrative rule');
  }
 }
 return clone(doc);
}
export function addNode(board,ref,id,x,y){
 const b=clone(board);check(!b.nodes.some(n=>entityKey(n.ref)===entityKey(ref)),'Entity already on board');check(b.nodes.length<500,'Board node limit');
 b.nodes.push({id,ref:clone(ref),...freePosition(b.nodes,x,y),groupId:null,notes:''});return b;
}
export function moveNode(board,id,x,y){
 const b=clone(board),n=b.nodes.find(n=>n.id===id);check(n,'Unknown node');
 Object.assign(n,freePosition(b.nodes,x,y,id));return b;
}
export function removeNode(board,id){
 const b=clone(board);b.nodes=b.nodes.filter(n=>n.id!==id);b.edges=b.edges.filter(e=>e.from!==id&&e.to!==id);return b;
}
export function arrange(board){
 const b=clone(board),cols=Math.max(1,Math.ceil(Math.sqrt(b.nodes.length)));
 b.nodes.forEach((n,i)=>{n.x=40+i%cols*(CARD.width+CARD.gap);n.y=40+Math.floor(i/cols)*(CARD.height+CARD.gap);});return b;
}
export function addEdge(board,edge){
 const b=clone(board);check(!b.edges.some(e=>e.id===edge.id),'Duplicate edge ID');
 check(b.nodes.some(n=>n.id===edge.from)&&b.nodes.some(n=>n.id===edge.to)&&edge.from!==edge.to,'Invalid endpoints');
 b.edges.push(clone(edge));return b;
}
export function centralRelation(board,edge,registry,id){
 const from=board.nodes.find(n=>n.id===edge.from),to=board.nodes.find(n=>n.id===edge.to);check(from&&to,'Unknown endpoints');
 return validateRelation(registry,{id,from:from.ref,to:to.ref,type:edge.label,description:edge.description,direction:edge.direction,visibility:'dm'});
}
export function importRelations(board,relations,idFactory){
 let b=clone(board);const map=new Map(b.nodes.map(n=>[entityKey(n.ref),n.id]));
 for(const r of relations){
  const from=map.get(entityKey(r.from)),to=map.get(entityKey(r.to));
  if(!from||!to||from===to||b.edges.some(e=>e.relationId===r.id))continue;
  b=addEdge(b,{id:idFactory(r),from,to,label:r.type,description:r.description,direction:r.direction,relationId:r.id,ruleId:null});
 }
 return b;
}
export function removeGroup(board,id){const b=clone(board);b.groups=b.groups.filter(g=>g.id!==id);for(const n of b.nodes)if(n.groupId===id)n.groupId=null;return b;}
export function extent(board){return {width:Math.max(1600,...board.nodes.map(n=>n.x+CARD.width+200)),height:Math.max(1100,...board.nodes.map(n=>n.y+CARD.height+200))};}
