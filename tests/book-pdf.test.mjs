import test from 'node:test';
import assert from 'node:assert/strict';
import {makeBook,oracleRows} from '../src/book-pdf.mjs';

test('world book pagination, private notes, portrait fit and PDF offsets',async t=>{
 const lines=[],images=[];
 const context=new Proxy({
  createLinearGradient:()=>({addColorStop(){}}),
  measureText:s=>({width:s.length*7}),
  fillText:s=>lines.push(s),
  drawImage:(img,x,y,w,h)=>images.push([w,h])
 },{get:(obj,key)=>obj[key]??(()=>{})});
 const prior=globalThis.document;
 t.after(()=>{if(prior)globalThis.document=prior;else delete globalThis.document});
 globalThis.document={createElement:()=>({getContext:()=>context,toBlob:f=>f(new Blob(['JPEG']))})};
 const c={campaignName:'Prueba',forjaLore:{chapters:[{title:'La torre',body:'Historia\n'.repeat(90)+'Última línea'}],notes:[{body:'Privado'}]},world:{creatures:[{id:'a',name:'Lince',notes:'Secreto',imageId:'img'}]}};
 const result=await makeBook(c,'both',false,async()=>({width:200,height:400}));
 assert.deepEqual(images,[[75,150]]);
 assert.ok(lines.includes('Última línea')&&lines.includes('Lince')&&!lines.includes('Secreto')&&!lines.includes('Privado'));
 const pdf=await result.blob.text(),offset=Number(pdf.match(/startxref\n(\d+)/)[1]);
 assert.ok(pdf.slice(offset).startsWith('xref\n'));
 const offsets=[...pdf.matchAll(/^(\d{10}) 00000 n /gm)];
 offsets.forEach(([_,n],i)=>assert.ok(pdf.slice(Number(n)).startsWith((i+1)+' 0 obj')));
 lines.length=0;
 const missing=await makeBook(c,'creatures',true,async()=>{throw Error()});
 assert.equal(missing.missing,1);assert.ok(lines.includes('Secreto')&&!lines.includes('La torre'));

 c.diary={missions:[{title:'La señal',status:'active',notes:'Privado',milestones:[
  {title:'Llegar',status:'completed'},{title:'Investigar',status:'pending'},{title:'Oculto',secret:true,status:'pending'}
 ]}]};
 c.entries=[{name:'Faro',oracleEncounter:{type:'location',state:'archived',cards:[{title:'Luz',interpretation:'Alerta'}]}}];
 lines.length=0;
 await makeBook(c,'missions',false);
 assert.ok(lines.includes('En curso')&&lines.includes('Hitos visibles completados   1 / 2'));
 assert.doesNotMatch(lines.join(' '),/Privado|Oculto|Faro|Lince/);
 lines.length=0;
 await makeBook(c,'all',true);
 for(const value of ['La torre','Lince','Privado','Oculto','Archivado','Alerta','Faro'])assert.ok(lines.join(' ').includes(value));
 const org={name:'Los Fyrn',bookRelation:'ally',headquarters:'Stonehelm',description:'Una asociación de buscadores de reliquias.',bookLanguages:'Élfico',bookSymbols:'La flor de lis',notes:'Privado',
  hierarchyLevels:[{id:'b',order:2,name:'Exploradores'},{id:'a',order:1,name:'Consejo'}],
  members:[{id:'m',levelId:'b',characterId:'1',dependencyMode:'previous-level'},{id:'p',levelId:'a',characterId:'2',role:'Fundador'}],
  objects:[{notebookEntryId:'r',relationship:'relic',memberIds:['m'],finding:'Escondite'},{notebookEntryId:'s',relationship:'secret'}]};
 const campaign={world:{organisations:[org],characters:[{id:'1',name:'Gael'},{id:'2',name:'Ivar'}]},entries:[{id:'r',name:'El cuerno'},{id:'s',name:'El secreto'}]};
 lines.length=0;
 await makeBook(campaign,'organisations',false);
 assert.ok(lines.indexOf('Ivar · Fundador')>=0&&lines.indexOf('Ivar · Fundador')<lines.indexOf('Gael'));
 for(const value of ['Responde a Ivar','Reliquia · El cuerno','Élfico','La flor de lis'])assert.ok(lines.includes(value));
 assert.doesNotMatch(lines.join(' '),/Privado|Escondite|El secreto/);
 lines.length=0;
 await makeBook(campaign,'all',true);
 for(const value of ['Los Fyrn','Privado','Escondite','El secreto'])assert.ok(lines.join(' ').includes(value));
});

test('oracle preserves every type, archived results and distinct drafts',()=>{
 const types=['npc','encounter','mission','story','location','organisation','relic','oracle','free'];
 const c={entries:types.map(type=>({id:type,name:type,oracleEncounter:{version:1,type,question:'',state:'archived',cards:[]}}))};
 const drafts={npc:{draft:{id:'npc',type:'npc',name:'npc',state:'archived',cards:[]}}};
 assert.equal(oracleRows(c,drafts).length,9);
 drafts.npc.draft.story='Cambio';
 assert.equal(oracleRows(c,drafts).length,10);
 assert.equal(oracleRows(c).length,9);
});
