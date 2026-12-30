import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as clockApi from '../src/campaign-clock.mjs';
import * as calendar from '../src/campaign-calendar.mjs';
const html=readFileSync(new URL('../forja-clock.html',import.meta.url),'utf8');
test('clock switches panes without losing drafts, paginates history and opens blocking alerts',async()=>{
 const nodes=new Map();
 class Element{
  addEventListener(){}
  querySelector(){return new Element()}
  children=[];style={};dataset={};parentElement={};classList={toggle(){}};
  set id(id){nodes.set(id,this)}
  setAttribute(k,v){this[k]=v}
  getAttribute(k){return this[k]}
  append(...items){this.children.push(...items)}
  replaceChildren(...items){this.children=items}
 }
 for(const [,id] of html.matchAll(/ id="([^"]+)"/g))new Element().id=id;
 const tabs=[...html.matchAll(/aria-controls="([^"]+)"/g)].map(([,id])=>{const b=new Element();b.setAttribute('aria-controls',id);return b});
 const get=id=>nodes.get(id);
 get('calendarView').hidden=true;
 const document={body:new Element(),getElementById:get,querySelectorAll:s=>s==='.chrono-nav button'?tabs:[],createElement:()=>new Element(),createTextNode:x=>x,addEventListener(){}};
 const campaign={id:'a',forjaTime:clockApi.defaultClock({})};
 campaign.forjaTime.history=Array.from({length:7},(_,at)=>({kind:'advance',reason:'manual',at}));
 const ctx=vm.createContext({...clockApi,...calendar,document,window:{addEventListener(){}},location:{search:'?mode=partida'},performance,URLSearchParams,Option:class{},setInterval(){},openForjaDB(){},syncCampaignNavigation(){},readCandidateProfile:()=>({revision:1,profile:{campaigns:[campaign],activeCampaignId:'a'}})});
 const script=html.split('<script type="module">')[1].split('</script>')[0].replace(/^import .*$/gm,'');
 await vm.runInContext('(async()=>{'+script+';return {clock,paint}})()',ctx).then(({clock,paint})=>{
  assert.match(get('status').textContent,/Revisión/);
  assert.equal(get('speeds').children.length,5);
  get('speed-travel').value=49;
  get('eventTitle').value='Encender las hogueras';
  assert.equal(tabs.length,4);
  for(const tab of tabs){
   tab.onclick();
   assert.equal(tabs.filter(b=>!get(b['aria-controls']).hidden).length,1);
   assert.equal(tab['aria-pressed'],'true');
  }
  assert.equal(get('speed-travel').value,49);
  assert.equal(get('eventTitle').value,'Encender las hogueras');
  assert.equal(get('log').children.length,5);
  get('older').onclick();assert.equal(get('log').children.length,2);
  clock.pending.push({blocking:true,key:'test',title:'Aviso',at:10});
  paint(true);assert.equal(get('pendingPanel').hidden,false);
  tabs[1].onclick();paint();assert.equal(get('settingsPanel').hidden,false);
 });
});
