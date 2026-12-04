import {readCandidateProfile,splitProfile,updateRecord} from './forja-db.mjs';
import {entityKey} from './entities.mjs';
import {patchRecord} from './developer-model.mjs';
export async function saveBasicFicha(db,ref,revision,patch){
 const s=await readCandidateProfile(db);if(s.revision!==revision)throw Error('Revision conflict');
 const key=entityKey(ref),record=splitProfile(s.profile).records.find(r=>JSON.stringify(r.key)===key);
 if(!record)throw Error('Unknown entity');
 return updateRecord(db,record.key,revision,patchRecord(record.value,patch));
}
