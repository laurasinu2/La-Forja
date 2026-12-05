import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateLibrary,planLibraryMerge,libraryArchive,readLibraryArchive} from '../src/dungeon-library-model.mjs';
const a=(extra={})=>({id:'table:1',objectType:'table',name:'Mesa',mime:'image/png',dataUrl:'data:image/png;base64,AAAA',width:10,height:20,aspect:.5,createdAt:1,updatedAt:2,...extra});
test('copy is additive and preserves original metadata',()=>{const old=[a()],next=[a({id:'table:2',extra:{keep:true}})],result=planLibraryMerge(old,next);assert.deepEqual(result.added,next);assert.equal(result.skipped,0);assert.notEqual(result.added[0],next[0]);assert.deepEqual(old,[a()]);});
test('repeat migration preserves candidate metadata',()=>{const old=[a({name:'Edited name'})];const result=planLibraryMerge(old,[a()]);assert.deepEqual(result.added,[]);assert.equal(result.skipped,1);assert.equal(old[0].name,'Edited name');});
test('different bytes with same ID rejected, no partial merge',()=>{const old=[a()];assert.throws(()=>planLibraryMerge(old,[a({id:'new'}),a({dataUrl:'data:image/png;base64,BBBB'})]));assert.deepEqual(old,[a()]);});
test('archive roundtrip preserves unknown fields; malformed input rejected',()=>{const records=[a({extra:true})];assert.deepEqual(readLibraryArchive(JSON.parse(JSON.stringify(libraryArchive(records)))),records);assert.throws(()=>readLibraryArchive({version:2,records}));assert.throws(()=>validateLibrary([a(),a()]));assert.throws(()=>validateLibrary([a({dataUrl:'https://example.com/image.png'})]));assert.throws(()=>validateLibrary([a({width:0})]));});
