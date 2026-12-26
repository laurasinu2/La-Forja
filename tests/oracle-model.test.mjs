import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {DECKS,DECK_ART,deckArt,cardArt,TYPES,emptyDraft,nextGuidedDeck,fanCandidates,shuffledFan,tableFan,pickFanCard,drawCard,addCard,fillSpread,rerollCard,rerollSpread,resetSpread,randomIndex,generateName,encounterMeta,fromEntry} from '../src/oracle-model.mjs';
import {sourceNodes,flattenNodes,encodeRef} from '../src/atlas-pickers.mjs';
test('every guided type has original prompts and a valid spread',()=>{
 for(const [type,t] of Object.entries(TYPES)){const d=fillSpread(emptyDraft(type));assert.equal(d.cards.length,t.slots.length);assert.equal(new Set(d.cards.map(x=>x.deck)).size,t.slots.length);for(const c of d.cards){assert.ok(c.title&&c.meaning);}}
 for(const d of Object.values(DECKS))assert.ok(d.cards.length>=8);
});
test('unbiased index rejects out-of-range values before modulus',()=>{let calls=0;assert.equal(randomIndex(3,{getRandomValues(a){a[0]=calls++===0?0xffffffff:5;}}),2);assert.equal(calls,2);});
test('draws without replacement; exhausted decks refuse extra cards',()=>{let d=emptyDraft('free');for(let i=0;i<DECKS.answer.cards.length;i++)d=addCard(d,'answer',()=>0);assert.equal(new Set(d.cards.map(c=>c.cardId)).size,DECKS.answer.cards.length);assert.throws(()=>addCard(d,'answer'));});
test('locked cards persist and reroll excludes immediate previous card',()=>{let d=fillSpread(emptyDraft('npc'),()=>0);d.cards[0].locked=true;const next=rerollSpread(d,()=>0);assert.deepEqual(next.cards[0],d.cards[0]);assert.notEqual(next.cards[1].cardId,d.cards[1].cardId);assert.equal(rerollCard(d,d.cards[0].id),d);});
test('reset does not repeat the preceding spread with deterministic mock RNG',()=>{const d=fillSpread(emptyDraft('npc'),()=>0);const next=fillSpread(resetSpread(d),()=>0);assert.ok(next.cards.every((x,i)=>x.cardId!==d.cards[i].cardId));});
test('name generation avoids immediately previous name',()=>{const first=generateName('infernal','',()=>0);assert.notEqual(generateName('infernal',first,()=>0),first);});
test('canonical entry round trip and Atlas encounter group',()=>{const draft=fillSpread({...emptyDraft('npc'),name:'Vael',story:'Historia'});draft.cards[0].interpretation='Interpretación';const entry={id:'e',name:draft.name,type:'things',descriptionMarkdown:draft.story,oracleEncounter:encounterMeta(draft)};assert.equal(fromEntry(entry).cards[0].interpretation,'Interpretación');assert.equal(fromEntry(entry).story,'Historia');const nodes=sourceNodes({entries:[entry]});const leaf=flattenNodes(nodes).find(x=>x.value===encodeRef('entry','e'));assert.equal(leaf.path,'Encuentros');assert.equal(leaf.label,'Vael');});
test('canonical encounter passes the existing database append validator and record roundtrip',async()=>{
 const {blankCampaign,newCampaignProfile}=await import('../src/campaign-management.mjs');
 const {splitProfile,joinProfile,validateGeneratedAppend}=await import('../src/forja-db.mjs');
 const {planManualFicha}=await import('../src/ficha-authoring.mjs');
 const {buildRegistry,entityKey}=await import('../src/entities.mjs');
 const profile=newCampaignProfile(blankCampaign('c','s','Test','2026-12-25T00:00:00Z'));
 const before=splitProfile(profile),planned=planManualFicha(profile,'c',{kind:'entries',id:'e',name:'Encuentro',type:'things',subtype:'story'},'2026-12-25T00:00:00Z');
 const e=planned.profile.campaigns[0].entries.find(e=>e.id==='e');e.descriptionMarkdown='Historia';e.descriptionHtml='<p>Historia</p>';e.oracleEncounter=encounterMeta(fillSpread(emptyDraft('encounter')));
 const after=splitProfile(planned.profile);const added=validateGeneratedAppend(before.campaigns[0],before.records,after.campaigns[0],after.records,[planned.ref],'manualFicha');assert.equal(added.length,1);assert.equal(added[0].value.oracleEncounter.cards.length,TYPES.encounter.slots.length);assert.deepEqual(joinProfile(after),planned.profile);assert.equal(buildRegistry(planned.profile).get(entityKey(planned.ref)).data.oracleEncounter.type,'encounter');
});

test('guided fan advances automatically through every category and completes',()=>{
 let d=emptyDraft('npc');for(const deck of TYPES.npc.slots){assert.equal(nextGuidedDeck(d),deck);const fan=shuffledFan(d,deck,()=>0);assert.equal(new Set(fan).size,fan.length);d=pickFanCard(d,deck,fan[0]);}
 assert.equal(nextGuidedDeck(d),null);assert.equal(d.cards.length,TYPES.npc.slots.length);
});
test('restoring an existing spread resumes at the first missing category; removed card reopens it',()=>{
 let d=emptyDraft('npc');const deck=nextGuidedDeck(d);d=pickFanCard(d,deck,fanCandidates(d,deck)[0]);const restored=JSON.parse(JSON.stringify(d));assert.equal(nextGuidedDeck(restored),TYPES.npc.slots[1]);
 assert.throws(()=>pickFanCard(restored,deck,fanCandidates(restored,deck)[0]));
 restored.cards=[];assert.equal(nextGuidedDeck(restored),deck);
});
test('fan is a shuffled candidate list, rejects used cards and excludes last choice after reset',()=>{
 let d=emptyDraft('free'),deck='answer';const first=shuffledFan(d,deck,()=>0);assert.deepEqual([...first].sort(),[...fanCandidates(d,deck)].sort());d=pickFanCard(d,deck,first[0]);
 assert.throws(()=>pickFanCard(d,deck,first[0]));
 assert.ok(!fanCandidates(resetSpread(d),deck).includes(first[0]));
});

test('all 27 decks map to a distinct original illustration and color',()=>{assert.equal(Object.keys(DECK_ART).length,27);assert.deepEqual(Object.keys(DECK_ART),Object.keys(DECKS));assert.equal(new Set(Object.values(DECK_ART).map(x=>x.index)).size,27);assert.equal(new Set(Object.values(DECK_ART).map(x=>x.color)).size,27);assert.equal(new Set(Object.values(DECK_ART).map(x=>x.back)).size,27);for(const key of Object.keys(DECKS)){const a=deckArt(key);assert.ok(a.x>=0&&a.x<=100&&a.y>=0&&a.y<=100);assert.ok(/^#[0-9a-f]{6}$/i.test(a.color)&&/^#[0-9a-f]{6}$/i.test(a.back));}assert.equal(deckArt('unknown'),null);});

test('individual artwork has stable distinct positions and unknown ids fall back',()=>{
 const seen=new Set();
 for(const [deck,d] of Object.entries(DECKS))for(const c of d.cards){
  const art=cardArt(deck,c.id);assert.ok(art,deck+":"+c.id);
  const key=art.file+':'+art.index;assert.ok(!seen.has(key));seen.add(key);
  assert.ok(existsSync(new URL('../assets/'+art.file,import.meta.url)),art.file);
  assert.ok(art.x>=0&&art.x<=100&&art.y>=0&&art.y<=100);
  assert.deepEqual(cardArt(deck,c.id),art);
 }
 assert.ok(seen.size===478);assert.equal(cardArt('lineage','bad'),null);assert.equal(cardArt('unknown','0'),null);
});

test('encounters include actor, stakes and consequence; previous drafts resume missing cards',()=>{
 const d=fillSpread(emptyDraft('encounter'),()=>0);
 assert.equal(d.cards.length,10);
 for(const key of ['actor','stakes','consequence']){assert.ok(d.cards.some(c=>c.deck===key));assert.ok(DECKS[key].cards.length>=16);}
 const old={...d,cards:d.cards.filter(c=>['site','situation','disposition','obstacle','twist','reward'].includes(c.deck))};
 assert.equal(nextGuidedDeck(old),'actor');
 assert.ok(TYPES.mission.slots.includes('consequence'));assert.ok(TYPES.story.slots.includes('consequence'));
});
test('fan shows a manageable randomized sample of every enlarged deck',()=>{
 const draft=emptyDraft('npc'),deck='lineage',all=fanCandidates(draft,deck);
 assert.ok(all.length>12);
 const a=tableFan(draft,deck,()=>0),b=tableFan(draft,deck,n=>n-1);
 assert.equal(a.length,12);assert.equal(new Set(a).size,12);assert.notDeepEqual(a,b);
 const seen=new Set();for(let i=0;i<all.length;i++){for(const id of tableFan(draft,deck,n=>n===i+1?0:n-1))seen.add(id);}assert.deepEqual(seen,new Set(all));
});
