import {createMediaURLCache,loadPortraitImage,paintFinalPortrait,portraitRenderKey} from '../src/oracle-portrait-render.mjs?v=11';
import {openForjaDB,readCandidateMedia} from '../src/forja-db.mjs';
import {choosePortrait,portraitById,makePortraitSprite,renderFinalCard,attachPortraitGallery} from '../src/oracle-portraits.mjs?v=11';
import {DECKS,TYPES,deckArt,cardArt,emptyDraft,nextGuidedDeck,tableFan,pickFanCard,fillSpread} from '../src/oracle-model.mjs?v=portrait-10';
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
let previewDraft,missingAsset='';
const testDB=await openForjaDB('forja-db-candidate-oracle-portrait-fixture-only-v1');
const cache=createMediaURLCache(id=>readCandidateMedia(testDB,id));
const demoPortrait=()=>choosePortrait({type:'npc',cards:[{deck:'lineage',cardId:'1'},{deck:'vocation',cardId:'2'}]});
let demoData;
async function setupMedia(){
 const p=portraitById(demoPortrait().catalogId),img=await loadPortraitImage(new URL('../assets/'+p.file,import.meta.url).href),canvas=document.createElement('canvas'),w=img.naturalWidth/4,h=img.naturalHeight/2;
 canvas.width=w;canvas.height=h;canvas.getContext('2d').drawImage(img,p.index%4*w,Math.floor(p.index/4)*h,w,h,0,0,w,h);
 demoData=canvas.toDataURL('image/webp');
 const blob=await (await fetch(demoData)).blob();
 await new Promise((resolve,reject)=>{const tx=testDB.transaction('media','readwrite');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.objectStore('media').put({id:'valid-test-portrait',blob});tx.objectStore('media').put({id:'broken-test-portrait',blob:new Blob(['not an image'],{type:'image/webp'})});});
}
await setupMedia();
function preview(force=false){
 const p=portraitById(previewDraft.portrait?.catalogId),host=$('testFinalCard');if(force)delete host._portraitKey;
 renderFinalCard(host,previewDraft,{crLabel:String,artKey:portraitRenderKey(previewDraft)+'|'+missingAsset,paintArt:art=>paintFinalPortrait(art,previewDraft,{getMediaURL:id=>cache.get(id),forgetMedia:id=>cache.forget(id),resolveAsset:file=>file===missingAsset?'data:image/webp;base64,invalid':new URL('../assets/'+file,import.meta.url).href,onState:state=>{$('testPortraitStatus').textContent=state.kind+' · '+state.text;$('testRepair').hidden=!state.choice;$('testRepair').onclick=state.choice?()=>{missingAsset='';previewDraft.portrait=state.choice;preview(true);}:null;}})});
 $('testTags').textContent=p?p.lineage+' · '+p.vocation:previewDraft.portrait?.kind||'';
}
$('showTest').onclick=()=>{renderFinalReference($('finalSpreadCards'),$('finalSpreadDetail'),$('finalSpreadCount'),orderedReferenceCards(draft.cards,TYPES.encounter.slots),{styleDeck,cardIllustration,deckLabel:deck=>DECKS[deck].label,showMeaning:true});previewDraft={type:'npc',cards:[{deck:'lineage',cardId:'1'},{deck:'vocation',cardId:'2'}],name:$('testName').value,story:$('finalStory').value,character:{level:2,className:'Pícaro',hp:24,ac:12,cr:'1/2',xp:100,attackName:'Estocada precisa',hitBonus:4,damageDice:'1d4',damageBonus:3}};previewDraft.portrait=demoPortrait();missingAsset='';$('testPortraitSource').value='catalog';preview(true);$('characterDialog').showModal();};
$('closeTest').onclick=()=>$('characterDialog').close();
$('finalStory').oninput=e=>{previewDraft.story=e.target.value;preview();};
$('testName').oninput=e=>{previewDraft.name=e.target.value;preview();};
$('testAnother').onclick=()=>{missingAsset='';previewDraft.portrait=choosePortrait(previewDraft,previewDraft.portrait);preview(true);};
$('testGallery').onclick=attachPortraitGallery($('portraitDialog'),{getDraft:()=>previewDraft,onSelect:p=>{missingAsset='';previewDraft.portrait=p;preview(true);}});
$('testPortraitSource').onchange=e=>{
 const mode=e.target.value,p=demoPortrait();missingAsset='';
 if(mode==='saved')previewDraft.portrait={kind:'existing',imageId:'valid-test-portrait',catalogId:p.catalogId};
 else if(mode==='missing')previewDraft.portrait={kind:'existing',imageId:'absent-test-portrait',catalogId:p.catalogId};
 else if(mode==='corrupt')previewDraft.portrait={kind:'existing',imageId:'broken-test-portrait'};
 else if(mode==='upload')previewDraft.portrait={kind:'upload',data:demoData};
 else {previewDraft.portrait=p;if(mode==='offline')missingAsset=portraitById(p.catalogId).file;}
 preview(true);
};
draw();
