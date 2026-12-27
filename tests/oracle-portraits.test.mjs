import test from 'node:test';
import assert from 'node:assert/strict';
import {PORTRAITS,portraitHints,portraitScore,choosePortrait,portraitChoice,portraitById,portraitContext} from '../src/oracle-portraits.mjs';
import {DECKS,emptyDraft,encounterMeta,fromEntry} from '../src/oracle-model.mjs';
const d=(lineageId='1',vocationId='2')=>({...emptyDraft('npc'),cards:[{deck:'lineage',cardId:lineageId},{deck:'vocation',cardId:vocationId}]});
test('all 72 portraits have unique IDs and real tags; 18 lineages and 18 occupations represented',()=>{
 assert.equal(PORTRAITS.length,72);assert.equal(new Set(PORTRAITS.map(p=>p.id)).size,72);
 for(const deck of ['lineage','vocation']){const field=deck+'Id';assert.equal(new Set(PORTRAITS.map(p=>p[field])).size,DECKS[deck].cards.length);for(const p of PORTRAITS)assert.ok(DECKS[deck].cards.some(c=>c.id===p[field]));}
});
test('exact pairing prioritized over other portraits',()=>{const draft=d();const p=portraitById(choosePortrait(draft,null,()=>0).catalogId);assert.equal(p.lineageId,'1');assert.equal(p.vocationId,'2');assert.equal(portraitScore(p,portraitHints(draft)),3);});
test('another portrait avoids previous while preserving lineage',()=>{const draft=d();const first=choosePortrait(draft,null,()=>0),second=choosePortrait(draft,first,()=>0);assert.notEqual(first.catalogId,second.catalogId);assert.equal(second.lineageId,'1');});
test('if no exact pairing, keeps the drawn lineage before unrelated roles',()=>{const p=choosePortrait(d('1','14'),null,()=>0);assert.equal(p.lineageId,'1');});
test('noncharacter draws choose thematic card artwork',()=>{const draft={...emptyDraft('relic'),cards:[{deck:'object',cardId:'0'},{deck:'past',cardId:'1'}]};assert.deepEqual(choosePortrait(draft,null,()=>0),{kind:'oracleArt',deck:'object',cardId:'0',auto:true,context:portraitContext(draft)});});
test('metadata retains catalog identification after saving independently cropped image',()=>{const draft=d();draft.portrait=portraitChoice(PORTRAITS[0]);const meta=encounterMeta(draft),restored=fromEntry({oracleEncounter:meta,imageId:'a',id:'b'});assert.equal(restored.portrait.catalogId,PORTRAITS[0].id);assert.deepEqual(encounterMeta(restored).portrait,meta.portrait);assert.equal(restored.portrait.imageId,'a');});
