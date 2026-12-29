import test from 'node:test';
import assert from 'node:assert/strict';
import {playerSummary} from '../src/campaign-drawer.mjs';
import {patchFicha} from '../src/ficha-model.mjs';
test('DM summary keeps zero health and distinguishes unknown stats and inactive players',()=>{
 const summary=playerSummary({name:'Laura',characterName:'Ela',active:false,stats:{hp:0,maxhp:18,initiative:-1,level:5,str:11},forjaExperience:{current:0,goal:100}});
 assert.equal(summary.title,'Ela');assert.match(summary.subtitle,/Laura · Inactivo/);
 assert.equal(summary.level,'5');assert.equal(summary.xp,'0 / 100 PX');
 assert.deepEqual(summary.vitals.map(r=>r[1]),['0 / 18','—','-1','—']);
 assert.deepEqual(summary.attributes[0],['FUE','11']);
});
test('player edits surface in summary without touching level, XP or previous notes',()=>{
 const player={id:'p',name:'A',level:4,notes:'DM',forjaExperience:{current:155}};
 const edited=patchFicha('players',player,{description:'Exploradora',equipment:'Arco',personalObjects:'Medallón'},'now');
 const summary=playerSummary(edited);
 assert.deepEqual(summary.text.map(r=>r[1]),['Exploradora','Arco','Medallón','DM']);
 assert.equal(summary.level,'4');assert.deepEqual(edited.forjaExperience,player.forjaExperience);
 assert.equal(player.description,undefined);
});
