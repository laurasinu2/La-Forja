import {cycle,seasons,moons,skies} from './world-cycle.mjs';
function el(tag,txt='',cls=''){const e=document.createElement(tag);e.className=cls;e.textContent=txt;return e}
function choose(label,entries,value,host){
 const row=el('label',label),s=el('select');
 for(const [id,title] of entries)s.add(new Option(title,id));
 s.value=String(value??'');row.append(s);host.append(row);return s;
}
export function editCycle(c,scene,save){
 const doc=scene.forjaLighting||{},cfg=doc.worldCycle||{},state=cycle(c,doc);
 const box=el('dialog','','daily-dialog'),body=el('div','','daily-body'),head=el('header'),exit=el('button','Cerrar ×');
 head.append(el('strong','Mundo vivo · '+scene.name),exit);exit.onclick=()=>box.close();
 box.onkeydown=e=>e.stopPropagation();box.onclose=()=>box.remove();box.append(head,body);
 const summary=el('strong',seasons[state.season]+' · '+moons[state.moon]+' · '+skies[state.weather]);
 const settings=el('div','','cycle-grid');body.append(summary,settings);
 const sky=choose('Clima',[['auto','Según la estación'],...skies.entries()],cfg.weather??0,settings);
 const seasonal=choose('Duración del día',[[0,'Horario de campaña'],[1,'Según la estación']],cfg.seasonal?1:0,settings);
 body.append(el('small','El año se divide en cuatro estaciones. En verano amanece una hora antes y anochece una hora después. En invierno ocurre lo contrario. La luna completa un ciclo cada 28 días.'));
 function group(label){const details=el('details'),g=el('div','','cycle-grid');details.append(el('summary',label),g);body.append(details);return g}
 const maps=group('Fondos por estación o suceso');
 const sources=[['','Fondo original'],...c.atlas.scenes.filter(s=>s.id!==scene.id&&s.imageId).map(s=>[s.id,s.name])];
 const versions=seasons.map((name,i)=>choose(name,sources,cfg.maps?.[i],maps));
 const event=choose('Suceso de historia',[['','Ninguno'],...(c.history?.events||[]).map(e=>[e.id,e.title||e.name||e.id])],cfg.eventId,maps);
 const after=choose('Fondo tras el suceso',sources,cfg.after,maps);
 maps.parentElement.append(el('small','Solo cambia la imagen. Se conservan las posiciones y la niebla. Elige mapas con la misma distribución. El suceso tiene prioridad.'));
 const conditions=group('Aparición de criaturas, rituales y encuentros');
 const rules=structuredClone(cfg.rules||[]);
 const marker=choose('Marcador de la escena',[['','Elige un marcador'],...(scene.markers||[]).map(m=>[m.id,m.name||m.alias||'Marcador'])],'',conditions);
 const controls=['season','moon','weather'].map((k,i)=>choose(['Estación','Fase lunar','Clima'][i],[['','Cualquiera'],...[seasons,moons,skies][i].entries()],'',conditions));
 const list=el('small');conditions.parentElement.append(list);
 function describe(){list.textContent=rules.map(r=>scene.markers?.find(m=>m.id===r.id)?.name).filter(Boolean).join(' · ')||'Sin restricciones. Elige «Cualquiera» en los tres campos para eliminar un filtro.'}
 marker.onchange=()=>{
  const rule=rules.find(r=>r.id===marker.value);
  controls.forEach((s,i)=>{s.disabled=!marker.value;s.value=rule?.[['season','moon','weather'][i]]??''});
 };
 for(const s of controls)s.onchange=()=>{
  const id=marker.value,i=rules.findIndex(r=>r.id===id);if(i>=0)rules.splice(i,1);
  const [season,moon,weather]=controls.map(x=>x.value===''?null:Number(x.value));
  if([season,moon,weather].some(v=>v!==null))rules.push({id,season,moon,weather});describe();
 };
 marker.onchange();describe();
 const submit=el('button','Guardar ambiente','gold'),msg=el('div','','daily-msg');body.append(submit,msg);
 submit.onclick=async()=>{
  submit.disabled=true;
  try{
   const next={weather:sky.value,seasonal:seasonal.value==='1',maps:versions.map(x=>x.value),eventId:event.value,after:after.value,rules};
   if(await save(next))box.close();else msg.textContent='No se pudo guardar el ambiente.';
  }finally{submit.disabled=false}
 };
 document.body.append(box);box.showModal();
}
