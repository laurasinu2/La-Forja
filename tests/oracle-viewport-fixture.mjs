// Isolated viewport fixture: real presentation and draw helpers, no campaign or storage.
import {DECKS,TYPES,deckArt,cardArt,emptyDraft,nextGuidedDeck,tableFan,pickFanCard,fillSpread,rerollSpread} from '../src/oracle-model.mjs?v=portrait-10';
import {scatter,renderFanButtons,renderFinalReference,orderedReferenceCards} from '../src/oracle-interaction.mjs?v=9b';
const $=id=>document.getElementById(id);
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
let draft=fillSpread(emptyDraft('npc')),fan=[],activeDeck=Object.keys(DECKS)[0];
$('oracleStatus').textContent='Prueba aislada · Sin campaña';
function styleDeck(node,deck,id){
 const art=deckArt(deck),visual=cardArt(deck,id)||art;node.style.setProperty('--suit',art.color);node.style.setProperty('--deck-tone',art.back);
 if(visual.file)node.style.setProperty('--art-image','url("'+new URL('../assets/'+visual.file,import.meta.url).href+'")');
 node.style.setProperty('--art-x',visual.x+'%');node.style.setProperty('--art-y',visual.y+'%');
}
function cardBack(){const b=el('span','oracle-back'),f=el('span','oracle-back-frame');f.append(el('span','oracle-back-moon','☾'),el('span','oracle-back-star','✦'),el('span','oracle-back-moon','☽'));b.append(f);return b;}
function cardIllustration(){const art=el('span','oracle-card-picture');art.append(el('span','oracle-card-illustration'));return art;}
const current=()=>draft.type==='free'?activeDeck:nextGuidedDeck(draft);
function draw(){
 const t=TYPES[draft.type],guided=draft.type!=='free',deck=current(),host=$('oracleFan');host.replaceChildren();host.dataset.complete=String(!deck);
 $('deckCount').textContent=draft.cards.length+(guided?' de '+t.slots.length:'')+' cartas';$('spreadProgress').max=t.slots.length||1;$('spreadProgress').value=draft.cards.length;
 $('questionRow').hidden=draft.type!=='oracle';$('freeDeckBar').hidden=guided;$('deckName').textContent=deck?DECKS[deck].label:'Tirada completa';
 $('drawCard').hidden=!deck;$('dealSpread').hidden=!guided||!deck;$('finishSpread').hidden=!(draft.cards.length&&(!guided||!deck));
 $('rerollSpread').disabled=!draft.cards.length;$('resetSpread').disabled=!draft.cards.length;
 const target=$('oracleCards');target.replaceChildren();target.dataset.dense=String(draft.cards.length>14);target.dataset.free=String(!guided);
 for(const c of draft.cards){const slot=el('div','oracle-slot');styleDeck(slot,c.deck,c.cardId);const face=el('button','oracle-card-face');face.append(cardIllustration(),el('strong','oracle-card-title',c.title),el('span','oracle-card-meaning',c.meaning));face.onclick=()=>setNotebook(true);const card=el('article','oracle-card');card.dataset.cardId=c.id;card.append(face);slot.append(card);target.append(slot);}
 scatter(target,draft,t.slots,{styleDeck,cardIllustration,cardBack,deckLabel:d=>DECKS[d].label});
 fan=deck?tableFan(draft,deck):[];if(deck)renderFanButtons(host,fan,deck,{label:DECKS[deck].label,styleDeck,cardBack,onChoose:(id,b,expected)=>{if(expected!==current())return;draft=pickFanCard(draft,deck,id);draw();}});
 $('shuffleDeck').disabled=fan.length<2;
 for(const b of $('createTabs').children)b.setAttribute('aria-pressed',String(b.dataset.type===draft.type));
 $('oracleResults').replaceChildren();for(const c of draft.cards){const d=el('details','oracle-result');d.open=true;d.append(el('summary','',c.context+' · '+c.title),el('p','',c.meaning));$('oracleResults').append(d);}
 $('resultCount').textContent=draft.cards.length+' cartas';
}
for(const [id,t] of Object.entries(TYPES)){const b=el('button','',t.icon+' '+t.label);b.dataset.type=id;b.onclick=()=>{draft=emptyDraft(id);draw()};$('createTabs').append(b);}
for(const [id,d] of Object.entries(DECKS)){const opt=el('option','',d.label);opt.value=id;$('deckSelect').append(opt);}
$('deckSelect').onchange=e=>{activeDeck=e.target.value;draw()};
$('drawCard').onclick=()=>$('oracleFan').querySelector('button')?.click();$('dealSpread').onclick=()=>{draft=fillSpread(draft);draw()};
$('resetSpread').onclick=()=>{draft=emptyDraft(draft.type);draw()};$('rerollSpread').onclick=()=>{draft=rerollSpread(draft);draw()};$('shuffleDeck').onclick=draw;
function setNotebook(open){$('oracleNotebook').hidden=!open;$('oracleWorkspace').dataset.notebook=String(open);$('toggleNotebook').setAttribute('aria-expanded',String(open))}
$('toggleNotebook').onclick=()=>setNotebook($('oracleNotebook').hidden);$('closeNotebook').onclick=()=>setNotebook(false);
$('finishSpread').onclick=()=>{renderFinalReference($('finalSpreadCards'),$('finalSpreadDetail'),$('finalSpreadCount'),orderedReferenceCards(draft.cards,TYPES[draft.type].slots),{styleDeck,cardIllustration,deckLabel:d=>DECKS[d].label,showMeaning:true});$('characterDialog').showModal()};
$('closeCharacter').onclick=()=>$('characterDialog').close();
$('libraryTab').onclick=()=>{$('libraryView').hidden=false;$('tableView').hidden=true};$('tableTab').onclick=()=>{$('libraryView').hidden=true;$('tableView').hidden=false};
draw();
