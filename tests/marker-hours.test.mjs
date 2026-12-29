import test from 'node:test';
import assert from 'node:assert/strict';
import {markerHours,hours} from '../src/marker-hours.mjs';
import {publicMarkers} from '../src/projection-model.mjs';
import {defaultClock} from '../src/campaign-clock.mjs';
import {appearanceMarkers,validateRoutine} from '../src/agenda.mjs';
import {agendaSnapshot} from '../src/agenda-service.mjs';
function setup(){
 const scene={id:'s',markers:[{id:'m',name:'Guardia',x:.3,y:.5,visibility:'visible'}]};
 const c={id:'c',atlas:{scenes:[scene]},forjaTime:defaultClock({})};
 const a={id:'a',entity:{campaignId:'c',kind:'markers',owner:'s',id:'m'},scene:{campaignId:'c',kind:'scenes',owner:'',id:'s'},bindMarker:true,mode:'scheduled',visibility:'dm',position:null,routine:{override:'auto',priority:0,weight:1,exclusive:true,window:{start:480,end:540,firstDay:1,lastDay:null,everyDays:1}}};
 c.forjaEntities={version:1,appearances:[a],relations:[],details:[]};return {c,a,scene};
}
test('agenda validates a bound marker and uses the original without duplicating',()=>{
 const {c,a,scene}=setup(),s=agendaSnapshot({campaigns:[c],activeCampaignId:'c'},'c');
 assert.equal(validateRoutine(c,s.registry,s.document.appearances[0]).bindMarker,true);
 assert.deepEqual(appearanceMarkers(c,[a],'s'),[]);
 assert.equal(publicMarkers(c,scene).length,1);scene.markers[0].x=.6;assert.equal(publicMarkers(c,scene)[0].x,.6);
 scene.markers[0].visibility='dm';assert.equal(publicMarkers(c,scene).length,0);
});
test('end is exclusive and absence does not delete markers',()=>{
 const {c,scene}=setup();c.forjaTime.seconds=9*3600;assert.equal(markerHours(c,'s').get('m').active,false);
 assert.equal(publicMarkers(c,scene).length,0);assert.equal(scene.markers.length,1);
 c.forjaEntities.appearances=[];assert.equal(publicMarkers(c,scene).length,1);
});
test('overnight and alternating days use the starting day',()=>{
 const {c,a}=setup();Object.assign(a.routine.window,{start:1320,end:120,everyDays:2});
 assert.match(hours(a),/22:00.*02:00/);
 c.forjaTime.seconds=25*3600;assert.equal(markerHours(c,'s').get('m').active,true);
 c.forjaTime.seconds=49*3600;assert.equal(markerHours(c,'s').get('m').active,false);
});
test('several slots, manual overrides and independent scenes',()=>{
 const {c,a}=setup();const b=structuredClone(a);b.id='b';b.routine.window.start=600;b.routine.window.end=720;c.forjaEntities.appearances.push(b);
 c.forjaTime.seconds=11*3600;assert.equal(markerHours(c,'s').get('m').active,true);assert.equal(markerHours(c,'other').size,0);
 b.routine.override='absent';assert.equal(markerHours(c,'s').get('m').active,false);
});
