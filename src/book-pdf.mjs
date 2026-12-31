import {orderedLevels,effectiveParents} from './organisation-model.mjs';
import {TYPES,encounterMeta} from './oracle-model.mjs?v=portrait-10';
import {readCandidateMedia,readLibraryCampaign} from './forja-db.mjs';
import {volumes} from './world-book.mjs?v=difficulty-1';
import {fichaFields,getField} from './ficha-model.mjs';
import {rewards} from './level-rewards.mjs';

// Each A4 leaf is painted with local fonts. A searchable Latin text layer sits behind it.
function bind(pages){
 const chunks=[],offsets=[0],encoder=new TextEncoder();
 let length=0;
 function put(value){
  const bytes=typeof value==='string'?encoder.encode(value):value;
  chunks.push(bytes);length+=bytes.size??bytes.length;
 }
 function obj(n,body){offsets[n]=length;put(n+' 0 obj\n'+body+'\nendobj\n')}
 put('%PDF-1.4\n');
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
 obj(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(4+i*3)+' 0 R').join(' ')+'] >>');
 obj(3,'<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>');
 pages.forEach(({image,text},i)=>{
  const n=4+i*3,stream='q 595 0 0 842 0 0 cm /Leaf Do Q\nBT 3 Tr\n'+text+'ET\n';
  obj(n,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F 3 0 R >> /XObject << /Leaf '+(n+2)+' 0 R >> >> /Contents '+(n+1)+' 0 R >>');
  obj(n+1,'<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
  offsets[n+2]=length;
  put((n+2)+' 0 obj\n<< /Type /XObject /Subtype /Image /Width 1190 /Height 1684 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+image.size+' >>\nstream\n');
  put(image);put('\nendstream\nendobj\n');
 });
 const xref=length;
 put('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 for(const k of offsets.slice(1))put(String(k).padStart(10,'0')+' 00000 n \n');
 put('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(chunks,{type:'application/pdf'});
}
const tones={snow:'#315a80',forest:'#355842',shade:'#27484c',sand:'#95451e',ember:'#8c3224',peak:'#725443',ruin:'#573d72',marsh:'#50572c',prairie:'#875418',sea:'#13556d'};
const ink='#27211f',gold='#ad773c',cream='#f8edd3',center=297.5;
const titles={organisations:'Organizaciones',lore:'Lore',creatures:'Bestiario',both:'Libro del mundo',missions:'Diario de misiones',oracle:'Mesa del Oráculo',all:'Libro de campaña'};
const states={active:'En curso',available:'Disponible',info:'Falta información',undiscovered:'Sin descubrir',completed:'Completada',failed:'Fallida',pending:'Pendiente',locked:'Bloqueado',prepared:'Preparado',used:'Utilizado',archived:'Archivado',draft:'Borrador local'};
const stepStates={...states,completed:'Completado',failed:'Fallido'};
const typeName=e=>TYPES[e.oracleEncounter.type]?.label||'Oráculo';
export function oracleRows(c,drafts={}){
 const rows=(c.entries||[]).filter(e=>e.oracleEncounter);
 for(const type of Object.keys(TYPES)){
  const d=drafts[type]?.draft;
  if(!d||d.type!==type||!Array.isArray(d.cards)||!(d.cards.length||d.name||d.story||d.question||d.character))continue;
  const old=rows.find(e=>e.id===d.id),meta=encounterMeta(d);
  if(old&&old.name===(d.name||'').trim()&&(old.descriptionMarkdown||'')===(d.story||'')&&
   JSON.stringify({...old.oracleEncounter,portrait:null})===JSON.stringify({...meta,portrait:null})&&
   (!d.portrait||d.portrait.imageId===old.imageId||meta.portrait?.catalogId&&meta.portrait.catalogId===old.oracleEncounter.portrait?.catalogId))continue;
  rows.push({name:d.name||'Tirada sin título',descriptionMarkdown:d.story,imageId:d.portrait?.imageId,oracleEncounter:{...meta,state:'draft'}});
 }
 return rows.sort((a,b)=>typeName(a).localeCompare(typeName(b),'es'));
}
export async function makeBook(c,kind,privateNotes,portrait,progress=()=>{},drafts={}){
 const canvas=document.createElement('canvas');canvas.width=1190;canvas.height=1684;
 const g=canvas.getContext('2d',{alpha:false});g.scale(2,2);
 const pages=[],index=[],chapters=['both','lore','all'].includes(kind)?c.forjaLore?.chapters||[]:[];
 const groups=['both','creatures','all'].includes(kind)?volumes(c,'creatures').filter(a=>a.entries.length):[];
 const organisations=['organisations','all'].includes(kind)?c.world?.organisations||[]:[];
 const missions=['missions','all'].includes(kind)?[...(c.diary?.missions||[])].sort((a,b)=>(a.order??Infinity)-(b.order??Infinity)):[];
 const oracle=['oracle','all'].includes(kind)?oracleRows(c,drafts):[];
 const creatures=new Map((c.world?.creatures||[]).map(x=>[x.id,x]));
 if(!chapters.length&&!groups.length&&!missions.length&&!oracle.length&&!organisations.length)throw Error('El libro seleccionado está vacío.');
 let y,accent,header,text,missing=0;
 function font(size,bold){g.font=(bold?'bold ':'')+size+'px Georgia, "Times New Roman", serif'}
 function print(str,x,base,size,color,bold=false,align='left',max=479){
  font(size,bold);g.fillStyle=color;g.textAlign=align;
  let value=String(str);
  const width=Math.min(max,g.measureText(value).width);
  g.fillText(value,x,base,max);
  const left=x-(align==='center'?width/2:align==='right'?width:0);
  const hex=Array.from(value.replace(/[–—]/g,'-').replace(/[“”]/g,'"').replace(/’/g,"'"),ch=>Math.min(255,ch.codePointAt(0)>255?32:ch.codePointAt(0)).toString(16).padStart(2,'0')).join('');
  text+='/F '+size+' Tf 1 0 0 1 '+left.toFixed(2)+' '+(842-base).toFixed(2)+' Tm <'+hex+'> Tj\n';
 }
 function rule(top){
  g.fillStyle=gold;g.fillRect(56,top,483,.65);
  g.save();g.translate(center,top);g.rotate(Math.PI/4);g.fillRect(-3,-3,6,6);g.restore();
 }
 function leaf(cover=false){
  text='';y=111;
  const wash=g.createLinearGradient(0,0,595,842);
  wash.addColorStop(0,cover?'#183d40':'#f6ead1');wash.addColorStop(.52,cover?'#102f33':'#fffaf0');wash.addColorStop(1,cover?'#091b23':'#eee1c5');
  g.fillStyle=wash;g.fillRect(0,0,595,842);
  g.strokeStyle=gold;
  for(const pad of [22,26])g.strokeRect(pad,pad,595-pad*2,842-pad*2);
  for(const x of [26,569])for(const yy of [26,816]){
   g.save();g.translate(x,yy);g.rotate(Math.PI/4);g.fillStyle=gold;g.fillRect(-6,-6,12,12);g.restore();
  }
  if(cover)return;
  print(header.toUpperCase(),center,58,12,accent,true,'center');rule(74);rule(773);
  print(c.campaignName||'La Forja del Narrador',56,798,11,accent,false,'left',390);
  print(pages.length+1,539,798,12,accent,true,'right');
 }
 async function finish(){
  const image=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.92));
  if(!image)throw Error('No se pudo preparar la página.');
  pages.push({image,text});progress(pages.length);
 }
 async function room(space){if(y+space>763){await finish();leaf()}}
 function wrap(value,size,bold,width=479){
  font(size,bold);
  const lines=[];
  for(const p of String(value).split(/\r?\n/)){
   let row='';
   for(const word of p.trim().split(/\s+/)){
    const candidate=row?row+' '+word:word;
    if(g.measureText(candidate).width<=width){row=candidate;continue}
    if(row)lines.push(row);
    row='';
    for(const ch of word){
     if(g.measureText(row+ch).width>width){lines.push(row);row=''}
     row+=ch;
    }
   }
   lines.push(row);
  }
  return lines;
 }
 async function paragraph(value,size=13,bold=false,color=ink){
  const step=Math.ceil(size*1.43);
  for(const line of wrap(value,size,bold)){
   await room(5);print(line,58,y,size,color,bold);y+=line?step:step*.6;
  }
  y+=6;
 }
 async function section(label,value){
  if(!String(value??'').trim())return;
  await room(36);print(label.toUpperCase(),58,y,10,accent,true);y+=19;await paragraph(value);
 }
 async function picture(id){
  if(id)await room(166);
   if(id){
    let img;
    try{
     img=await portrait(id);

     const k=Math.min(475/img.width,150/img.height),w=img.width*k,h=img.height*k;
     g.drawImage(img,center-w/2,y,w,h);g.strokeStyle=gold;g.strokeRect(center-w/2-3,y-3,w+6,h+6);y+=h+24;
    }catch{missing++}finally{img?.close?.()}
   }
 }
 const title=titles[kind];
 leaf(true);
 print('L A   F O R J A   D E L   N A R R A D O R',center,106,12,'#e1bf80',true,'center');
 g.save();g.translate(center,279);g.strokeStyle='#d5b275';
 for(const r of [62,70,94]){g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.stroke()}
 for(let i=0;i<16;i++){
  g.beginPath();g.moveTo(-7,0);g.lineTo(0,i%4?i%2?54:81:112);g.lineTo(7,0);
  g.fillStyle=i%2?'#97723d':'#ebcf91';g.fill();g.stroke();g.rotate(Math.PI/8);
 }
 g.restore();rule(427);print(title,center,498,46,cream,true,'center');rule(536);
 const name=wrap(c.campaignName||'Campaña',22,false);
 name.forEach((v,i)=>print(v,center,594+i*Math.min(30,120/name.length),22,cream,false,'center'));
 print(privateNotes?'EDICIÓN DEL NARRADOR   ·   NOTAS PRIVADAS':'CRÓNICAS DE CAMPAÑA',center,768,11,'#e1bf80',true,'center');
 await finish();
 const sections=[...chapters.map(a=>a.title||'Sin título'),...groups.map(a=>'Bestiario · '+a.name),
  ...organisations.map(o=>'Organización · '+o.name),
  ...missions.map(m=>(states[m.status]||'Sin estado')+' · '+m.title),
  ...oracle.map(e=>typeName(e)+' · '+(states[e.oracleEncounter.state]||'Preparado')+' · '+e.name)];
 const count=Math.ceil(sections.length/20);
 for(let i=0;i<count;i++)pages.push(null);
 accent='#71382e';
 for(const [i,ch] of chapters.entries()){
  index.push(pages.length+1);header='Lore   /   Capítulo '+(i+1);leaf();
  await paragraph(ch.title||'Sin título',28,true,accent);
  await paragraph(ch.body||'',15);await finish();
 }
 for(const group of groups){
  index.push(pages.length+1);header='Bestiario   /   '+group.name;accent=tones[group.tone]||'#684022';
  for(const entry of group.entries){
   const x=creatures.get(entry.id);
   leaf();await paragraph(entry.name,26,true,accent);await paragraph(entry.meta,13,true);
   await picture(entry.imageId);
   if(x.description)await paragraph(x.description,14);
   const fields=fichaFields('creatures',x).filter(f=>!['name','type','description','disposition','loot','personality.fullEnabled'].includes(f.key));
   const stats=[];
   for(const f of fields.filter(f=>f.key.startsWith('stats.'))){
    const val=getField(x,f.key);if(val!=null&&val!=='')stats.push(f.label+' '+val);
   }
   if(stats.length)await paragraph(stats.join('   ·   '),12,true,accent);
   for(const f of fields){
    if(f.key.startsWith('stats.')||f.key==='notes'&&!privateNotes)continue;
    const value=getField(x,f.key);
    await section(f.label,Array.isArray(value)?value.join(', '):f.options?.find(a=>a[0]===value)?.[1]||value);
   }
   await section('Botín',(x.loot||[]).map(a=>[a.quantity,a.name,privateNotes?a.notes:''].filter(Boolean).join(' ')).join('\n'));
   await section('Recompensas · 1d6',rewards(x).map(a=>a.face+' · '+a.name+' — '+a.detail+' ('+a.gold+' po)').join('\n'));
   await finish();
  }
 }
 if(organisations.length){
  const people=new Map((c.world?.characters||[]).map(x=>[x.id,x]));
  const items=new Map((c.entries||[]).map(x=>[x.id,x]));
  const relations={ally:['Aliada','#236454'],neutral:['Neutral','#76532b'],enemy:['Enemiga','#7a3034']};
  const roles={symbol:'Insignia',standard:'Equipo estándar',relic:'Reliquia',rank:'Rango',uniform:'Uniforme',document:'Documento',currency:'Moneda',secret:'Secreto',other:'Patrimonio'};
  for(const o of organisations){
   const [label,color]=relations[o.bookRelation]||relations.neutral;
   accent=color;header='Organizaciones   /   '+o.name;
   index.push(pages.length+1);leaf();
   await paragraph(o.name,26,true,accent);
   await paragraph([label,o.headquarters].filter(Boolean).join('   ·   '),14,true,accent);
   await picture(o.imageId);
   await section('Fundación y propósito',o.description);
   await section('Objetivos',o.goals);
   await section('Relación con el grupo',o.attitude);
   const levels=orderedLevels(o),members=o.members||[];
   const names=new Map(members.map(m=>[m.id,people.get(m.characterId)?.name||m.role||'Miembro sin ficha']));
   const byLevel=new Map(levels.map(l=>[l.id,[]])),other=[];
   for(const member of members)(byLevel.get(member.levelId)||other).push(member);
   if(other.length)levels.push({name:'Sin rango'});
   for(const level of levels){
    const rows=byLevel.get(level.id)||other;
    await room(rows[0]&&people.get(rows[0].characterId)?.imageId?245:82);
    await paragraph('Jerarquía · '+level.name,17,true,accent);
    for(const member of rows){
     const person=people.get(member.characterId),name=names.get(member.id);
     await room(person?.imageId?205:45);
     await paragraph([name,member.role!==name&&member.role].filter(Boolean).join(' · '),14,true);
     await picture(person?.imageId);
     const parents=effectiveParents(o,member).map(id=>names.get(id)).filter(Boolean);
     if(parents.length)await paragraph('Responde a '+parents.join(', '),12,true,accent);
     if(person?.description)await paragraph(person.description);
    }
   }
   const objects=(o.objects||[]).filter(x=>privateNotes||x.relationship!=='secret');
   if(objects.length){await room(84);await paragraph('Objetos y patrimonio',17,true,accent)}
   for(const link of objects){
    const item=items.get(link.notebookEntryId);
    await room(item?.imageId?205:45);
    await paragraph((roles[link.relationship]||'Objeto')+' · '+(item?.name||'Sin ficha'),14,true);
    await picture(item?.imageId);
    if(item?.descriptionMarkdown||item?.description)await paragraph(item.descriptionMarkdown||item.description);
    await section('Finalidad',link.purpose);
    await section('Asignado a',(link.memberIds||[]).map(id=>names.get(id)).filter(Boolean).join(', '));
    if(privateNotes){await section('Cómo encontrarlo',link.finding);await section('Notas del objeto',link.notes)}
   }
   await section('Idiomas',o.bookLanguages);
   await section('Símbolos y emblemas',o.bookSymbols);
   if(privateNotes)await section('Notas del DM',o.notes);
   await finish();
  }
 }
 for(const m of missions){
  const steps=(m.milestones||[]).filter(h=>privateNotes||!h.secret),done=steps.filter(h=>h.status==='completed').length;
  const chapter=c.history?.chapters?.find(ch=>ch.id===m.chapterId)?.title;
  accent=({failed:'#89362c',completed:'#225849',active:'#82481a'})[m.status]||'#454563';
  index.push(pages.length+1);header='Misiones   /   '+(chapter||'Sin capítulo');leaf();
  await paragraph(m.title||'Sin título',26,true,accent);
  await paragraph([({main:'Principal',secondary:'Secundaria',task:'Tarea'})[m.type],states[m.status]||'Sin estado',c.session?.pinnedMissionIds?.includes(m.id)?'Fijada':''].filter(Boolean).join('   ·   '),14,true,accent);
  if(steps.length){
   await room(40);print((steps.length===m.milestones.length?'Hitos completados   ':'Hitos visibles completados   ')+done+' / '+steps.length,58,y,12,accent,true);
   g.fillStyle='#ded1ba';g.fillRect(58,y+10,479,5);g.fillStyle=accent;g.fillRect(58,y+10,479*done/steps.length,5);y+=40;
  }
  await section('Descripción',m.description);
  await section('Texto para jugadores',m.playerText);
  if(m.status==='info')await section('Información parcial',m.infoText);
  for(const [i,h] of steps.entries()){
   await room(48);
   await paragraph((i+1)+'. '+(h.title||'Hito'),15,true,accent);
   await paragraph([stepStates[h.status]||'Pendiente',h.optional?'Opcional':'',h.secret?'Secreto':''].filter(Boolean).join(' · '),11,true,accent);
   if(h.description)await paragraph(h.description);
   if(h.status==='info')await section('Información parcial',h.infoText);
  }
  await section('Recompensa',m.reward);
  if(privateNotes)await section('Notas del DM',m.notes);
  await finish();
 }
 for(const e of oracle){
  const m=e.oracleEncounter,pc=m.character,stats=e.stats||{},a=e.attack||{};
  accent='#533b67';header='Mesa del Oráculo   /   '+typeName(e);
  index.push(pages.length+1);leaf();
  await paragraph(e.name||'Tirada sin título',26,true,accent);
  await paragraph((states[m.state]||'Preparado')+'   ·   '+(m.cards||[]).length+(m.cards?.length===1?' carta':' cartas'),13,true,accent);
  await picture(e.imageId);
  await section('Pregunta',m.question);
  await section('Relato',e.descriptionMarkdown||e.description);
  if(pc){
   const signed=n=>n>=0?'+'+n:String(n);
   await section('Personaje',[pc.className,pc.vocation,'Nivel '+(stats.level??pc.level),({low:'Fácil',moderate:'Medio',high:'Alto',challenge:'Desafío'})[pc.difficulty]].filter(Boolean).join(' · '));
   await paragraph('PG '+(stats.hp??pc.hp)+' / '+(stats.maxhp??pc.hp)+'   ·   CA '+(stats.ac??pc.ac)+'   ·   VD '+(stats.cr??pc.cr)+'   ·   XP '+(stats.xp??pc.xp),13,true,accent);
   await section(a.name||pc.attackName||'Ataque','Acierto '+signed(a.hitBonus??pc.hitBonus)+' · Daño '+(a.damageDice||pc.damageDice)+signed(a.damageBonus??pc.damageBonus));
  }
  for(const [i,card] of (m.cards||[]).entries()){
   await room(50);await paragraph((i+1)+'. '+(card.context||'Carta')+' · '+(card.title||''),15,true,accent);
   if(card.meaning)await paragraph(card.meaning);
   if(card.interpretation)await section('Interpretación',card.interpretation);
  }
  await section('Recompensas · 1d6',rewards(e).map(a=>a.face+' · '+a.name+' — '+a.detail+' ('+a.gold+' po)').join('\n'));
  await finish();
 }
 const body=pages.splice(1+count);pages.length=1;
 accent='#234a47';header='Índice   /   '+title;
 for(let i=0;i<count;i++){
  leaf();await paragraph('Contenido',27,true,accent);
  sections.slice(i*20,i*20+20).forEach((label,j)=>{
   print(label,58,y,15,ink,false,'left',418);print(index[i*20+j],537,y,14,accent,true,'right');
   g.fillStyle='#ab844954';g.fillRect(58,y+10,479,.6);y+=30;
  });
  await finish();
 }
 return {blob:bind(pages.concat(body)),missing};
}

export function exportBooks(db,id,initial,draft,orgs=[]){
 const dialog=document.createElement('dialog');
 dialog.style.cssText='position:fixed;inset:0;margin:auto;padding:24px;width:min(410px,92vw);box-sizing:border-box;border:1px solid #aa8555;border-radius:14px;background:linear-gradient(145deg,#203235,#141719);color:#f5ebd8;box-shadow:0 12px 64px #0009';
 dialog.innerHTML='<h2 style="font: bold 23px Georgia;color:#f5d399;margin:0 0 16px">Exportar a PDF</h2><label>Contenido <select style="width:100%;margin:6px 0 14px;padding:8px"><option value="lore">Lore · Todos los capítulos</option><option value="creatures">Bestiario · Todos los hábitats</option><option value="organisations">Organizaciones de Mundo</option><option value="both">Libro del mundo · Lore y Bestiario</option><option value="missions">Misiones · Todos los estados</option><option value="oracle">Mesa del Oráculo · Todos los tipos</option><option value="all">Campaña · Los cinco libros</option></select></label><label><input style="width:auto" type="checkbox"> Incluir notas del DM, pistas de objetos e hitos y objetos secretos</label><label style="display:block;margin-top:8px"><input type="checkbox" style="width:auto"> Añadir borradores locales del Oráculo</label><p role="status" style="font-size:13px;color:#d9d4c6">El cuaderno de notas de Lore queda fuera del PDF.</p><div style="display:flex;justify-content:flex-end;gap:8px"><button type="button">Cerrar</button><button type="button" style="background:#e8c486;color:#1c1710;padding:8px 14px;border-radius:6px">Descargar PDF</button></div>';
 const [close,save]=dialog.querySelectorAll('button'),select=dialog.querySelector('select'),notes=dialog.querySelector('input'),status=dialog.querySelector('p');
 const choice=document.createElement('select');
 choice.setAttribute('aria-label','Organización');choice.style.cssText=select.style.cssText;
 choice.add(new Option('Todas las organizaciones',''));
 for(const org of orgs)choice.add(new Option(org.name,org.id));
 select.parentElement.after(choice);
 select.value=initial;
 const local=dialog.querySelectorAll('input')[1];
 select.onchange=()=>{
  choice.hidden=select.value!=='organisations'||!orgs.length;
  notes.parentElement.hidden=['lore','oracle'].includes(select.value);
  local.parentElement.style.display=['all','oracle'].includes(select.value)?'block':'none';
  status.textContent=['all','missions','oracle'].includes(select.value)?'Para el DM. Incluye todos los estados, incluso misiones sin descubrir o tiradas archivadas según el libro elegido.':'El cuaderno de notas de Lore queda fuera del PDF.';
 };select.onchange();
 close.onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 dialog.onkeydown=e=>e.stopPropagation();
 document.body.append(dialog);dialog.showModal();
 save.onclick=async()=>{
  save.disabled=choice.disabled=select.disabled=local.disabled=notes.disabled=true;
  status.textContent='Preparando el libro…';
  try{
   const {profile}=await readLibraryCampaign(db,id);
   const c=profile.campaigns.find(a=>a.id===id);
   if(!c)throw Error('La campaña ya no está disponible.');
   if(select.value==='organisations'&&choice.value){
    const org=c.world?.organisations?.find(x=>x.id===choice.value);
    if(!org)throw Error('Esta organización ya no está disponible.');
    c.world={...c.world,organisations:[org]};
   }
   if(draft)c.forjaLore=structuredClone(draft);
   let done=0;
   const drafts=local.checked&&local.parentElement.style.display==='block'?JSON.parse(localStorage.getItem('forja-oracle-drafts-v1:'+id)||'{}')||{}:{};
   const result=await makeBook(c,select.value,notes.checked&&!notes.parentElement.hidden,async key=>{
    const media=await readCandidateMedia(db,key);
    return createImageBitmap(media.blob);
   },()=>{if(!dialog.open)throw Error('Cancelado');status.textContent='Componiendo página '+(++done)+'…'},drafts);
   if(!dialog.open)return;
   const a=document.createElement('a');a.href=URL.createObjectURL(result.blob);
   a.download=titles[select.value]+' - '+(c.campaignName||'Campaña')+'.pdf';
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
   if(result.missing)status.textContent='PDF generado. Retratos no disponibles en esta copia · '+result.missing;
   else dialog.close();
  }catch(e){status.textContent=e.message}
  finally{save.disabled=choice.disabled=select.disabled=local.disabled=notes.disabled=false}
 };
}
