import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sessionMissions,sessionCombat,sessionClock,diceResult,recordSessionRoll,quickLog,editSession,parseDiceFormula,formulaResult,rollText,rollFormula} from '../src/play-model.mjs';
import {defaultClock} from '../src/campaign-clock.mjs';
import {planCombat} from '../src/combat.mjs';
const base=()=>({id:'c',gameCalendar:{currentDay:1},atlas:{scenes:[{id:'s',markers:[{id:'m',diaryRefs:[{missionId:'r'}]}]},{id:'z'}]},diary:{missions:[{id:'a',title:'A',atlasSceneIds:['s'],milestones:[{id:'h',title:'H',status:'pending'}]},{id:'b',atlasMarkerIds:['m']},{id:'r'},{id:'p'},{id:'other',atlasSceneIds:['z']}]},session:{pinnedMissionIds:['p']}});
test('scene and pinned mission selectors deduplicate, preserve milestones',()=>{const r=sessionMissions(base(),'s');assert.deepEqual(r.map(m=>m.id),['a','b','r','p']);assert.equal(r[0].milestones[0].id,'h');assert.equal(r[3].pinned,true);});
test('clock advances same campaign time without mutating input',()=>{const c=base(),v=sessionClock(c,{type:'advance',seconds:900});assert.equal(v.seconds,defaultClock(c).seconds+900);assert.equal(c.forjaTime,undefined);});
test('activity uses existing clock settings',()=>assert.equal(sessionClock(base(),{type:'activity',activity:'travel'}).activity,'travel'));
test('active combat blocks normal clock',()=>{const c=planCombat(base(),{type:'start',sceneId:'s',participants:[{id:'p',name:'P',initiative:1,tokenId:null,maxHp:5,hp:5,condition:''}]});assert.throws(()=>sessionClock(c,{type:'advance',seconds:60}));assert.equal(sessionCombat(c,'s').here,true);assert.equal(sessionCombat(c,'z').here,false);});
test('dice total, modifier and validation',()=>{const r=diceResult(2,20,-2,()=>10);assert.equal(r.total,18);assert.deepEqual(r.rolls,[10,10]);assert.throws(()=>diceResult(1,20,0,()=>21));assert.throws(()=>diceResult(0,20,0,()=>1));});
test('roll stored without overwriting original session',()=>{const c=base(),r=diceResult(1,6,2,()=>4),n=recordSessionRoll(c,r);assert.deepEqual(n.session,c.session);assert.equal(n.forjaSession.rolls[0].total,6);assert.equal(c.forjaSession,undefined);assert.throws(()=>recordSessionRoll(c,{...r,total:100}));});
test('history merges narrative combat and dice without data mutation',()=>{let c=recordSessionRoll(base(),diceResult(1,6,0,()=>3));c.forjaNarrative={history:[{kind:'applied',title:'Ritual',at:10}]};c.forjaCombat={history:[{kind:'roundEnd',round:1,at:20}]};const list=quickLog(c);assert.equal(list.length,3);assert.ok(list[0].label.includes('= 3'));});

test('session pin and note editing preserves old fields and does not change missions',()=>{
 const c=base();c.session.note='Anterior';c.session.extra={keep:true};
 const n=editSession(c,{type:'pin',id:'other',pinned:true});
 assert.deepEqual(n.session.pinnedMissionIds,['p','other']);assert.ok(sessionMissions(n,'s').some(m=>m.id==='other'&&m.pinned));
 const v=editSession(n,{type:'note',note:'Nota nueva',previous:'Anterior'});
 assert.deepEqual(v.session.extra,c.session.extra);assert.equal(v.session.note,'Nota nueva');assert.deepEqual(v.diary,c.diary);
 assert.deepEqual(editSession(v,{type:'pin',id:'other',pinned:false}).session.pinnedMissionIds,['p']);
 assert.equal(c.session.note,'Anterior');assert.throws(()=>editSession(v,{type:'note',note:'X',previous:'Anterior'}));
 assert.throws(()=>editSession(c,{type:'pin',id:'missing',pinned:true}));
});

test('mixed signed dice formulas support original syntax and strict bounded parsing',()=>{
 const r=formulaResult('2d6 + d4 − 2 + 1d1000',()=>3);
 assert.equal(r.total,10);assert.equal(r.terms.length,4);assert.equal(rollText(r),'(3 + 3) + 3 − 2 + 3 = 10');
 assert.equal(formulaResult('1d6-1d4',()=>2).total,0);
 for(const x of ['','2+2','1d1','0d6','101d6','1d10001','1d6 junk','1d6++2','1d6+1000001','100d6+100d6+100d6+100d6+100d6+1d6'])assert.throws(()=>parseDiceFormula(x));
 assert.throws(()=>formulaResult('1d6',()=>7));
 const c=base(),old=diceResult(1,6,0,()=>2);c.dice={history:[{expression:'1d8',result:4}]};
 const n=recordSessionRoll(recordSessionRoll(c,old),r);assert.deepEqual(n.dice,c.dice);assert.equal(n.forjaSession.rolls.length,2);
 assert.ok(quickLog(n).some(x=>x.label.includes('2d6')));assert.equal(rollFormula(old),'1d6+0');
 assert.throws(()=>recordSessionRoll(c,{...r,total:11}));assert.throws(()=>recordSessionRoll(c,{...r,terms:r.terms.map((t,i)=>i===0?{...t,sides:100}:t)}));
});
