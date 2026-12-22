// Private campaign notebook. No entries, world records or player data are changed.
export const NOTE_TYPES=[['idea','Idea'],['note','Nota'],['task','Tarea']];
export const START_CHAPTERS=[['world','El mundo'],['history','Historia y orígenes'],['events','Acontecimientos principales'],['cultures','Culturas y facciones'],['relics','Objetos y reliquias'],['mysteries','Mitos y secretos']];
export function emptyLore(){return {version:1,chapters:START_CHAPTERS.map(([id,title])=>({id,title,body:''})),notes:[]};}
export function validateLore(value){
 const d=value??emptyLore();
 if(d.version!==1||!Array.isArray(d.chapters)||!Array.isArray(d.notes)||d.chapters.length>500||d.notes.length>5000)throw Error('Libro de campaña no válido');
 const ids=new Set(),str=(s,max)=>typeof s==='string'&&s.length<=max;
 function identity(x,isChapter=false){if(!x||!str(x.id,100)||!x.id||ids.has(x.id)||typeof x.title!=='string'||typeof x.body!=='string'||(isChapter&&(!str(x.title,200)||!str(x.body,200000))))throw Error('Página o nota no válida');ids.add(x.id);}
 for(const c of d.chapters)identity(c,true);
 for(const n of d.notes){identity(n);if(!NOTE_TYPES.some(([id])=>id===n.type)||typeof n.done!=='boolean'||typeof n.pinned!=='boolean'||!Number.isSafeInteger(n.updatedAt)||n.updatedAt<0)throw Error('Nota no válida');}
 return structuredClone(d);
}
export function loreMatches(item,q){if(!q.trim())return true;const normalize=v=>String(v||'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('es');return normalize(item.title+' '+item.body).includes(normalize(q.trim()));}
export function filteredNotes(notes,filter,q=''){return notes.filter(n=>(filter==='all'||filter==='pending'&&n.type==='task'&&!n.done||filter==='done'&&n.type==='task'&&n.done||n.type===filter)&&loreMatches(n,q)).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.updatedAt-a.updatedAt);}
