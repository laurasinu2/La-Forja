import {DECKS,TYPES,deckArt,cardArt,emptyDraft,nextGuidedDeck,tableFan,pickFanCard,fillSpread} from '../src/oracle-model.mjs?v=expansion-1';
import {scatter,renderFanButtons,orderedReferenceCards,renderFinalReference} from '../src/oracle-interaction.mjs?v=9b';
const $=id=>document.getElementById(id);
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
let draft=emptyDraft('encounter');
function styleDeck(node,deck,id){
 const art=deckArt(deck),visual=cardArt(deck,id)||art;node.style.setProperty('--suit',art.color);node.style.setProperty('--deck-tone',art.back);
 if(visual.file)node.style.setProperty('--art-image','url("'+new URL('../assets/'+visual.file,import.meta.url).href+'")');
 node.style.setProperty('--art-x',visual.x+'%');node.style.setProperty('--art-y',visual.y+'%');
}
function cardBack(){const b=el('span','oracle-back'),f=el('span','oracle-back-frame');f.append(el('span','oracle-back-moon','☾'),el('span','oracle-back-star','✦'),el('span','oracle-back-moon','☽'));b.append(f);return b;}
function cardIllustration(){const art=el('span','oracle-card-picture');art.append(el('span','oracle-card-illustration'));return art;}
function draw(){
 const deck=nextGuidedDeck(draft),host=$('oracleFan');host.replaceChildren();host.dataset.complete=String(!deck);
 $('testProgress').textContent=draft.cards.length+' de 10 cartas';
 const target=$('testCards');target.replaceChildren();
 for(const d of TYPES.encounter.slots){const c=draft.cards.find(x=>x.deck===d),slot=el('div','oracle-slot');styleDeck(slot,d,c?.cardId);slot.dataset.active=String(d===deck);slot.append(el('span','oracle-slot-label',DECKS[d].label));if(c){const face=el('div','oracle-card-face');face.append(cardIllustration(),el('strong','oracle-card-title',c.title),el('span','oracle-card-meaning',c.meaning));const card=el('article','oracle-card');card.dataset.cardId=c.id;card.append(face);slot.append(card);}else{const b=el('button','oracle-slot-back');b.disabled=true;b.append(el('span','oracle-slot-mark','✧'));slot.append(b);}target.append(slot);}
 scatter(target,draft,TYPES.encounter.slots,{styleDeck,cardIllustration,cardBack,deckLabel:d=>DECKS[d].label});
 if(deck)renderFanButtons(host,tableFan(draft,deck),deck,{label:DECKS[deck].label,styleDeck,cardBack,onChoose:(id,b,expected)=>{if(expected!==nextGuidedDeck(draft))return;draft=pickFanCard(draft,deck,id);draw();}});
}
$('fillTest').onclick=()=>{draft=fillSpread(draft);draw()};
$('resetTest').onclick=()=>{draft=emptyDraft('encounter');draw()};
$('showTest').onclick=()=>{renderFinalReference($('finalSpreadCards'),$('finalSpreadDetail'),$('finalSpreadCount'),orderedReferenceCards(draft.cards,TYPES.encounter.slots),{styleDeck,cardIllustration,deckLabel:deck=>DECKS[deck].label,showMeaning:true});const source=draft.cards[0];const art=$('testPreviewArt');art.replaceChildren();if(source){styleDeck(art,source.deck,source.cardId);art.append(cardIllustration());}$('characterDialog').showModal();};
$('closeTest').onclick=()=>$('characterDialog').close();
$('finalStory').oninput=e=>$('testStory').textContent=e.target.value||'Escribe aquí la historia del encuentro.';
$('testName').oninput=e=>$('testPreviewName').textContent=e.target.value||'Sin nombre';
draw();
