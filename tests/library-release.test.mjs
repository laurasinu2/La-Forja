import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Mundo and combat styles survive stale unversioned assets on offline reload',async()=>{
 const events={},store=new Map(),scope='https://example.test/forja/';
 const add=async req=>store.set(req.url,req.url);
 const cache={add,addAll:rs=>Promise.all(rs.map(add)),match:key=>store.get(key)};
 const self={location:new URL(scope),registration:{scope},addEventListener:(k,v)=>events[k]=v,skipWaiting(){}};
 vm.runInNewContext(read('sw.js'),{self,URL,Request,caches:{open:async()=>cache}});
 let result;
 events.install({waitUntil:p=>result=p});await result;
 for(const [html,path] of [['forja-entities.html','world-book.mjs'],['forja-session.html','battle-map.css']]){
  const url=new URL(read(html).match(new RegExp(path+'[?]v=[a-z0-9-]+'))[0],scope+'src/').href;
  store.set(url.split('?')[0],'obsolete');
  result=undefined;
  events.fetch({request:{url,method:'GET',headers:new Headers()},respondWith:p=>result=p});
  assert.equal(await result,url);
 }
});
test('attack text can wrap inside a compact card',()=>{
 const css=read('src/battle-map.css');
 assert.match(css,/[.]combat-strike\{[^}]*white-space:normal[^}]*overflow-wrap:anywhere/);
 assert.doesNotMatch(css,/[.]combat-strike\{[^}]*ellipsis/);
});
