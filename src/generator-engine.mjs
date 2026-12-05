/* Original procedural engine. No network calls, AI, or campaign writes. */
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const clone=v=>structuredClone(v);
export function seedRandom(seed){
 check(typeof seed==='string'&&seed.length<=1024,'Invalid seed');
 let h=2166136261;for(let i=0;i<seed.length;i++){h^=seed.charCodeAt(i);h=Math.imul(h,16777619);}
 return ()=>{h=(h+0x6d2b79f5)|0;let t=Math.imul(h^(h>>>15),1|h);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296;};
}
export function weightedPick(rows,random,context={}){
 check(Array.isArray(rows),'Invalid table');
 const eligible=rows.filter(r=>!r.when||r.when(context));
 let total=0;for(const r of eligible){check(Number.isFinite(r.weight)&&r.weight>0,'Invalid weight');total+=r.weight;}
 check(Number.isFinite(total)&&total>0,'No compatible table entries');
 const u=random();check(Number.isFinite(u)&&u>=0&&u<1,'Invalid random value');let n=u*total;
 for(const row of eligible){n-=row.weight;if(n<0)return clone(row.value);}
 return clone(eligible.at(-1).value);
}
export function generateDraft(template,{seed,context={},previous={},locked=[],onlyEmpty=false}){
 check(typeof seed==='string'&&seed.length>0&&seed.length<=200,'Seed required');
 check(Array.isArray(locked)&&locked.every(k=>template.fields.some(f=>f.key===k)),'Unknown locked field');
 const values={};
 for(const f of template.fields){
  check(!Object.hasOwn(values,f.key),'Duplicate field');
  const scope={...context,...values};
  const keep=locked.includes(f.key)||onlyEmpty&&typeof previous[f.key]==='string'&&previous[f.key].trim()!=='';
  if(keep){check(typeof previous[f.key]==='string'&&previous[f.key].trim(),'Locked field is empty: '+f.key);values[f.key]=previous[f.key];}
  else {const random=seedRandom(JSON.stringify([seed,template.id,f.key]));values[f.key]=f.generate(scope,random);}
  check(typeof values[f.key]==='string'&&values[f.key].trim()&&values[f.key].length<=(f.max||500),'Invalid field '+f.key);
  if(f.validate)check(f.validate(values[f.key],scope),'Incompatible locked field: '+f.key);
 }
 return {templateId:template.id,seed,values,context:clone(context)};
}
export function validateDraft(template,draft){
 check(draft?.templateId===template.id&&draft.values&&typeof draft.seed==='string'&&draft.seed.length>0&&draft.seed.length<=200,'Invalid draft');
 check(Object.keys(draft.values).length===template.fields.length,'Unexpected fields');
 const values={};
 for(const f of template.fields){const value=draft.values[f.key],scope={...draft.context,...values};check(typeof value==='string'&&value.trim()&&value.length<=(f.max||500),'Invalid field '+f.key);if(f.validate)check(f.validate(value,scope),'Incompatible field '+f.key);values[f.key]=value;}
 return clone(draft);
}
