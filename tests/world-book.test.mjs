import test from 'node:test';
import assert from 'node:assert/strict';
import {volumes,habitat,encounters} from '../src/world-book.mjs';
import {patchFicha} from '../src/ficha-model.mjs';
import {TYPES} from '../src/oracle-model.mjs';

test('habitats preserve campaign categories, unknown creatures and accent-free search',()=>{
 const c={world:{creatureCategories:[{id:'a',name:'Bosque sombrío'},{id:'b',name:'Nieve'}],creatures:[{id:'1',name:'Lobo ártico',categoryId:'b'},{id:'2',name:'Sombra',categoryId:'gone'}]}};
 const groups=volumes(c,'creatures');
 assert.deepEqual(groups.map(g=>g.tone),['shade','snow','plain']);
 assert.equal(groups[2].pages[0].rows[0].id,'2');
 assert.equal(volumes(c,'creatures','artico')[0].id,'b');
 assert.equal(habitat('Montañas')[0],'peak');
 assert.equal(habitat('Desierto')[0],'sand');
});
test('characters can move between chapters without changing legacy fields',()=>{
 const row={id:'a',name:'Ana',categoryId:'preserved'};
 const c={history:{chapters:[{id:'1',title:'El viaje'}]},world:{characters:[row]}};
 assert.equal(volumes(c,'characters').at(-1).name,'Sin capítulo');
 c.world.characters[0]=patchFicha('characters',row,{bookChapterId:'1'},'now');
 assert.equal(volumes(c,'characters')[0].pages[0].rows[0].name,'Ana');
 assert.equal(c.world.characters[0].categoryId,'preserved');
 c.history.chapters=[];
 assert.equal(volumes(c,'characters')[0].name,'Sin capítulo');
});
test('factions retain relations, order leaders before recruits and finish with relics and culture',()=>{
 const o={id:'o',name:'Orden',attitude:'Nota original',hierarchyLevels:[{id:'low',name:'Reclutas',order:2},{id:'top',name:'Jefes',order:0}],members:[{characterId:'b',levelId:'low'},{characterId:'a',levelId:'top'}],objects:[{notebookEntryId:'x',relationship:'symbol'}]};
 const c={entries:[{id:'x',name:'Sello'}],world:{characters:[{id:'a',name:'Ana'},{id:'b',name:'Bel'}],organisations:[o]}};
 for(const value of ['enemy','ally','neutral']){
  c.world.organisations[0]=patchFicha('organisations',c.world.organisations[0],{bookRelation:value,bookLanguages:'Élfico',bookSymbols:'Sol'},'now');
  const g=volumes(c,'organisations')[0];
  assert.equal(g.tone,value);
  assert.deepEqual(g.pages.flatMap(p=>p.rows.map(r=>r.name)),['Orden','Ana','Bel','Sello','Idiomas','Símbolos']);
  assert.equal(c.world.organisations[0].attitude,'Nota original');
 }
 assert.throws(()=>patchFicha('organisations',o,{bookRelation:'other'},'now'));
});
test('all supported oracle types retain the entry and portrait when paginated',()=>{
 const rows=Object.keys(TYPES).map(type=>({id:type,imageId:'portrait',oracleEncounter:{type}}));
 const groups=encounters(rows,TYPES,{});
 assert.deepEqual(groups.map(g=>g.pages[0].rows[0].entry),rows);
 assert.equal(groups[0].pages[0].rows[0].imageId,'portrait');
});
