import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planManualFicha,planMoveFicha,planNotebookLink,notebookSiblings,planReorderNotebook,notebookTree,planNotebookProperties} from '../src/ficha-authoring.mjs';
import {splitProfile,validateGeneratedAppend} from '../src/forja-db.mjs';
import {campaignDocument} from '../src/entity-service.mjs';
const source=()=>({activeCampaignId:'c',campaigns:[{id:'c',entries:[{id:'root',type:'locations',subtype:'world',name:'Mundo',parentId:null,order:0},{id:'town',type:'locations',subtype:'settlement',name:'Ciudad',parentId:'root',order:0,descriptionHtml:'<b>Texto</b>',descriptionMarkdown:'**Texto**',status:'encountered',imageId:'im',journal:[{id:'j',text:'historia'}],connections:[{id:'x',targetId:'root'}],vendorItems:[{id:'v',name:'Pan',priceAmount:2,currency:'gp',description:''}]}],world:{characters:[],creatures:[],organisations:[],creatureCategories:[]}},{id:'b',entries:[]}]});
function validate(p,n){const a=splitProfile(p),b=splitProfile(n.profile);return validateGeneratedAppend(a.campaigns[0],a.records.filter(r=>r.campaignId==='c'),b.campaigns[0],b.records.filter(r=>r.campaignId==='c'),[n.ref],'manualFicha');}
test('create notebook child, append only and derive link',()=>{const p=source();p.campaigns[0].forjaEntities=campaignDocument(p,'c').document;const n=planManualFicha(p,'c',{kind:'entries',id:'new',type:'locations',subtype:'shop',parentId:'town',name:'Tienda'},'now');assert.equal(validate(p,n).length,1);assert.equal(n.profile.campaigns[0].entries[2].parentId,'town');assert.ok(n.profile.campaigns[0].forjaEntities.relations.some(r=>r.from.id==='new'&&r.to.id==='town'));assert.deepEqual(n.profile.campaigns[1],p.campaigns[1]);});
test('duplicate content, shared media, fresh embedded IDs, no narrative state',()=>{const p=source(),n=planManualFicha(p,'c',{kind:'entries',id:'copy',sourceId:'town',name:'Copia',parentId:'root'},'now'),e=validate(p,n)[0].value;assert.equal(e.imageId,'im');assert.equal(e.descriptionHtml,'<b>Texto</b>');assert.equal(e.status,'notEncountered');assert.deepEqual(e.connections,[]);assert.deepEqual(e.journal,[]);assert.notEqual(e.vendorItems[0].id,'v');assert.equal(e.vendorItems[0].priceAmount,2);});
test('create World cards and category, including empty world',()=>{const p=source();delete p.campaigns[0].world;for(const kind of ['characters','creatures','organisations','creatureCategories'])assert.equal(validate(p,planManualFicha(p,'c',{kind,id:'new',name:'Nueva'},'now')).length,1);});
test('reject invalid kind, subtype, parent, category or duplicate ID',()=>{const p=source(),op={kind:'entries',id:'new',type:'locations',subtype:'shop',name:'Tienda'};for(const bad of [{id:'root'},{parentId:'missing'},{subtype:'weapon'},{kind:'missions'}])assert.throws(()=>planManualFicha(p,'c',{...op,...bad},'now'));assert.throws(()=>planManualFicha(p,'c',{kind:'creatures',id:'x',name:'X',categoryId:'missing'},'now'));});
test('move replaces only derived hierarchy relation, preserves manual links',()=>{const p=source(),c=p.campaigns[0];c.forjaEntities=campaignDocument(p,'c').document;const ref={campaignId:'c',kind:'entries',owner:'',id:'town'};c.forjaEntities.relations.push({id:'manual',from:ref,to:{...ref,id:'root'},type:'amistad',description:'Manual',direction:'directed',visibility:'dm'});const n=planMoveFicha(p,'c',ref,'','now').campaigns[0];assert.equal(n.entries[1].parentId,null);assert.ok(n.forjaEntities.relations.some(r=>r.id==='manual'));assert.ok(!n.forjaEntities.relations.some(r=>r.type==='ubicado en'&&r.from.id==='town'));assert.equal(c.entries[1].parentId,'root');});
test('cycles and cross-campaign moves rejected',()=>{const p=source(),ref={campaignId:'c',kind:'entries',owner:'',id:'root'};assert.throws(()=>planMoveFicha(p,'c',ref,'town','now'));assert.throws(()=>planMoveFicha(p,'b',ref,'','now'));});

test('original notebook connections synchronize derived links without touching manual ones',()=>{
 const p=source(),c=p.campaigns[0],entry=c.entries[1];entry.connections[0].custom=7;entry.obtainableItems=[{id:'item',name:'Objeto',how:'Pista',relatedId:'root',extra:8}];
 c.forjaEntities=campaignDocument(p,'c').document;
 const old=c.forjaEntities.relations.find(r=>r.type==='conexión');c.forjaEntities.relations.push({...old,id:'manual'});
 const change=(profile,op)=>planNotebookLink(profile,'c','town',op,'now');
 const n=change(p,{action:'edit',id:'x',targetId:'root',label:'Camino'}),v=n.campaigns[0];
 assert.equal(v.entries[1].connections[0].custom,7);assert.equal(v.entries[1].connections[0].label,'Camino');
 assert.equal(v.forjaEntities.relations.find(r=>r.type==='conexión'&&r.id!=='manual').description,'Camino');
 const unlinked=change(n,{action:'obtainable',id:'item',targetId:''});
 assert.equal(unlinked.campaigns[0].entries[1].obtainableItems[0].extra,8);
 assert.ok(!unlinked.campaigns[0].forjaEntities.relations.some(r=>r.type==='objeto obtenible'));
 const removed=change(unlinked,{action:'remove',id:'x'});assert.deepEqual(removed.campaigns[0].entries[1].connections,[]);
 assert.ok(removed.campaigns[0].forjaEntities.relations.some(r=>r.id==='manual'));
 const added=change(removed,{action:'add',id:'new',targetId:'root',label:'Ruta'});
 assert.equal(added.campaigns[0].entries[1].connections[0].id,'new');assert.equal(entry.connections[0].label,undefined);
 assert.throws(()=>change(p,{action:'add',id:'new',targetId:'town',label:'Ciclo'}));
 assert.throws(()=>change(p,{action:'edit',id:'x',targetId:'missing',label:'X'}));
 assert.deepEqual(added.campaigns[1],p.campaigns[1]);
});

test('create and duplicate players as isolated manual records',()=>{
 const p=source(),n=planManualFicha(p,'c',{kind:'players',id:'p',name:'Aventurera'},'now'),r=validate(p,n)[0].value;
 assert.equal(r.active,true);assert.equal(r.stats.level,'');assert.equal(r.stats.proficiency,undefined);assert.equal(r.imageFocusX,50);
 const copy=planManualFicha(n.profile,'c',{kind:'players',id:'p2',sourceId:'p',name:'Copia'},'now');
 assert.equal(validate(n.profile,copy)[0].value.active,false);assert.equal(p.campaigns[0].players,undefined);
 assert.throws(()=>planManualFicha({...p,campaigns:[{...p.campaigns[0],forjaCombat:{active:true}},p.campaigns[1]]},'c',{kind:'players',id:'p',name:'Jugador'},'now'));
});

test('reorder siblings only, with deterministic ties and unchanged hierarchy and unrelated data',()=>{
 const p=source(),c=p.campaigns[0];c.entries.push({id:'shop',type:'locations',parentId:'root',order:0},{id:'inn',type:'locations',parentId:'root',order:10},{id:'leaf',type:'locations',parentId:'town',order:4},{id:'thing',type:'things',parentId:null,order:9});
 c.forjaEntities=campaignDocument(p,'c').document;
 assert.deepEqual(notebookSiblings(c,'town').map(e=>e.id),['town','shop','inn']);
 const n=planReorderNotebook(p,'c','shop','up','now'),a=n.campaigns[0];
 assert.deepEqual(notebookSiblings(a,'shop').map(e=>e.id),['shop','town','inn']);
 assert.deepEqual(a.entries.map(e=>e.id),c.entries.map(e=>e.id));
 assert.deepEqual(a.entries.filter(e=>['root','leaf','thing'].includes(e.id)),c.entries.filter(e=>['root','leaf','thing'].includes(e.id)));
 assert.deepEqual(a.forjaEntities,c.forjaEntities);assert.deepEqual(n.campaigns[1],p.campaigns[1]);
 assert.equal(c.entries.find(e=>e.id==='shop').order,0);assert.equal(c.entries.find(e=>e.id==='inn').order,10);
 assert.throws(()=>planReorderNotebook(p,'c','town','up','now'));assert.throws(()=>planReorderNotebook(p,'c','missing','down','now'));
});

test('notebook tree includes roots, children, orphans and cycles without mutation',()=>{
 const p=source(),c=p.campaigns[0];c.entries.push({id:'s',type:'locations',parentId:'town',order:2},{id:'missing-parent',type:'locations',parentId:'absent'},{id:'a',type:'locations',parentId:'b'},{id:'b',type:'locations',parentId:'a'},{id:'other',type:'things'});
 const before=structuredClone(c),rows=notebookTree(c,'locations');
 assert.equal(new Set(rows.map(x=>x.entry.id)).size,rows.length);assert.equal(rows.length,6);
 assert.equal(rows.find(x=>x.entry.id==='s').depth,2);
 assert.ok(rows.find(x=>x.entry.id==='missing-parent').orphan);assert.ok(rows.find(x=>x.entry.id==='a').orphan);
 assert.deepEqual(c,before);
});
test('notebook properties restore legacy statuses but guard linked quests',()=>{
 const p=source(),c=p.campaigns[0];c.history={chapters:[{id:'ch',title:'Capítulo'}]};
 const n=planNotebookProperties(p,'c','town',{status:'destroyed',subtype:'castle',chapterId:'ch'},'now');
 assert.equal(n.campaigns[0].entries[1].status,'destroyed');assert.equal(n.campaigns[0].entries[1].subtype,'castle');assert.equal(n.campaigns[0].entries[1].chapterId,'ch');
 assert.equal(c.entries[1].status,'encountered');assert.throws(()=>planNotebookProperties(p,'c','town',{status:'dead'},'now'));
 c.entries.push({id:'q',type:'quests',diaryMissionId:'m'});assert.throws(()=>planNotebookProperties(p,'c','q',{status:'completed'},'now'));
 assert.throws(()=>planNotebookProperties(p,'c','town',{chapterId:'bad'},'now'));
});
