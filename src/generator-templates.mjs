import {weightedPick} from './generator-engine.mjs';
const table=(...rows)=>rows.map(([value,weight=1,when])=>({value,weight,when}));
const choose=rows=>(c,r)=>weightedPick(rows,r,c);
const ancestry=table(['Humano',5],['Enano',2],['Elfo',2],['Mediano',2],['Gnomo',1]);
const jobs=table(['Artesano',5],['Mercader',4],['Guardián',3],['Erudito',2],['Explorador',3],['Aprendiz',2]);
const names={Humano:table(['Iria',2],['Darel',2],['Mara',2],['Nerio']),Enano:table(['Brunna',2],['Dorgal',2],['Kelda']),Elfo:table(['Lethia',2],['Sael',2],['Nivren']),Mediano:table(['Pim',2],['Tessa',2],['Nilo']),Gnomo:table(['Fenn',2],['Nessa',2],['Tovin'])};
const surnames=table(['del Olmo',2],['Piedraluz',2],['Velaumbría'],['del Vado',2],['Cantosal'],['Riscocobre']);
const motives=table(['Pagar una deuda sin comprometer a su familia',3],['Conseguir un oficio independiente',3],['Recuperar la confianza de un antiguo aliado',2],['Proteger un lugar que considera suyo',3]);
const problems=table(['Un encargo no ha llegado a su destino',3],['Alguien conoce un secreto que preferiría ocultar',2],['Una promesa entra en conflicto con sus obligaciones',3],['Los suministros se han encarecido',2,c=>['Mercader','Artesano'].includes(c.job)]);
export const TEMPLATES=Object.freeze({
 character:{id:'character',label:'Personaje (plantilla inicial)',kind:'characters',fields:[
  {key:'ancestry',label:'Linaje',generate:choose(ancestry),validate:v=>Object.hasOwn(names,v)},
  {key:'name',label:'Nombre',max:120,generate:(c,r)=>weightedPick(names[c.ancestry],r)+' '+weightedPick(surnames,r)},
  {key:'job',label:'Oficio',generate:choose(jobs)},
  {key:'disposition',label:'Actitud',generate:choose(table(['neutral',6],['ally',3],['enemy',1])),validate:v=>['neutral','ally','enemy'].includes(v)},
  {key:'motive',label:'Motivación',generate:choose(motives)},
  {key:'problem',label:'Conflicto',generate:choose(problems),validate:(v,c)=>v!=='Los suministros se han encarecido'||['Mercader','Artesano'].includes(c.job)},
  {key:'description',label:'Descripción',max:8000,generate:c=>c.name+' es '+c.job.toLocaleLowerCase('es')+' de linaje '+c.ancestry.toLocaleLowerCase('es')+'. '+(c.locationLabel?'Tiene vínculos con '+c.locationLabel+'. ':'')+(c.organisationLabel?'Mantiene contacto con '+c.organisationLabel+'. ':'')+'Su objetivo es '+c.motive.toLocaleLowerCase('es')+'. Problema actual: '+c.problem+'.'}
 ]},
 settlement:{id:'settlement',label:'Localización (plantilla inicial)',kind:'entries',fields:[
  {key:'name',label:'Nombre',max:120,generate:choose(table(['Valdemimbre',2],['Puente de la Sal',2],['Risco del Alba'],['Fuente de Cobre'],['Vado de las Garzas']))},
  {key:'size',label:'Tamaño',generate:choose(table(['Aldea',5],['Pueblo',4],['Ciudad',1])),validate:v=>['Aldea','Pueblo','Ciudad'].includes(v)},
  {key:'economy',label:'Actividad principal',generate:choose(table(['Cultivos y molinos',4],['Comercio fluvial',3],['Canteras y talleres',3],['Mercado de caravanas',2,c=>c.size!=='Aldea'])),validate:(v,c)=>v!=='Mercado de caravanas'||c.size!=='Aldea'},
  {key:'conflict',label:'Problema local',generate:choose(table(['Disputa por el uso de una ruta',3],['Escasez estacional de suministros',3],['Un acuerdo comercial en peligro',2]))},
  {key:'description',label:'Descripción',max:8000,generate:c=>c.name+' es '+c.size.toLocaleLowerCase('es')+(c.locationLabel?' dentro de '+c.locationLabel:'')+'. Su actividad principal: '+c.economy+'. Problema local: '+c.conflict+'.'+(c.organisationLabel?' Mantiene vínculos con '+c.organisationLabel+'.':'')}
 ]}
});
export function templateFor(id){if(!Object.hasOwn(TEMPLATES,id))throw Error('Unknown template');return TEMPLATES[id];}
