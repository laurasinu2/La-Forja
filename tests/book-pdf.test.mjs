import test from 'node:test';
import assert from 'node:assert/strict';
import {makeBook} from '../src/book-pdf.mjs';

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
});
