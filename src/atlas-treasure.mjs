import {rewards} from './level-rewards.mjs';

// Keep the marker and the saved roll untouched when consulting the DM's table.
export function treasureSources(campaign,marker){
 const groups={creatures:campaign.world?.creatures,entries:campaign.entries,markerSheets:campaign.atlas?.markerSheets};
 const sources=[];
 function add(kind,id){
  if(!id)return;
  const item=groups[kind]?.find(v=>v.id===id);
  if(!item?.forjaScale||sources.includes(item))return;
  sources.push(item);
 }
 for(const ref of [marker.appearanceRef,marker.token?.entityRef,marker.entityRef]){
  if(ref&&(!ref.campaignId||ref.campaignId===campaign.id))add(ref.kind,ref.id);
 }
 if(marker.sheetMode==='notebook')add('entries',marker.primaryEntryId);
 if(marker.sheetMode==='internal')add('markerSheets',marker.internalSheetId);
 if(marker.worldRefType==='creature')add('creatures',marker.worldRefId);
 add('entries',marker.primaryEntryId);
 for(const id of marker.relatedEntryIds||[])add('entries',id);
 return sources;
}
export function treasureTable(item){
 const {claimed,roll}=item.forjaScale;
 const rows=claimed?[claimed]:rewards(item);
 return {rows,found:claimed||rows.find(row=>row.face===roll),delivered:!!claimed};
}
export function showTreasure(menu,header,sources,el,back,position,players=[],deliver){
 const box=el('section',null,'atlas-treasure'),nav=el('button','‹ Volver'),title=el('strong','Tesoro · 1d6');
 nav.type='button';nav.onclick=back;
 const bar=el('div');bar.append(nav,title);box.append(bar);
 const body=el('div');menu.replaceChildren(header,box);
 function render(item){
  const {rows,found,delivered}=treasureTable(item);
  const output=el('p'),grid=el('div',null,'treasure-faces');
  output.setAttribute('aria-live','polite');
  let selected=found;
  const give=el('button','Entregar'),recipient=el('select');
  give.type='button';
  function select(row,saved=false){
   selected=row;give.disabled=false;
   for(const b of grid.children)b.setAttribute('aria-pressed',String(Number(b.dataset.face)===row.face));
   output.replaceChildren(el('strong',(delivered?'Entregada':saved?'Guardada':'Consulta')+' · '+row.face+' · '+row.name+' · '+row.gold+' po'),el('span',row.detail));
   position();
  }
  for(const row of rows){
   const b=el('button');b.type='button';b.dataset.face=row.face;
   b.append(el('strong',String(row.face)),el('span',row.name),el('small',row.gold+' po'));
   b.onclick=()=>select(row,found===row);grid.append(b);
  }
  body.replaceChildren(grid,output);
  if(!delivered){
   const roll=el('button','Tirar 1d6 · solo consulta');roll.type='button';
   roll.onclick=()=>select(rows[Math.floor(Math.random()*6)]);body.append(roll);
  }
  if(!delivered&&deliver){
   recipient.setAttribute('aria-label','Destinatario');
   if(players.length>1)recipient.add(new Option('Elige jugador…',''));
   for(const p of players)recipient.add(new Option(p.characterName||p.name,p.id));
   if(players.length===1)give.textContent='Entregar a '+(players[0].characterName||players[0].name);
   give.disabled=!selected;
   give.onclick=async()=>{
    if(!recipient.value){recipient.focus();return}
    const row=selected;box.inert=true;
    try{const saved=await deliver(item,row,recipient.value);sources[sources.indexOf(item)]=saved;render(saved)}
    catch(e){output.textContent=e.message}finally{box.inert=false}
   };
   if(players.length>1)body.append(recipient);
   body.append(players.length?give:el('small','Añade un jugador para entregar.'));
  }
  if(found)select(found,true);
  if(delivered&&found.recipientName)output.append(el('strong','Para '+found.recipientName));
  if(!found)output.textContent='Pulsa el número del dado para ver la recompensa.';
  position();
 }
 if(sources.length>1){
  const picker=el('select');picker.setAttribute('aria-label','Ficha de tesoro');
  sources.forEach((v,i)=>picker.add(new Option(v.name||'Ficha '+(i+1),String(i))));
  picker.onchange=()=>render(sources[picker.selectedIndex]);box.append(picker);
 }else box.append(el('small',sources[0].name||'Recompensas'));
 box.append(body);menu.scrollTop=0;render(sources[0]);nav.focus({preventScroll:true});
}
