import test from 'node:test';
import assert from 'node:assert/strict';
import {minutes,editWindow,placePanel,scheduleRows} from '../src/atlas-schedule.mjs';
import {markerHours} from '../src/marker-hours.mjs';
import {defaultClock} from '../src/campaign-clock.mjs';
import {readFileSync} from 'node:fs';

test('Atlas menu opens local hours without leaving or discarding desk notes',()=>{
 const src=readFileSync(new URL('../src/session-preview.mjs',import.meta.url),'utf8');
 const block=src.slice(src.indexOf("const option=action(actions,'◷'"),src.indexOf("action(actions,'▤'"));
 assert.match(block,/openSchedule\(/);assert.doesNotMatch(block,/location\.|canLeave\(/);
});
test('menu fits and flips next to a marker even near the bottom edge',()=>{
 assert.deepEqual(placePanel({left:80,right:120,top:50,bottom:90},306,200,1200,700),[132,8]);
 assert.deepEqual(placePanel({left:1130,right:1170,top:640,bottom:680},306,200,1200,700),[812,492]);
 assert.deepEqual(placePanel({left:150,right:190,top:60,bottom:100},306,200,340,540),[17,112]);
});
test('clock inputs accept end of day, midnight and custom day lengths',()=>{
 assert.equal(minutes('00:00',1440),0);assert.equal(minutes('24:00',1440,true),1440);
 assert.equal(minutes('28:15',1800),1695);
 for(const v of ['24:00','08:60','25:00','23','-1:00'])assert.throws(()=>minutes(v,1440));
});
test('editing one schedule preserves requirements, position and other markers',()=>{
 const ref={campaignId:'c',kind:'markers',owner:'s',id:'m'},scene={campaignId:'c',kind:'scenes',owner:'',id:'s'};
 const base={id:'a',entity:ref,scene,bindMarker:true,mode:'scheduled',routine:{priority:9,exclusive:false,weight:4,override:'auto'}};
 const w={start:1320,end:120,firstDay:1,lastDay:null,everyDays:1};
 const row=editWindow(base,w,'auto'),other={...row,id:'b',entity:{...ref,id:'n'}};
 const c={id:'c',forjaTime:defaultClock({})};
 assert.equal(scheduleRows(c,[row,other],ref,'s').length,1);
 assert.equal(markerHours(c,'s',[row]).get('m').active,false);
 assert.equal(row.routine.priority,9);assert.equal(row.routine.exclusive,false);
 assert.throws(()=>editWindow(base,{...w,firstDay:5,lastDay:4},'auto'));
 const dynamic={...base,bindMarker:false,mode:'conditional',position:{x:.5,y:.7},routine:{condition:{op:'flag',key:'ok'}}};
 const result=editWindow(dynamic,w,'present');
 assert.deepEqual(result.position,dynamic.position);assert.deepEqual(result.routine.condition,dynamic.routine.condition);
 assert.equal(result.mode,'conditional');assert.equal(base.routine.window,undefined);
});
