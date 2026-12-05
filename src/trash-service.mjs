import {writeTrash} from './forja-db.mjs';
export const archiveFicha=(db,campaignId,revision,ref)=>{if(ref.campaignId!==campaignId)throw Error('Invalid archive scope');return writeTrash(db,campaignId,revision,{action:'archive',kind:ref.kind,id:ref.id,owner:ref.owner||'',trashId:crypto.randomUUID()},new Date().toISOString());};
export const restoreFicha=(db,campaignId,revision,trashId)=>writeTrash(db,campaignId,revision,{action:'restore',trashId},new Date().toISOString());
