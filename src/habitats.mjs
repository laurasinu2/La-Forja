export const habitats=['Bosque','Bosque sombrío','Nieve','Montañas','Desierto','Pantano','Cueva/ruinas','Praderas','Selva','Costa','Océano','Ciudades','Subterráneo','Volcánico','Planos mágicos','Cualquier entorno'];
const fold=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').trim().replace(/\s+/g,' ').toLowerCase();
const byName=new Map(habitats.map(h=>[fold(h),h]));
const aliases=new Map(Object.entries({mar:10,mares:10,prado:7,pradera:7,prados:7,cueva:6,cuevas:6,'cuevas/ruinas':6,montana:3,ciudad:11}));
export const categoryName=s=>byName.get(fold(s))??s;
export const environment=s=>byName.get(fold(s))??habitats[aliases.get(fold(s))];
// Group legacy spellings for display only. Keep the original foreign keys.
export function groupedCategories(rows=[]){
 const groups=new Map();
 for(const row of rows){
  const name=categoryName(row.name),key=byName.has(fold(name))?name:row.id;
  if(!groups.has(key))groups.set(key,{...row,name,ids:[]});
  groups.get(key).ids.push(row.id);
 }
 return [...groups.values()];
}
