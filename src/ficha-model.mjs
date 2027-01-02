import {richDocument} from './rich-description.mjs';
/* Explicit field-level edits. Untouched fields and embedded row IDs survive. */
const check=(v,m)=>{if(!v)throw Error(m);};
const own=(o,k)=>Object.hasOwn(o,k);
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v);
const field=(key,label,type='text',max=8000,options)=>({key,label,type,max,options});
const txt=(key,label,max=8000)=>field(key,label,'text',max);
const area=(key,label,max=8000)=>field(key,label,'area',max);
const choice=(key,label,options)=>field(key,label,'select',0,options);
const stats=['hp','maxhp','ac','speed','initiative','proficiency','str','dex','con','int','wis','cha'].map((k,i)=>field('stats.'+k,['PG actuales','PG máximos','CA','Velocidad','Iniciativa','Competencia','FUE','DES','CON','INT','SAB','CAR'][i],'number'));
const challengeFields=[choice('stats.cr','Valor de desafío (VD)',[['','Sin definir'],['0','0'],['0.125','1/8'],['0.25','1/4'],['0.5','1/2'],...Array.from({length:30},(_,i)=>[String(i+1),String(i+1)])]),{...field('stats.xp','XP de recompensa (opcional)','number'),integer:true,minValue:0,maxValue:100000000}];
const personality=[field('personality.fullEnabled','Personalidad completa','boolean'),field('personality.traits','Rasgos','traits'),choice('personality.voiceRange','Registro de voz',[['','Sin definir'],['high','Agudo'],['neutral','Neutro'],['low','Grave']]),...['speech','conduct','appearance','wants','past','origin','reactionToPlayers','contradictions','emotionalAnchor','entrance','accent','culturalLevel','expressions','bodyLanguage','tics','obsessions'].map((k,i)=>area('personality.'+k,['Habla','Conducta','Aspecto','Deseos','Pasado','Origen','Reacción al grupo','Contradicciones','Ancla emocional','Entrada en escena','Acento','Nivel cultural','Expresiones','Lenguaje corporal','Tics','Obsesiones'][i],3000))];
export const TRAITS=['amable','alegre','inocente','reservado','desconfiado','agresivo','orgulloso','vanidoso','ambicioso','cobarde','valiente','sarcastico','manipulador','compasivo','impulsivo','calculador','supersticioso','leal','cruel','excentrico'];
const currency=[['cp','Cobre'],['sp','Plata'],['gp','Oro'],['ptp','Platino']];
const rarities=[['common','Común'],['rare','Raro'],['ultrarare','Ultrararo'],['legendary','Legendario']];
const list=(key,label,columns)=>({key,label,type:'rows',columns});
const vendor=list('vendorItems','Inventario comercial',[txt('name','Artículo',160),field('priceAmount','Precio','nonnegative'),choice('currency','Moneda',currency),area('description','Descripción')]);
const loot=list('loot','Botín',[txt('name','Objeto',160),field('quantity','Cantidad','quantity'),area('notes','Notas',500)]);
const notes=(key,label)=>list(key,label,[area('text','Texto')]);
const checkTypes=[['','Sin tirada'],['perception','Percepción'],['investigation','Investigación'],['arcana','Arcana'],['history','Historia'],['nature','Naturaleza'],['religion','Religión'],['medicine','Medicina'],['survival','Supervivencia'],['insight','Perspicacia'],['other','Otra prueba']];
const dc=(key,label)=>({...field(key,label,'number'),minValue:0,maxValue:40,integer:true});
const specialLoot=list('loot','Botín',[...loot.columns,choice('checkType','Prueba para obtenerlo',checkTypes),dc('dc','Dificultad del botín')]);
function markerSheetFields(data){
 const kind=data.kind||({secret:'secret',mission:'mission',treasure:'container',chest:'container'}[data.category]);
 if(kind==='secret')return [area('secret.reveal','Revelación'),area('secret.clues','Pistas'),choice('secret.checkType','Prueba del secreto',checkTypes),dc('secret.dc','Dificultad del secreto'),area('secret.success','Resultado del éxito'),area('secret.failure','Resultado del fallo'),field('secret.discovered','Secreto descubierto','boolean')];
 if(kind==='mission')return [choice('mission.status','Estado de la misión',[['notStarted','No iniciada'],['active','Activa'],['completed','Completada'],['failed','Fallida']]),txt('mission.giver','Otorgante',500),area('mission.objective','Objetivo principal'),area('mission.secondary','Objetivos secundarios'),area('mission.reward','Recompensa'),area('mission.notes','Notas de misión'),list('mission.stages','Etapas de la misión',[area('text','Etapa',500),field('done','Completada','boolean')])];
 if(kind==='container')return [...[['cp','Cobre'],['sp','Plata'],['gp','Oro'],['pp','Platino']].map(([key,label])=>field('container.'+key,label,'nonnegative')),field('container.locked','Cerrado con llave','boolean'),dc('container.lockDc','Dificultad de apertura'),txt('container.key','Llave',500),field('container.trapped','Tiene trampa','boolean'),choice('container.trapCheck','Prueba de trampa',checkTypes),dc('container.trapDc','Dificultad para detectar'),area('container.trapEffect','Efecto de la trampa'),dc('container.disarmDc','Dificultad para desactivar')];
 return [];
}
export function fichaFields(kind,data){
 const base=[txt('name','Nombre',500)];
 if(kind==='entries'){
  const fields=[...base,field('richText','Descripción (sustitución explícita por texto)','rich',100000),field('richHtml','Descripción enriquecida','richHtml',400000),area('communication','Comunicación',3000),...personality,vendor,notes('journal','Diario de la ficha')];
  if(data.type==='locations')fields.push(list('obtainableItems','Objetos disponibles',[txt('name','Objeto',160),choice('rarity','Rareza',rarities),area('how','Cómo obtenerlo')]));
  else fields.push(notes('consumables','Consumibles'));
  if(data.type==='creatures')fields.push(...stats.filter(f=>f.key!=='stats.proficiency'),...challengeFields);
  if(data.type==='things')for(const [k,l] of [['location','Localización'],['lore','Historia y saber'],['abilities','Propiedades']])fields.push(notes('thingDetails.'+k,l));
  return fields;
 }
 if(['characters','creatures','markerSheets'].includes(kind))return [...base,...(kind==='characters'?[txt('bookChapterId','Capítulo',300)]:[]),txt('type','Tipo / linaje',100),txt('tags','Etiquetas',300),area('description','Descripción'),choice('disposition','Actitud',[['neutral','Neutral'],['ally','Aliado'],['enemy','Enemigo']]),area('communication','Comunicación',3000),...personality,...stats,...challengeFields,...['modifiers','abilities','combatStyle','nonAggression','actions','reactions','notes'].map((k,i)=>area(k,['Modificadores','Habilidades','Estilo de combate','No agresión','Acciones','Reacciones','Notas DM'][i])),kind==='markerSheets'?specialLoot:loot,...(kind==='markerSheets'?[vendor,...markerSheetFields(data)]:[])];
 if(kind==='players')return [txt('name','Nombre',100),txt('characterName','Personaje del jugador',100),area('objective','Objetivo',250),txt('attack.name','Ataque',80),field('attack.hitBonus','Acierto','number'),txt('attack.damageDice','Dados de daño',10),field('attack.damageBonus','Daño adicional','number'),txt('role','Clase / rol',120),field('active','Jugador activo','boolean'),area('description','Descripción del personaje'),area('equipment','Equipo y pertenencias'),area('notes','Notas privadas',5000),area('personalObjects','Objetos personales · aspecto, vínculo y recuerdo',5000),{...field('stats.level','Nivel','number'),integer:true,minValue:1,maxValue:100},...stats.filter(f=>f.key!=='stats.proficiency'),choice('imageFit','Ajuste del retrato',[['cover','Rellenar'],['contain','Contener']]),{...field('imageFocusX','Encuadre horizontal (%)','number'),minValue:0,maxValue:100,requiredNumber:true},{...field('imageFocusY','Encuadre vertical (%)','number'),minValue:0,maxValue:100,requiredNumber:true}];
 if(kind==='organisations')return [...base,area('description','Descripción'),txt('headquarters','Sede',500),area('goals','Objetivos'),choice('bookRelation','Relación con el grupo',[['neutral','Neutral'],['ally','Aliada'],['enemy','Enemiga']]),area('attitude','Notas sobre la relación',1000),area('bookLanguages','Idiomas',3000),area('bookSymbols','Símbolos y emblemas',3000),area('notes','Notas DM')];
 if(kind==='creatureCategories')return [...base,field('color','Color','color')];
 if(kind==='organisation.members')return [txt('role','Cargo',140)];
 if(kind==='organisation.hierarchyLevels')return [txt('name','Nivel',100)];
 if(kind==='organisation.objects')return [choice('relationship','Relación',['symbol','standard','relic','rank','uniform','document','currency','secret','other'].map(x=>[x,x])),area('purpose','Finalidad',3000),area('finding','Cómo encontrarlo',3000),area('notes','Notas',3000)];
 return [];
}
export function getField(data,key){
 if(key==='richText')return data.descriptionMarkdown??data.description??'';
 return key.split('.').reduce((v,k)=>v?.[k],data);
}
function setField(data,key,value){
 const path=key.split('.');let o=data;
 for(const k of path.slice(0,-1)){if(o[k]===null||o[k]===undefined)o[k]={};check(plain(o[k]),'Invalid existing object '+k);o=o[k];}
 o[path.at(-1)]=value;
}
function checked(f,v){
 if(f.type==='boolean'){check(typeof v==='boolean','Invalid boolean');return v;}
 if(['number','nonnegative','quantity'].includes(f.type)){
  check((f.type==='number'&&v===''&&!f.requiredNumber)||(typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=100000000&&(f.type==='number'||v>=0)&&(f.type!=='quantity'||Number.isInteger(v)&&v>=1)&&(f.minValue===undefined||v>=f.minValue)&&(f.maxValue===undefined||v<=f.maxValue)&&(!f.integer||Number.isInteger(v))),'Invalid number: '+f.label);return v;
 }
 if(f.type==='traits'){check(Array.isArray(v)&&v.length<=20&&new Set(v).size===v.length&&v.every(x=>TRAITS.includes(x)),'Invalid traits');return [...v];}
 check(typeof v==='string'&&v.length<=(f.max||100000),'Invalid text: '+f.label);
 if(f.key==='name')check(v.trim(),'Nombre obligatorio');
 if(f.type==='select')check(f.options.some(([x])=>x===v),'Invalid option: '+f.label);
 if(f.type==='color')check(/^#[0-9a-f]{6}$/i.test(v),'Invalid color');
 return v;
}
function htmlText(s){return s?'<p>'+s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])).replace(/\n/g,'<br>')+'</p>':'';}
function rows(old,f,ops,now){
 check(Array.isArray(ops)&&ops.length<=2000,'Invalid row operations');
 check(old===undefined||Array.isArray(old),'Invalid existing list');
 const out=structuredClone(old||[]),seen=new Set();
 for(const r of out){check(plain(r)&&typeof r.id==='string'&&r.id&&!seen.has(r.id),'Existing list needs manual migration');seen.add(r.id);}
 for(const op of ops){
  check(plain(op)&&typeof op.id==='string'&&op.id&&op.id.length<=200,'Invalid row ID');
  const index=out.findIndex(r=>r.id===op.id);
  if(op.action==='remove'){check(index>=0,'Unknown row');out.splice(index,1);continue;}
  check(['add','edit'].includes(op.action)&&plain(op.patch),'Invalid row operation');
  check(op.action==='add'?index<0&&!seen.has(op.id):index>=0,'Invalid row identity');
  const row=op.action==='add'?{id:op.id}:out[index];
  for(const [k,v] of Object.entries(op.patch)){const col=f.columns.find(c=>c.key===k);check(col,'Unknown row field');row[k]=checked(col,v);}
  if(op.action==='add'){
   for(const col of f.columns)check(own(row,col.key),'Missing new row field');
   if(f.key==='journal')row.createdAt=now;
   if(f.key==='obtainableItems')row.relatedId='';
   out.push(row);seen.add(row.id);
  }
  check(!own(row,'name')||typeof row.name==='string'&&row.name.trim(),'Nombre obligatorio');
  check(!own(row,'text')||typeof row.text==='string'&&row.text.trim(),'Texto obligatorio');
 }
 check(out.length<=2000,'List limit exceeded');return out;
}
export function patchFicha(kind,data,patch,now){
 check(plain(data)&&plain(patch)&&typeof now==='string','Invalid edit');
 check(!(own(patch,'richText')&&own(patch,'richHtml')),'Conflicting description formats');
 const next=structuredClone(data),fields=fichaFields(kind,data);
 for(const [k,v] of Object.entries(patch)){
  const f=fields.find(x=>x.key===k);check(f,'Field not editable: '+k);
  if(f.type==='richHtml'){
   const rich=richDocument(v);next.descriptionHtml=rich.html;next.descriptionMarkdown=rich.markdown;if(own(data,'description'))next.description=rich.markdown;
  }else if(f.type==='rich'){
   const text=checked(f,v);next.descriptionMarkdown=text;next.descriptionHtml=htmlText(text);if(own(data,'description'))next.description=text;
  }else if(f.type==='rows')setField(next,k,rows(getField(data,k),f,v,now));
  else setField(next,k,checked(f,v));
 }
 if(Object.keys(patch).length&&own(data,'updatedAt'))next.updatedAt=now;
 return next;
}
