/* Rendering-only helpers. No database or campaign access. */
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};

export function renderFanButtons(host,ids,deck,options){
 host.style.setProperty('--fan-count',String(ids.length));
 const {label,styleDeck,cardBack,onChoose,disabled=false}=options;
 for(const [i,id] of ids.entries()){
  const b=make('button',undefined,'oracle-fan-card');b.type='button';
  b.title='Elegir carta '+(i+1)+' de '+label;b.setAttribute('aria-label',b.title);
  b.dataset.fanCard=id;b.disabled=disabled;
  styleDeck(b,deck);
  b.style.setProperty('--x',ids.length===1?'50%':(9+82*i/(ids.length-1))+'%');
  const offset=ids.length===1?0:(i-(ids.length-1)/2)/((ids.length-1)/2);
  b.style.setProperty('--turn',offset*18+'deg');b.style.setProperty('--arc',Math.abs(offset)**1.9*26+'px');b.style.setProperty('--i',String(i));
  // The actual button never changes position or stacking order on hover.
  // Its decorative child is the only layer allowed to move.
  b.append(cardBack());b.addEventListener('click',()=>onChoose(id,b,deck));host.append(b);
 }
}

export function orderedReferenceCards(cards,slots=[]){
 return slots.length?[...slots.flatMap(deck=>cards.filter(c=>c.deck===deck)),...cards.filter(c=>!slots.includes(c.deck))]:[...cards];
}

export function renderFinalReference(host,detail,count,ordered,{styleDeck,cardIllustration,deckLabel,showMeaning=false}){
 host.replaceChildren();detail.replaceChildren();count.textContent=ordered.length+' '+(ordered.length===1?'carta':'cartas');
 host.dataset.dense=String(ordered.length>8);
 if(!ordered.length){host.append(make('p','Todavía no has robado cartas.','oracle-reference-empty'));detail.hidden=true;return;}
 detail.hidden=false;
 const buttons=[];
 function inspect(c,b){
  for(const other of buttons)other.setAttribute('aria-pressed',String(other===b));
  detail.replaceChildren();styleDeck(detail,c.deck,c.cardId);
  const title=make('strong',(c.context||deckLabel(c.deck))+' · '+c.title);
  const meaning=make('p',c.meaning||'','oracle-reference-meaning');
  detail.append(title,meaning);
  if(typeof c.interpretation==='string'&&c.interpretation.trim())detail.append(make('p',c.interpretation,'oracle-reference-interpretation'));
 }
 host.style.setProperty('--reference-count',String(Math.min(10,Math.max(1,ordered.length))));
 for(const c of ordered){
  const b=make('button',undefined,'oracle-reference-tile');b.type='button';
  b.dataset.referenceCard=c.id;b.setAttribute('aria-label','Consultar '+(c.context||deckLabel(c.deck))+': '+c.title);
  b.setAttribute('aria-pressed','false');styleDeck(b,c.deck,c.cardId);
  const art=make('span',undefined,'oracle-reference-tile-art');art.append(cardIllustration());
  b.append(make('small',c.context||deckLabel(c.deck),'oracle-reference-context'),art,make('strong',c.title,'oracle-reference-title'));
  if(showMeaning)b.append(make('span',c.meaning||'','oracle-reference-excerpt'));
  b.addEventListener('click',()=>inspect(c,b));buttons.push(b);host.append(b);
 }
 inspect(ordered[0],buttons[0]);
}

// Keep placements between redraws. The review hand never moves the dealt cards.
export function inscribe(face,title){
 const band=make('span',title,'gilt-name south');
 band.setAttribute('aria-hidden','true');face.append(band);
}
const positions=new WeakMap();
export function scatter(host,draft,slots,options){
 const table=host.closest('.oracle-table');
 let state=positions.get(host);
 if(!state){
  const view=make('button','Ver cartas','review-trigger'),dialog=make('dialog',undefined,'review-hand');
  view.type='button';table.querySelector('.oracle-actions').prepend(view);
  const close=make('button','Volver a la mesa'),prev=make('button','‹ Anterior'),next=make('button','Siguiente ›'),count=make('span'),row=make('div',undefined,'review-row'),detail=make('div',undefined,'review-detail'),bar=make('div',undefined,'review-bar'),actions=make('div',undefined,'review-actions');
  dialog.setAttribute('aria-label','Cartas por categoría');bar.append(prev,count,next,close);dialog.append(bar,row,detail,actions);document.body.append(dialog);
  state={poses:new Map(),dialog,view,page:0};positions.set(host,state);
  close.onclick=()=>dialog.close();dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
  state.draw=()=>{
   const all=state.ordered,size=Math.min(10,Math.max(1,Math.floor(innerWidth/132)));
   state.page=Math.max(0,Math.min(state.page,Math.ceil(all.length/size)-1));
   const start=state.page*size,set=all.slice(start,start+size);
   renderFinalReference(row,detail,count,set,options);
   count.textContent=(start+1)+'–'+(start+set.length)+' de '+all.length;
   prev.hidden=next.hidden=all.length<=size;prev.disabled=!start;next.disabled=start+size>=all.length;
   const controls=c=>{
    actions.replaceChildren();
    detail.classList.toggle('has-long-text',!!c.interpretation?.trim()||[...row.children].some(b=>b.dataset.referenceCard===String(c.id)&&b.lastElementChild.scrollHeight>b.lastElementChild.clientHeight+1));
    const card=[...host.querySelectorAll('.oracle-card')].find(x=>x.dataset.cardId===String(c.id));
    for(const [i,source] of [...(card?.querySelectorAll('.oracle-card-buttons button')||[])].entries()){
     const b=make('button',['⟳ Repetir',c.locked?'◇ Desbloquear':'◆ Fijar','× Retirar'][i]);b.disabled=source.disabled;
     b.onclick=()=>{dialog.close();source.click()};actions.append(b);
    }
   };
   [...row.children].forEach((b,i)=>{
    const t=(i-(set.length-1)/2)/Math.max(1,(set.length-1)/2);
    b.style.setProperty('--tilt',t*8+'deg');b.style.setProperty('--rise',t*t*4.6+'vw');
    const note=make('span',set[i].meaning,'gilt-meaning');
    b.append(note);
    b.addEventListener('click',()=>controls(set[i]));
   });
   if(set.length){controls(set[0]);requestAnimationFrame(()=>{if(dialog.open&&row.firstElementChild?.getAttribute('aria-pressed')==='true')controls(set[0])})}
  };
  prev.onclick=()=>{state.page--;state.draw()};next.onclick=()=>{state.page++;state.draw()};
  view.onclick=()=>{state.page=0;state.draw();dialog.showModal()};
  window.addEventListener('resize',()=>{if(dialog.open)state.draw()});
  const stack=make('div',undefined,'spent-deck');stack.append(options.cardBack());table.querySelector('#oracleFan').after(stack);
 }
 state.ordered=orderedReferenceCards(draft.cards,slots.length?slots:[...new Set(draft.cards.map(c=>c.deck))]);state.view.disabled=!draft.cards.length;
 const live=new Set(draft.cards.map(c=>c.id));
 for(const id of state.poses.keys())if(!live.has(id))state.poses.delete(id);
 const dealt=[...host.children].filter(n=>n.querySelector('.oracle-card'));
 for(const [i,node] of dealt.entries()){
  const card=node.querySelector('.oracle-card'),id=card.dataset.cardId||state.ordered[i]?.id;
  inscribe(card.querySelector(".oracle-card-face"),card.querySelector(".oracle-card-title").textContent);
  let pose=state.poses.get(id);
  if(!pose){
   let best=-1;
   for(let j=0;j<90;j++){
    const x=12+76*Math.random(),y=35+30*Math.random();
    const score=Math.min(...[...state.poses.values()].map(p=>Math.hypot((x-p.x)/12,(y-p.y)/45)));
    if(score>best){best=score;pose={x,y,angle:Math.random()*54-27}}
    if(score>1.04)break;
   }
   state.poses.set(id,pose);
  }
  node.style.left=pose.x+'%';node.style.top=pose.y+'%';node.style.setProperty('--lay',pose.angle+'deg');
  node.style.zIndex=String(1+draft.cards.findIndex(c=>c.id===id));
 }
}
