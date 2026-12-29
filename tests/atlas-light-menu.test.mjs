import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../src/session-preview.mjs',import.meta.url),'utf8');

test('El menú rápido de iluminación permite editar y alternar solo la luz elegida',()=>{
 class Element{
  children=[];style={};
  append(...list){this.children.push(...list)}
  prepend(...list){this.children.unshift(...list)}
  setAttribute(){}
  focus(){}
  remove(){}
  getBoundingClientRect(){return {width:220,height:124}}
 }
 const document={body:new Element(),createElement:()=>new Element()};
 const light={id:'a',name:'Antorcha',color:'#ffffff',enabled:true};
 const lighting={enabled:true,lights:[light,{id:'b',enabled:true}]};
 let edited;
 const context={lighting,document,window:{innerWidth:600,innerHeight:400},campaign:{id:'c'},scene:{id:'s'},activeTool:'',markerMenu:null,
  busy:false,placing:false,animationSelecting:false,clearMarkerClick(){},closeMarkerMenu(){},
  editLight:l=>edited=l,changeLighting:fn=>fn(lighting)};
 runInNewContext(source.match(/function button\(host,label,fn\).*$/m)[0]+'\n'+source.slice(source.indexOf('function toggleLightPower('),source.indexOf('function drawLightingHandles(')),context);
 function open(){
  const event={clientX:595,clientY:395,currentTarget:new Element(),stopPropagation(){this.stopped=true},preventDefault(){this.cancelled=true}};
  context.openLightMenu(event,light);
  assert.ok(event.cancelled&&event.stopped);
  const menu=context.markerMenu;
  assert.equal(menu.style.left,'370px');assert.equal(menu.style.top,'266px');
  return menu.children.slice(1);
 }
 const [config,off]=open();
 assert.equal(config.textContent,'Abrir configuración');assert.equal(off.textContent,'Apagar');
 off.onclick();assert.equal(light.enabled,false);assert.equal(lighting.lights[1].enabled,true);
 lighting.enabled=false;
 const [,on]=open();assert.equal(on.textContent,'Encender');on.onclick();
 assert.ok(lighting.enabled&&light.enabled);
 open()[0].onclick();assert.equal(edited,light);
});
