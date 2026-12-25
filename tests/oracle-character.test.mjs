import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createOracleCharacter,oracleBudget,oracleReference,characterFields,validateOracleCharacter,randomPortrait} from '../src/oracle-character.mjs';
import {participantFromMarker} from '../src/session-battle-model.mjs';
import {emptyDraft,encounterMeta,fromEntry} from '../src/oracle-model.mjs';
const campaign={players:[{id:'p',active:true,stats:{level:5}},{id:'q',active:false,stats:{level:2}}]};
test('D&D 2024 budgets and custom challenge use selected player reference',()=>{
 assert.equal(oracleReference(campaign),5);assert.equal(oracleReference(campaign,'q'),2);
 assert.deepEqual(['low','moderate','high','challenge'].map(d=>oracleBudget(campaign,d)),[500,750,1100,1650]);
 assert.equal(oracleBudget(campaign,'high','q'),200);
 const rows=['low','moderate','high','challenge'].map(difficulty=>createOracleCharacter(campaign,[],{difficulty},()=>.5));
 assert.ok(rows.every((p,i)=>p.xp<=p.budget&&(i===0||p.cr>=rows[i-1].cr)));
 assert.ok(rows[3].hp>=rows[0].hp);
});
test('editable combat profile round-trips into Atlas-linked entry and canonical metadata',()=>{
 const character=createOracleCharacter(campaign,[{deck:'vocation',title:'Guardián'}],{difficulty:'high'},()=>.5);
 character.hp=37;character.ac=15;character.hitBonus=6;character.damageDice='2d6';character.damageBonus=3;
 const draft={...emptyDraft(),name:'Ald',story:'Historia',character,portrait:{kind:'upload',data:'private bytes'}};
 const entry=characterFields({id:'enc',name:'Ald',imageId:'img',oracleEncounter:encounterMeta(draft)},character);
 assert.equal(entry.oracleEncounter.character.className,'Paladín');assert.equal(entry.oracleEncounter.character.vocation,'Guardián');assert.ok(!JSON.stringify(entry.oracleEncounter).includes('private bytes'));
 const row=participantFromMarker({...campaign,entries:[entry]},{id:'m',name:'Ald',primaryEntryId:'enc',sheetMode:'notebook'});
 assert.deepEqual([row.hp,row.ac,row.hitBonus,row.damageDice,row.damageBonus,row.xpOverride],[37,15,6,'2d6',3,character.xp]);
 const loaded=fromEntry({...entry,descriptionMarkdown:'Historia'});assert.equal(loaded.character.hp,37);assert.equal(loaded.portrait.imageId,'img');
 assert.throws(()=>validateOracleCharacter({...character,hp:0}));assert.throws(()=>validateOracleCharacter({...character,damageDice:'x'}));
 assert.notEqual(randomPortrait(0,()=>0),0);
});
