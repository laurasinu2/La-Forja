import {readCandidateProfile,splitProfile,updateRecord} from './forja-db.mjs';
import {entityKey} from './entities.mjs';
import {patchRecord} from './developer-model.mjs';
export async function saveBasicFicha(db,ref,revision,patch){
 const s=await readCandidateProfile(db);if(s.revision!==revision)throw Error('Revision conflict');
 const key=entityKey(ref),record=splitProfile(s.profile).records.find(r=>JSON.stringify(r.key)===key);
 if(!record)throw Error('Unknown entity');
 return updateRecord(db,record.key,revision,patchRecord(record.value,patch));
}

import {configure,attachScale} from './level-rewards.mjs';
import {patchFicha} from './ficha-model.mjs';
export async function saveExpandedFicha(db,ref,revision,patch){
 const s=await readCandidateProfile(db);if(s.revision!==revision)throw Error('Revision conflict');
 const record=splitProfile(s.profile).records.find(r=>JSON.stringify(r.key)===entityKey(ref));if(!record)throw Error('Unknown entity');
 const c=s.profile.campaigns.find(c=>c.id===ref.campaignId);if(c?.forjaCombat?.active&&((['characters','creatures','markerSheets','players'].includes(ref.kind)&&Object.keys(patch).some(k=>k.startsWith('stats.')))||(ref.kind==='players'&&Object.hasOwn(patch,'active'))))throw Error('Finaliza el combate antes de editar estadísticas de la ficha');
 const {rewardSettings,...fields}=patch;
 let value=patchFicha(ref.kind,record.value,fields,new Date().toISOString());
 if(ref.kind==='creatures'){
  if(c.forjaCombat?.active&&rewardSettings)throw Error('Finaliza el combate antes de modificar el ajuste o el tesoro.');
  if(value.forjaScale&&Object.keys(fields).some(k=>['actions','stats.maxhp','stats.ac','stats.cr'].includes(k))){
   attachScale(value,c.players||[],value.forjaScale);
  }
  if(rewardSettings)value=configure(value,c.players||[],rewardSettings);
 }
 return updateRecord(db,record.key,revision,value);
}
