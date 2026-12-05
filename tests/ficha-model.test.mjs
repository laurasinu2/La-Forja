import {test} from 'node:test';
import assert from 'node:assert/strict';
import {patchFicha,fichaFields} from '../src/ficha-model.mjs';
const world=()=>({id:'c',name:'PNJ',stats:{hp:9,maxhp:10,custom:7},personality:{traits:['leal'],speech:'Hola',extra:true},loot:[{id:'a',name:'Llave',quantity:1,notes:'',extra:'keep'}],imageId:'im',unknown:{x:1},updatedAt:'old'});
test('nested fields preserve other values and source',()=>{const v=world(),n=patchFicha('characters',v,{'stats.hp':8,'personality.speech':'Nuevo'},'now');assert.deepEqual(n.stats,{hp:8,maxhp:10,custom:7});assert.equal(n.personality.extra,true);assert.equal(n.updatedAt,'now');assert.equal(v.stats.hp,9);assert.equal(n.imageId,'im');assert.deepEqual(n.unknown,v.unknown);});
test('only explicit rich text replacement changes representations and escapes HTML',()=>{const v={id:'e',name:'Lugar',type:'locations',descriptionHtml:'<b>Original</b>',descriptionMarkdown:'**Original**',description:'Original'};assert.equal(patchFicha('entries',v,{name:'Otro'},'now').descriptionHtml,v.descriptionHtml);const n=patchFicha('entries',v,{richText:'<script>x</script>\nNuevo'},'now');assert.equal(n.descriptionHtml,'<p>&lt;script&gt;x&lt;/script&gt;<br>Nuevo</p>');assert.equal(n.description,n.descriptionMarkdown);});
test('edit and add loot preserve old IDs and unknown fields',()=>{const v=world(),n=patchFicha('creatures',v,{loot:[{action:'edit',id:'a',patch:{quantity:2}},{action:'add',id:'b',patch:{name:'Cuerda',quantity:1,notes:''}}]},'now');assert.equal(n.loot[0].extra,'keep');assert.equal(n.loot[0].quantity,2);assert.equal(n.loot[1].id,'b');assert.equal(v.loot.length,1);});
test('commercial inventory and journal rows support deletion and explicit new ID',()=>{const v={id:'e',name:'Tienda',type:'locations',vendorItems:[{id:'old',name:'Pan',priceAmount:1,currency:'gp',description:'',custom:3}]};const n=patchFicha('entries',v,{vendorItems:[{action:'edit',id:'old',patch:{priceAmount:2}}],journal:[{action:'add',id:'j',patch:{text:'Nota'}}]},'now');assert.equal(n.vendorItems[0].custom,3);assert.equal(n.journal[0].createdAt,'now');assert.deepEqual(patchFicha('entries',n,{vendorItems:[{action:'remove',id:'old'}]},'now').vendorItems,[]);});
test('references, identity, unknown nested fields and bad row values cannot be changed',()=>{const v=world();for(const patch of [{id:'other'},{imageId:'other'},{'stats.custom':4},{'stats.hp':Infinity},{loot:[{action:'edit',id:'a',patch:{quantity:0}}]},{loot:[{action:'edit',id:'a',patch:{id:'b'}}]},{loot:[{action:'add',id:'a',patch:{name:'X',quantity:1,notes:''}}]}])assert.throws(()=>patchFicha('characters',v,patch,'now'));});
test('organisation child collections remain separately managed',()=>{const v={id:'o',name:'Org',members:[{id:'m'}],objects:[{id:'x'}]};assert.deepEqual(patchFicha('organisations',v,{goals:'Meta'},'now').members,v.members);assert.throws(()=>patchFicha('organisations',v,{members:[]},'now'));assert.equal(patchFicha('organisation.members',{id:'m',characterId:'c',role:'A'},{role:'B'},'now').characterId,'c');});

test('internal secret fields preserve opaque data and validate DC and known check types',()=>{
 const v={id:'s',kind:'secret',name:'Secreto',secret:{reveal:'Anterior',dc:7,future:{x:1}},unknown:true};
 const n=patchFicha('markerSheets',v,{'secret.reveal':'Pasadizo','secret.checkType':'investigation','secret.dc':16,'secret.discovered':true},'now');
 assert.deepEqual(n.secret,{reveal:'Pasadizo',dc:16,future:{x:1},checkType:'investigation',discovered:true});
 assert.equal(v.secret.reveal,'Anterior');assert.equal(n.unknown,true);
 for(const dc of [-1,41,1.5,Infinity])assert.throws(()=>patchFicha('markerSheets',v,{'secret.dc':dc},'now'));
 assert.throws(()=>patchFicha('markerSheets',v,{'secret.checkType':'unknown'},'now'));
 assert.throws(()=>patchFicha('markerSheets',v,{'mission.status':'completed'},'now'));
 assert.equal(patchFicha('markerSheets',v,{'secret.dc':''},'now').secret.dc,'');
});
test('internal mission preserves original stages, metadata and private status',()=>{
 const v={id:'m',name:'Misión',kind:'mission',mission:{status:'active',stages:[{id:'old',text:'Buscar',done:false,extra:7}],future:true}};
 const n=patchFicha('markerSheets',v,{'mission.status':'completed','mission.objective':'Encontrar','mission.stages':[{action:'edit',id:'old',patch:{done:true}},{action:'add',id:'new',patch:{text:'Volver',done:false}}]},'now');
 assert.deepEqual(n.mission.stages,[{id:'old',text:'Buscar',done:true,extra:7},{id:'new',text:'Volver',done:false}]);assert.equal(n.mission.future,true);assert.equal(v.mission.status,'active');
 assert.throws(()=>patchFicha('markerSheets',v,{'mission.stages':[{action:'edit',id:'old',patch:{done:'true'}}]},'now'));
});
test('container currencies, traps and gated loot are editable without altering unrelated data',()=>{
 const v={id:'c',name:'Cofre',category:'chest',container:{cp:1,gp:3,legacy:true},loot:[{id:'old',name:'Anillo',quantity:1,notes:'',unknown:7}]};
 const n=patchFicha('markerSheets',v,{'container.gp':25,'container.trapped':true,'container.trapCheck':'perception','container.trapDc':12,'container.disarmDc':15,loot:[{action:'edit',id:'old',patch:{checkType:'investigation',dc:10}}]},'now');
 assert.equal(n.container.cp,1);assert.equal(n.container.legacy,true);assert.equal(n.container.gp,25);assert.equal(n.container.trapDc,12);assert.equal(n.loot[0].unknown,7);assert.equal(n.loot[0].dc,10);
 assert.throws(()=>patchFicha('markerSheets',v,{'container.gp':-1},'now'));
 assert.throws(()=>patchFicha('markerSheets',v,{loot:[{action:'edit',id:'old',patch:{dc:50}}]},'now'));
 assert.throws(()=>patchFicha('creatures',v,{loot:[{action:'edit',id:'old',patch:{dc:10}}]},'now'));
});

test('player statistics, private fields and portrait settings preserve existing metadata',()=>{
 const p={id:'p',name:'Jugador',stats:{hp:9,extra:3},active:true,unknown:{x:1}};
 const n=patchFicha('players',p,{'stats.hp':8,'stats.level':2,characterName:'Ayla',role:'Exploradora',active:false,imageFocusX:25,imageFit:'cover'},'now');
 assert.equal(n.stats.extra,3);assert.equal(n.stats.hp,8);assert.equal(n.stats.level,2);assert.equal(n.active,false);assert.deepEqual(n.unknown,p.unknown);
 for(const patch of [{'stats.level':0},{'stats.level':1.5},{imageFocusX:101},{imageFocusY:''},{active:'false'}])assert.throws(()=>patchFicha('players',p,patch,'now'));
 assert.equal(p.stats.hp,9);
});
