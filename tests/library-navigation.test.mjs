import {groupedCategories} from '../src/habitats.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as dbApi from '../src/forja-db.mjs';
import {blankCampaign} from '../src/campaign-management.mjs';
import * as entities from '../src/entities.mjs';
import * as services from '../src/entity-service.mjs';
import * as manual from '../src/ficha-authoring.mjs';
const source=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');

function database(){
 const campaigns=['a','b'].map(id=>blankCampaign(id,'scene'+id,'Campaign '+id,'2026'));
 for(const c of campaigns)c.world.creatures=['A','B'].map(id=>({id,name:'Wolf '+id,imageId:id}));
 const {root,campaignIds,records,campaigns:rows}=dbApi.splitProfile({activeCampaignId:'a',campaigns});
 const head={revision:3},reads=[];
 function request(value){const r={result:value};queueMicrotask(()=>r.onsuccess());return r;}
 return {head,reads,transaction(_stores,mode){
  assert.equal(mode,'readonly');
  const tx={objectStore(name){
   return {
    get:()=>request(name==='meta'?head:{root,campaignIds}),
    getAll(){assert.equal(name,'campaigns');return request(rows);},
    index(key){assert.equal(key,'byCampaign');return {getAll(id){reads.push(id);return request(records.filter(r=>r.campaignId===id));}};}
   };
  }};
  setImmediate(()=>tx.oncomplete());
  return tx;
 }};
}
test('only the requested campaign records are read, preserving selector choices',async()=>{
 const db=database();
 const result=await dbApi.readLibraryCampaign(db,'b');
 assert.deepEqual(result.choices.map(c=>c.id),['a','b']);
 assert.deepEqual(result.profile.campaigns.map(c=>c.id),['b']);
 assert.equal(result.profile.campaigns[0].world.creatures.length,2);
 assert.equal((await dbApi.readLibraryCampaign(db,'missing')).profile.activeCampaignId,'a');
 assert.deepEqual(db.reads,['b','a']);
 const registry=entities.buildRegistry(result.profile);
 registry.values().next().value.data.name='changed';
 assert.equal(result.profile.campaigns[0].atlas.scenes[0].name,'Mundo');
});

// Exercise the actual inline handlers with a small DOM and read-only database.
test('library navigation reuses a campaign, protects edits and restores list state',async()=>{
 const html=source('forja-entities.html'),ids=new Map(),events={},db=database();
 const location=new URL('https://example.test/forja-entities.html?library=world&campaign=a');
 class Element {
  constructor(){this.dataset={};this.style={setProperty(){}};this.classList={add(){},remove(){},toggle(){}};this.children=[];this.value='';this.scrollTop=0;this.attrs={};}
  set id(id){this.key=id;ids.set(id,this);}
  append(...children){this.children.push(...children);}
  prepend(...children){this.children.unshift(...children);}
  replaceChildren(...children){this.children=children;}
  remove(){ids.delete(this.key);}
  get firstElementChild(){return this.children[0];}
  get lastElementChild(){return this.children.at(-1);}
  insertBefore(child,ref){this.children.splice(this.children.indexOf(ref),0,child);}
  after(){} before(){}
  querySelector(){return new Element();}
  querySelectorAll(s){return s==='[data-world-key]'?this.children.filter(c=>c.dataset?.worldKey):[];}
  get previousElementSibling(){return new Element();}
  closest(){return new Element();}
  addEventListener(name,fn){events[name]=fn;}
  setAttribute(name,value){this.attrs[name]=value;}
  removeAttribute(name){delete this.attrs[name];}
 }
 for(const [,id] of html.matchAll(/\bid="([^"]+)"/g))new Element().id=id;
 const nav=new Element(),main=new Element(),get=id=>ids.get(id);
 const document={body:new Element(),documentElement:new Element(),getElementById:get,createElement:()=>new Element(),createTextNode:s=>s,
  querySelector:s=>s==='.f-nav'?nav:s==='main'?main:s==='dialog[open]'?null:new Element(),querySelectorAll:()=>[]};
 const history={replaceState(...args){this.pushState(...args);},pushState(_state,_title,url){location.href=url;}};
 let profile,observer;
 const context=vm.createContext({matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}}),...dbApi,...entities,...services,...manual,document,location,history,URL,URLSearchParams,window:new Element(),
  openForjaDB:async()=>db,syncCampaignNavigation(){},worldColor:()=>'',renderWorldProfile:(_host,_c,e)=>profile=e?.label,
  renderStory(){},renderOrganisation(){},TRASH_KINDS:[],IMAGE_KINDS:[],STORY_KINDS:[],
  IntersectionObserver:class {constructor(){observer=this;this.targets=new Set();}observe(n){this.targets.add(n);}disconnect(){this.targets.clear();}}
 });
 const script=html.split('<script type="module">')[1].split('</script>')[0].replace(/^import .*$/gm,'');
 context.groupedCategories=groupedCategories;
 const run=code=>vm.runInContext(code,context);
 const idle=async()=>{for(let i=0;i<20&&main.inert;i++)await new Promise(r=>setImmediate(r));assert.equal(main.inert,false);assert.doesNotMatch(get('status').textContent,/^Error/);};
 Object.assign(context,run('(()=>{'+source('src/world-book.mjs').replace(/^import .*$/gm,'').replace(/^export /gm,'')+';return {showBook,closeBook,volumes,beastRank,beastLabel}})()'));
 await run(script);await idle();
 assert.equal(get('worldBook').children[0].className,'codex');
 assert.equal(get('worldBook').children[0].children[0].children.length,2);
 get('bookTools').lastElementChild.onclick();await idle();
 const visit=async(library,ctrlKey=false)=>{
  let stopped=false;
  events.click({button:0,ctrlKey,preventDefault(){stopped=true;},target:{closest:()=>({dataset:{library},href:new URL('?library='+library+'&campaign=a',location).href,hasAttribute:()=>false})}});
  await idle();assert.equal(stopped,!ctrlKey);
 };
 assert.equal(profile,'Wolf A');assert.equal(observer.targets.size,2);
 const tree=get('libraryTree'),card=tree.children[1];
 card.onclick();assert.equal(profile,'Wolf B');assert.equal(tree.children[1],card);
 get('search').value='Wolf';tree.scrollTop=43;
 const original=location.href;
 await visit('notebook',true);assert.equal(location.href,original);
 await visit('notebook');assert.equal(document.body.dataset.library,'notebook');
 assert.equal(observer.targets.size,0);
 get('basicForm').oninput();await visit('missions');assert.equal(document.body.dataset.library,'notebook');
 run('basicDirty=false');await visit('missions');assert.equal(document.body.dataset.library,'missions');
 location.href=original;await events.popstate();await idle();
 assert.equal(document.body.dataset.library,'world');assert.equal(get('search').value,'Wolf');
 assert.equal(tree.scrollTop,43);assert.equal(profile,'Wolf B');
 assert.deepEqual(db.reads,['a']);
 db.head.revision++;await visit('missions');assert.deepEqual(db.reads,['a','a']);
 get('campaign').value='b';get('campaign').onchange();await idle();
 assert.deepEqual(db.reads,['a','a','b']);assert.equal(location.searchParams.get('campaign'),'b');
});

test('offline worker serves static pages and modules locally, excluding private requests',async()=>{
 const events={},store=new Map(),scope='https://example.test/forja/',downloads=[];
 const add=async req=>{downloads.push(req.url);store.set(req.url,new Response('local'));};
 const cache={add,addAll:requests=>Promise.all(requests.map(add)),match:key=>store.get(key),put:async(key,res)=>store.set(key,res)};
 const self={location:new URL(scope),registration:{scope},addEventListener:(name,fn)=>events[name]=fn,skipWaiting(){}};
 let fetches=0,online=false;
 vm.runInNewContext(source('sw.js'),{self,URL,Request,caches:{open:async()=>cache},fetch:async()=>{
  fetches++;if(!online)throw Error('offline');return new Response('fresh');
 }});
 let installation;
 events.install({waitUntil:p=>installation=p});await installation;
 assert.equal(new Set(downloads).size,downloads.length);
 function request(path,mode='navigate',policy='default'){
  let result;
  events.fetch({request:{url:new URL(path,scope).href,method:'GET',mode,headers:new Headers(),cache:policy},
   respondWith:p=>result=p,waitUntil:()=>{}});
  return result;
 }
 assert.equal((await request('forja-entities.html?library=world&campaign=b')).status,200);
 assert.equal((await request('src/forja-db.mjs?v=library-1','cors')).status,200);
 assert.equal((await request('forja-session.html?mode=partida')).status,200);
 assert.equal(request('https://outside.test/forja/index.html'),undefined);
 assert.equal(request('campaign-backup.zip','cors'),undefined);
 assert.equal(fetches,0);
 assert.equal((await request('index.html','navigate','reload')).status,200);
 online=true;assert.equal(await (await request('index.html','navigate','reload')).text(),'fresh');
 assert.equal(fetches,2);
});

test('page edges turn both ways, controls stay independent and interrupted turns settle',()=>{
 const animations=[];
 class Part{
  constructor(){this.dataset={};this.style={};this.children=[];this.classList={add(){}};}
  append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
  remove(){this.parent.children=this.parent.children.filter(x=>x!==this);}
  replaceChildren(...rows){this.children=[];this.append(...rows);}
  setAttribute(name,value){this[name]=value;}
  animate(frames){const a={frames,cancel(){this.cancelled=true;}};animations.push(a);return a;}
 }
 const state={mobile:false,reduced:false};
 const context=vm.createContext({document:{createElement:()=>new Part()},matchMedia:q=>({matches:q.includes('max-width')?state.mobile:state.reduced,addEventListener(){},removeEventListener(){}})});
 const show=vm.runInContext('(()=>{'+source('src/world-book.mjs').replace(/^import .*$/gm,'').replace(/^export /gm,'')+';return showBook})()',context);
 const host=new Part(),groups=['A','B','C'].map(id=>({id,name:id,sigil:'*',pages:[{rows:[]},{rows:[]}]}));
 show(host,groups,{title:'Test',key:'test'});
 const [spread,tabs]=host.children[0].children;
 const tap=(i,control=false)=>spread.children[i].onclick({target:{closest:()=>control}});
 tap(1,true);assert.equal(animations.length,0);
 tap(1);assert.equal(spread.children.length,4);assert.equal(tabs.children[1]['aria-pressed'],'true');
 assert.match(animations.at(-1).frames[0].transform,/rotateY\(180deg\)/);
 tabs.children[2].onclick();assert.equal(spread.children.length,4);
 assert.ok(animations[0].cancelled);
 animations.at(-1).onfinish();assert.equal(spread.children.length,2);
 tap(0);assert.equal(tabs.children[1]['aria-pressed'],'true');
 assert.match(animations.at(-1).frames[0].transform,/rotateY\(-180deg\)/);
 animations.at(-1).onfinish();
 state.reduced=true;tap(0);assert.equal(spread.children.length,2);
 assert.equal(tabs.children[0]['aria-pressed'],'true');
 state.mobile=true;
 show(host,groups,{title:'Test',key:'test'});
 const page=host.children[0].children[0].children[0];
 assert.equal(page.dataset.side,'single');
 page.children.find(c=>c.dataset.edge==='right').onclick();
 assert.notEqual(page,host.children[0].children[0].children[0]);
});
