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

export function renderFinalReference(host,detail,count,ordered,{styleDeck,cardIllustration,deckLabel}){
 host.replaceChildren();detail.replaceChildren();count.textContent=ordered.length+' '+(ordered.length===1?'carta':'cartas');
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
  b.addEventListener('click',()=>inspect(c,b));buttons.push(b);host.append(b);
 }
 inspect(ordered[0],buttons[0]);
}
