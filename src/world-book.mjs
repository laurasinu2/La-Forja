import {groupedCategories} from './habitats.mjs';
const fold=v=>String(v||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const index=rows=>new Map((rows||[]).map(x=>[x.id,x]));
const text=(...values)=>values.filter(v=>typeof v==='string'&&v.trim()).join(' · ');
const moods={ally:'Aliada',neutral:'Neutral',enemy:'Enemiga'};
const landscape=[
 [/sombr|maldit|oscur/,'shade','☾'],[/nieve|hielo|tundra|glaciar/,'snow','❄'],[/montan|sierra|cordillera/,'peak','△'],
 [/pradera|estepa|llanura|pastizal|sabana|campina/,'prairie','⚘'],[/bosque|selva|arbo/,'forest','♧'],
 [/desiert|arena|duna/,'sand','☼'],[/pantano|cienaga|humedal|marisma/,'marsh','≋'],
 [/cueva|ruina|subterr/,'ruin','◇'],[/volcan|lava/,'ember','✧'],[/oceano|acuatic|mar|costa/,'sea','≈']
];
export function habitat(name){return landscape.find(([r])=>r.test(fold(name)))?.slice(1)||['plain','✦'];}
function pages(rows,heading){
 const out=[];
 for(let i=0;i<rows.length;i+=2)out.push({heading,rows:rows.slice(i,i+2)});
 return out;
}
const tiers=['low','moderate','high','challenge'];
const tierNames=['Fácil','Medio','Alto','Desafío'];
export function beastRank(x){
 const key=fold(x.forjaScale?.difficulty||x.difficulty||'moderate');
 const index=tiers.indexOf(key);
 return index<0?({facil:0,alto:2,desafio:3}[key]??1):index;
}
export function beastLabel(x){return tierNames[beastRank(x)];}
function profile(x,kind){
 const s=x.stats||{};
 const stats=[['PG',s.maxhp??s.hp],['CA',s.ac],['VD',s.cr??x.challengeRating]].filter(([,n])=>n!=null&&n!=='').map(([k,n])=>k+' '+n).join('   ·   ');
 return {id:x.id,kind,name:x.name,imageId:x.imageId,...(kind==='creatures'?{rank:beastRank(x)}:{}),meta:text(kind==='creatures'?beastLabel(x):null,x.type,({ally:'Aliado',enemy:'Hostil',neutral:'Neutral'})[x.disposition]),body:x.description||x.personality?.appearance||x.combatStyle||x.abilities||x.tags,stats};
}
function faction(o,people,items,picking){
 const mood=Object.hasOwn(moods,o.bookRelation)?o.bookRelation:'neutral';
 const lead={...profile(o,'organisations'),meta:text(moods[mood],o.headquarters),body:o.description||o.goals||o.attitude,stats:picking?'Colocar organización':'Editar organización  ↗'};
 const sections=[{heading:'Fundación y propósito',rows:[lead]}];
 const levels=[...(o.hierarchyLevels||[])].sort((a,b)=>a.order-b.order);
 const groups=new Map(levels.map(l=>[l.id,[]])),other=[];
 for(const m of o.members||[]){
  const c=people.get(m.characterId);
  (groups.get(m.levelId)||other).push(c?{...profile(c,'characters'),meta:m.role||c.type}:{name:m.role||'Miembro sin ficha'});
 }
 for(const level of [...levels,{name:'Sin rango'}]){
  const members=groups.get(level.id)||other;
  if(members.length)sections.push(...pages(members,'Jerarquía  ·  '+level.name));
 }
 if(sections.length===1)sections.push({heading:'Jerarquía',rows:[picking?{name:'Sin miembros'}:{name:'Sin miembros',body:'Abre la organización para añadir rangos y vincular personajes.',kind:'organisations',id:o.id}]});
 const relics=(o.objects||[]).map(x=>{
  const item=items.get(x.notebookEntryId);
  return {name:item?.name||'Objeto',imageId:item?.imageId,meta:({symbol:'Símbolo',standard:'Estandarte',relic:'Reliquia',rank:'Rango',uniform:'Uniforme',document:'Documento',currency:'Moneda',secret:'Secreto'})[x.relationship]||'Patrimonio',body:x.purpose||x.notes||x.finding||item?.descriptionMarkdown,kind:'organisations',id:o.id};
 });
 sections.push(...pages(relics,'Objetos y patrimonio'));
 const culture=[['Idiomas',o.bookLanguages],['Símbolos',o.bookSymbols]].filter(([,s])=>s).map(([name,body])=>({name,body,id:o.id,kind:'organisations'}));
 sections.push(...pages(culture,'Lenguas y emblemas'));
 return {id:o.id,name:o.name,tone:mood,sigil:'⚜',pages:sections};
}
export function tabColors(color){
 if(!/^#[0-9a-f]{6}$/i.test(color||''))return null;
 const [r,g,b]=color.slice(1).match(/../g).map(pair=>{
  const n=parseInt(pair,16)/255;
  return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;
 });
 return {paper:color,ink:.2126*r+.7152*g+.0722*b>.179?'#100c07':'#fff'};
}
export function volumes(c,kind,query='',picking=false){
 const w=c.world||{},q=fold(query.trim()),people=index(w.characters),items=index(c.entries);
 const matches=x=>!q||fold(text(x.name,x.type,x.tags,x.description,x.headquarters,x.bookLanguages,x.bookSymbols)).includes(q);
 if(kind==='organisations')return (w.organisations||[]).filter(o=>matches(o)||(o.members||[]).some(m=>matches(people.get(m.characterId)||{})||fold(m.role).includes(q))).map(o=>faction(o,people,items,picking));
 const beasts=kind==='creatures',groups=new Map();
 for(const x of (beasts?groupedCategories(w.creatureCategories):c.history?.chapters)||[]){
  const name=x.name||x.title||'Sin título',[tone,sigil]=beasts?habitat(name):['chronicle','✧'];
  const group={id:x.id,name,tone,sigil,entries:[],...(beasts&&x.color?{color:x.color}:{}),ids:beasts?x.ids:[x.id]};
  for(const id of group.ids)groups.set(id,group);
 }
 const loose={id:'',name:beasts?'Sin categoría':'Sin capítulo',tone:beasts?'plain':'chronicle',sigil:'✦',entries:[]};
 for(const x of w[kind]||[]){
  if(!matches(x))continue;
  const key=beasts?x.categoryId:x.bookChapterId??x.chapterId;
  (groups.get(key)||loose).entries.push(profile(x,kind));
 }
 if(loose.entries.length||!groups.size)groups.set('',loose);
 return [...new Set(groups.values())].filter(g=>!q||g.entries.length).map(g=>({...g,pages:pages(g.entries.sort((a,b)=>(beasts?a.rank-b.rank:0)||a.name.localeCompare(b.name,'es')),beasts?'Bestiario':'Crónicas')}));
}
export function encounters(rows,types,states){
 return Object.entries(types).map(([id,t])=>{
  const entries=rows.filter(e=>e.oracleEncounter.type===id).map(e=>{
   const m=e.oracleEncounter,h=m.character;
   return {id:e.id,name:e.name,imageId:e.imageId,meta:states[m.state]||'Preparado',body:e.descriptionMarkdown||e.description,stats:h?text('Nivel '+h.level,h.className,h.hp+' PG'):(m.cards||[]).length+' cartas',entry:e};
  });
  return {id,name:t.label,tone:'stars',sigil:'✧',pages:pages(entries,'Libro del destino')};
 }).filter(g=>g.pages.length);
}
// The two printed faces rotate around the same gutter. Keep the old
// spread mounted until both faces have settled, even when changing tabs.
export function flipSheets(spread,before,forward,single){
 const after=[...spread.children].filter(p=>!p.inert),duration=single?350:510;
 const animations=[];
 function animate(el,frames){
  const a=el.animate(frames,{duration,easing:'cubic-bezier(.36,.03,.24,1)',fill:'both'});
  animations.push(a);
 }
 for(const p of before){p.inert=true;p.setAttribute('aria-hidden','true');spread.append(p);}
 const front=before[forward&&!single?1:0],back=after[forward||single?0:1];
 const dir=forward?-1:1;
 if(single){
  front.style.transformOrigin=forward?'left':'right';
  animate(back,[{filter:'brightness(.67)'},{filter:'brightness(1)'}]);
 }else{
  const fixed=before[forward?0:1];
  fixed.style.zIndex='2';back.style.zIndex='4';
  animate(fixed,[{filter:'brightness(1)'},{filter:'brightness(.76)',offset:.75},{filter:'brightness(.54)'}]);
  animate(after[forward?1:0],[{filter:'brightness(.52)'},{filter:'brightness(.96)',offset:.65},{filter:'brightness(1)'}]);
 }
 const frames=[0,.18,.5,.82,1].map(t=>({
  offset:t,transform:'rotateY('+dir*180*t+'deg) skewY('+dir*Math.sin(t*Math.PI)*1.6+'deg)',
  filter:'brightness('+(1-.27*Math.sin(t*Math.PI))+')'
 }));
 front.style.zIndex='5';animate(front,frames);
 if(!single)animate(back,frames.map(f=>({...f,transform:'rotateY('+dir*180*(f.offset-1)+'deg) skewY('+(-dir)*Math.sin(f.offset*Math.PI)*1.6+'deg)'})));
 let done=false;
 function finish(){
  if(done)return;done=true;
  before.forEach(p=>p.remove());animations.forEach(a=>a.cancel());back.style.zIndex='';
 }
 animations.at(-1).onfinish=finish;
 return finish;
}
function atlas(campaignId,x){
 const kind=x.entry?'entry':({creatures:'creature',characters:'character',organisations:'organisation'})[x.kind];
 if(!kind)return;
 const token=crypto.randomUUID(),here=new URL(location.href),target=new URL('./forja-session.html',here);
 target.searchParams.set('campaign',campaignId);
 target.searchParams.set('mode',here.searchParams.get('mode')==='partida'?'partida':'desarrollador');
 if(here.searchParams.has('scene'))target.searchParams.set('scene',here.searchParams.get('scene'));
 target.searchParams.set('bookMarker',token);
 try{sessionStorage.setItem('forja-marker:'+token,JSON.stringify([kind,x.id]));}
 catch{alert('El navegador no permite preparar el marcador.');return;}
 location.assign(target);
}
function node(tag,cls,value){
 const n=document.createElement(tag);n.className=cls;if(value!=null)n.textContent=value;return n;
}
function button(label,fn,cls=''){
 const b=node('button',cls,label);b.type='button';b.onclick=fn;return b;
}
const books=new WeakMap();
export function showBook(host,groups,{title,key,campaignId,art,open,onGroup,release,focus,picking=false,empty='No hay fichas en esta sección.'}){
 books.get(host)?.();
 const mobile=matchMedia('(max-width:760px)');
 const sheets=[],starts=[];
 for(const g of groups){
  starts.push(sheets.length);
  const list=g.pages.length?[...g.pages]:[{rows:[],heading:title}];
  if(list.length%2&&list.at(-1).rows.length===2){
   const last=list.pop();
   for(const row of last.rows)list.push({...last,rows:[row]});
  }
  for(const p of list)sheets.push({...p,group:g});
  if(list.length%2)sheets.push({group:g,rows:[],end:true,heading:'✦'});
 }
 if(!sheets.length)sheets.push({group:{name:title,sigil:'✧'},rows:[]},{group:{name:title,sigil:'✧'},rows:[],end:true});
 let pos=0;
 try{const [id,i]=JSON.parse(localStorage.getItem('forja-book:'+key)||'[]'),start=starts[groups.findIndex(g=>g.id===id)];
 if(start!=null&&sheets[start+i]?.group===sheets[start].group)pos=start+i;}catch{}
 if(focus){
  const found=sheets.findIndex(s=>s.rows.some(x=>x.kind===focus.kind&&x.id===focus.id)||s.group.id===focus.category||s.group.ids?.includes(focus.category));
  if(found>=0)pos=found;
 }
 const root=node('div','codex'),spread=node('div','cx-spread'),tabs=node('nav','cx-tabs'),foot=node('div','cx-foot'),status=node('span','cx-position');
 tabs.setAttribute('aria-label','Secciones de '+title);status.setAttribute('aria-live','polite');
 const prev=button('‹  Anterior',()=>turn(-1)),next=button('Siguiente  ›',()=>turn(1));
 const step=()=>mobile.matches?1:2;
 let settle;
 function canTurn(direction){
  const dest=pos+step()*direction;
  return !!sheets[mobile.matches&&sheets[dest]?.end?dest+direction:dest];
 }
 function turn(direction){
  let dest=pos+step()*direction;
  if(mobile.matches&&sheets[dest]?.end)dest+=direction;
  if(sheets[dest])paint(dest);
 }
 groups.forEach((g,i)=>{const b=button(g.sigil+'  '+g.name,()=>paint(starts[i]));b.title=g.name;b.dataset.paper=g.tone||'plain';
  const colors=tabColors(g.color);
  if(colors){
   b.classList.add('cx-custom');
   b.style.setProperty('--category',colors.paper);b.style.setProperty('--category-ink',colors.ink);
  }
  tabs.append(b);});
 const favKey='forja-stars:'+JSON.stringify([campaignId,title]);
 let marked=new Set();
 try{marked=new Set(JSON.parse(localStorage.getItem(favKey)||'[]'));}catch{}
 const stars=node('select','cx-stars');stars.setAttribute('aria-label','Ir a una página favorita');
 const pageKey=i=>JSON.stringify([sheets[i].group.id,i-starts[groups.indexOf(sheets[i].group)]]);
 function favorites(){
  const blank=node('option','','Favoritas');blank.value='';stars.replaceChildren(blank);
  sheets.forEach((p,i)=>{
   if(!marked.has(pageKey(i))||p.end)return;
   const o=node('option','',(i+1)+' · '+p.group.name+' · '+(p.rows[0]?.name||p.heading));o.value=String(i);stars.append(o);
  });
  stars.disabled=stars.children.length===1;
 }
 stars.onchange=()=>{if(stars.value!=='')paint(Number(stars.value));stars.value='';};
 favorites();
 const expand=button('⛶',()=>{if(document.fullscreenElement)document.exitFullscreen();else root.requestFullscreen?.();});
 expand.title='Pantalla completa';expand.setAttribute('aria-label',expand.title);expand.hidden=!document.fullscreenEnabled;
 if(picking)foot.append(prev,status,next);else foot.append(stars,prev,status,next,expand);root.append(spread,tabs,foot);host.replaceChildren(root);
 function paint(request,animate=true){
  settle?.();settle=null;
  const before=[...spread.children],old=pos;pos=Math.max(0,Math.min(sheets.length-1,request));pos-=pos%step();if(mobile.matches&&sheets[pos].end)pos--;
  const g=sheets[pos].group,gi=groups.indexOf(g);
  if(gi>=0){
   try{localStorage.setItem('forja-book:'+key,JSON.stringify([g.id,pos-starts[gi]]));}catch{}
   onGroup?.(g);
  }
  release?.();spread.replaceChildren();root.dataset.tone=g.tone||'plain';
  [...tabs.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===gi)));
  const tab=tabs.children[gi];
  if(tab){
   const top=tab.offsetTop,bottom=top+tab.offsetHeight;
   if(top<tabs.scrollTop)tabs.scrollTop=top;
   else if(bottom>tabs.scrollTop+tabs.clientHeight)tabs.scrollTop=bottom-tabs.clientHeight;
  }
  for(let i=pos;i<pos+step();i++){
   const p=sheets[i],page=node('div','cx-paper'),header=node('header','cx-head'),list=node('div','cx-list');
   header.append(node('small','',p.heading||title),node('strong','',g.name));
   if(!picking&&!p.end&&gi>=0){
    const id=pageKey(i),pin=button(marked.has(id)?'★':'☆',()=>{
     if(marked.has(id))marked.delete(id);else marked.add(id);
     pin.textContent=marked.has(id)?'★':'☆';pin.setAttribute('aria-pressed',String(marked.has(id)));
     try{localStorage.setItem(favKey,JSON.stringify([...marked]));}catch{}
     favorites();
    },'cx-pin');
    pin.title='Marcar página como favorita';pin.setAttribute('aria-label',pin.title);pin.setAttribute('aria-pressed',String(marked.has(id)));page.append(pin);
   }
   const side=mobile.matches?'single':i===pos?'left':'right';
   page.dataset.side=side;page.dataset.paper=g.tone||'plain';
   page.onclick=e=>{
    if(e.target.closest('button,a,input,select,textarea'))return;
    turn(side==='single'?(e.clientX<page.getBoundingClientRect().left+page.clientWidth/2?-1:1):side==='left'?-1:1);
   };
   for(const direction of [-1,1]){
    if(!canTurn(direction)||(!mobile.matches&&(side==='left')!==(direction===-1)))continue;
    const edge=button(direction<0?'‹':'›',()=>turn(direction),'cx-edge');
    edge.dataset.edge=direction<0?'left':'right';
    edge.title=direction<0?'Página anterior':'Página siguiente';edge.setAttribute('aria-label',edge.title);page.append(edge);
   }
   page.append(header,list,node('div','cx-num','—   '+(i+1)+'   —'));spread.append(page);
   if(!p.rows.length){
    const fin=node('div','cx-fin',p.end?g.sigil:empty);
    if(p.end){fin.classList.add('cx-medallion');fin.append(node('small','',title));}
    list.append(fin);
   }
   for(const x of p.rows){
    const row=x.id?button('',()=>{if(document.fullscreenElement===root)document.exitFullscreen();open(x);},'cx-row'):node('div','cx-row');
    const pic=node('span','cx-art'),copy=node('span','cx-copy');
    pic.append(node('span','cx-seal',g.sigil));
    copy.append(node('strong','',x.name||'Sin nombre'));
    for(const [cls,val] of [['cx-meta',x.meta],['cx-body',x.body],['cx-stats',x.stats]])if(val)copy.append(node('span',cls,val));
    row.append(pic,copy);row.title=x.name||'Abrir ficha';
    const wrap=node('div','cx-entry');wrap.dataset.motif=g.sigil||'✦';wrap.append(row);
    if(!picking&&campaignId&&x.id&&(x.entry||x.kind!=='organisations'||x.stats)){
     const place=button('⌖ Atlas',()=>atlas(campaignId,x),'cx-atlas');
     place.title='Colocar en el Atlas · '+x.name;place.setAttribute('aria-label',place.title);wrap.append(place);
    }
    list.append(wrap);art(pic,x);
   }
  }
  prev.disabled=!canTurn(-1);next.disabled=!canTurn(1);
  status.textContent=title+'   ·   '+(pos+1)+(step()===2?'–'+(pos+2):'')+' / '+sheets.length;
  if(animate&&old!==pos&&before.length===step()&&spread.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   settle=flipSheets(spread,before,pos>old,mobile.matches);
  }
 }
 const resize=()=>paint(pos,false);mobile.addEventListener('change',resize);
 books.set(host,()=>{settle?.();mobile.removeEventListener('change',resize);});
 root.tabIndex=0;root.onkeydown=e=>{if(e.target.tagName==='SELECT')return;if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();turn(e.key==='ArrowRight'?1:-1);}};
 paint(pos,false);
}
export function closeBook(host){books.get(host)?.();books.delete(host);}
