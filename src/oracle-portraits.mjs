import {DECKS,cardArt,randomIndex,TYPES} from './oracle-model.mjs?v=portrait-10';
const pairs=[
 [[0,1,5,8,16],[1,2,6,3,7]],
 [[2,14,4,0,13],[3,11,2,5,9]],
 [[4,15,1,12,7],[5,16,6,0,8]],
 [[6,11,6,3,10],[7,12,10,7,16]],
 [[8,8,16,15,6],[9,1,4,17,14]],
 [[10,13,1,14,17],[11,5,11,10,8]],
 [[12,14,0,17,15],[13,2,9,13,5]],
 [[14,3,7,10,12],[15,11,5,0,17]],
 [[16,9,2,16,13],[17,1,4,14,12]]
];
export const PORTRAITS=pairs.flatMap((rows,sheet)=>rows.flatMap(([lineage,...roles],row)=>roles.map((vocation,col)=>({
 id:'portrait-'+(sheet+1)+'-'+(row*4+col+1),file:'oracle-portraits-'+String(sheet+1).padStart(2,'0')+'.webp',index:row*4+col,lineageId:String(lineage),vocationId:String(vocation),
 lineage:DECKS.lineage.cards.find(c=>c.id===String(lineage)).title,vocation:DECKS.vocation.cards.find(c=>c.id===String(vocation)).title
}))));
export const portraitById=id=>PORTRAITS.find(p=>p.id===id);
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
function cardHint(draft,deck){
 const c=draft.cards?.find(c=>c.deck===deck);
 return c&&DECKS[deck].cards.find(x=>x.id===String(c.cardId)||normalize(x.title)===normalize(c.title))?.id;
}
export function portraitHints(draft){
 let vocationId=cardHint(draft,'vocation');
 if(vocationId==null&&draft.character?.className)vocationId=DECKS.vocation.cards.find(c=>normalize(c.title)===normalize(draft.character.className))?.id;
 return {lineageId:cardHint(draft,'lineage'),vocationId};
}
export function portraitScore(p,h){return (h.lineageId!=null&&h.lineageId===p.lineageId?2:0)+(h.vocationId!=null&&h.vocationId===p.vocationId?1:0);}
export function portraitMatch(p,h){return ['Sin coincidencia','Coincide oficio','Coincide linaje','Coinciden ambos'][portraitScore(p,h)];}
export function portraitChoice(entry,auto=false,context=''){return {kind:'catalog',catalogId:entry.id,lineageId:entry.lineageId,vocationId:entry.vocationId,auto,context};}
const themes={encounter:['actor','site','situation'],mission:['situation','faction','goal'],story:['past','origin','theme'],location:['site','environment'],organisation:['faction','culture'],relic:['object','power'],oracle:['theme','action'],free:[]};
export function portraitContext(draft){
 const h=portraitHints(draft);return JSON.stringify([draft.type,h.lineageId,h.vocationId,draft.cards?.filter(c=>(themes[draft.type]||[]).includes(c.deck)).map(c=>[c.deck,c.cardId])]);
}
export function choosePortrait(draft,previous=null,rng=randomIndex){
 const h=portraitHints(draft),context=portraitContext(draft);
 if(draft.type!=='npc'&&h.lineageId==null&&h.vocationId==null){
  const pool=(themes[draft.type]||[]).flatMap(d=>draft.cards.filter(c=>c.deck===d&&cardArt(c.deck,c.cardId)));
  const c=pool.find(c=>c.deck!==previous?.deck||c.cardId!==previous?.cardId);
  if(c)return {kind:'oracleArt',deck:c.deck,cardId:c.cardId,auto:true,context};
 }
 const available=PORTRAITS.filter(p=>p.id!==previous?.catalogId);
 const best=Math.max(...available.map(p=>portraitScore(p,h)));
 const candidates=available.filter(p=>portraitScore(p,h)===best);
 return portraitChoice(candidates[rng(candidates.length)],true,context);
}
export function makePortraitSprite(host,entry){
 const sprite=document.createElement('span');sprite.className='oracle-portrait-sprite';sprite.style.backgroundImage='url("'+new URL('../assets/'+entry.file,import.meta.url).href+'")';sprite.style.backgroundPosition=((entry.index%4)*100/3)+'% '+(Math.floor(entry.index/4)*100)+'%';sprite.setAttribute('role','img');sprite.setAttribute('aria-label',entry.lineage+' · '+entry.vocation);host.append(sprite);return sprite;
}
export function attachPortraitGallery(dialog,{getDraft,onSelect}){
 const $=id=>dialog.querySelector('#'+id),lineage=$('portraitLineage'),vocation=$('portraitVocation'),grid=$('portraitGalleryGrid'),count=$('portraitGalleryCount');
 for(const [select,deck] of [[lineage,'lineage'],[vocation,'vocation']])for(const c of DECKS[deck].cards)select.add(new Option(c.title,c.id));
 const render=()=>{
  const draft=getDraft(),h=portraitHints(draft),filtered=PORTRAITS.filter(p=>(lineage.value===''||p.lineageId===lineage.value)&&(vocation.value===''||p.vocationId===vocation.value)).sort((a,b)=>portraitScore(b,h)-portraitScore(a,h));
  grid.replaceChildren();count.textContent=filtered.length+(filtered.length===1?' retrato':' retratos');
  for(const p of filtered){const b=document.createElement('button');b.type='button';b.className='oracle-portrait-option';b.setAttribute('aria-pressed',String(draft.portrait?.catalogId===p.id));const art=document.createElement('span');art.className='oracle-portrait-thumbnail';makePortraitSprite(art,p);const name=document.createElement('strong');name.textContent=p.lineage;const tag=document.createElement('small');tag.textContent=p.vocation;const match=document.createElement('small');match.className='oracle-portrait-match';match.textContent=portraitMatch(p,h);match.hidden=!portraitScore(p,h);b.append(art,name,tag,match);b.onclick=()=>{onSelect(portraitChoice(p,false));dialog.close();};grid.append(b);}
  if(!filtered.length){const empty=document.createElement('p');empty.className='oracle-portrait-empty';empty.textContent='No hay retratos con esta combinación. Cambia uno de los filtros.';grid.append(empty);}
 };
 lineage.onchange=vocation.onchange=render;$('closePortraitGallery').onclick=()=>dialog.close();
 return ()=>{lineage.value=vocation.value='';render();dialog.showModal();};
}
export function renderFinalCard(host,draft,{paintArt,crLabel,artKey}){
 const node=(tag,cls,content)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(content!=null)e.textContent=content;return e;};
 const p=draft.character,inside=node('div','oracle-final-inside'),retained=artKey!==undefined&&host._portraitKey===artKey&&host.querySelector('.oracle-final-art'),art=retained||node('div','oracle-final-art'),copy=node('div','oracle-final-copy');
 inside.append(art);copy.append(node('h3','oracle-final-name',draft.name||'Sin nombre'));
 const ribbon=node('div','oracle-final-label');ribbon.append(node('span',null,TYPES[draft.type]?.label||'Encuentro'));copy.append(ribbon);
 if(p){copy.append(node('div','oracle-final-subtitle','Nivel '+p.level+' · '+p.className));const stats=node('div','oracle-final-stats');for(const [label,value] of [['PG',p.hp],['CA',p.ac],['VD',crLabel(p.cr)],['XP',p.xp]]){const cell=node('span',null,label);cell.append(node('b',null,String(value)));stats.append(cell);}copy.append(stats);}
 copy.append(node('div','oracle-final-body',draft.story||'Escribe aquí la historia del encuentro.'));
 if(p){const signed=n=>Number(n)>=0?'+'+n:String(n);const attack=node('div','oracle-final-attack');attack.append(node('b',null,p.attackName||'Ataque'),node('span',null,'Acierto '+signed(p.hitBonus)+' · Daño '+p.damageDice+' '+signed(p.damageBonus)));copy.append(attack);}
 copy.append(node('span','oracle-final-seal','✦'));inside.append(copy);
 for(const side of ['tl','tr','bl','br']){const corner=node('i','oracle-final-corner '+side);corner.setAttribute('aria-hidden','true');inside.append(corner);}
 host.replaceChildren(inside);host._portraitKey=artKey;if(!retained)paintArt(art);
}
