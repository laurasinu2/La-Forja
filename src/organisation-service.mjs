import {readCandidateProfile,writeOrganisation} from './forja-db.mjs';
import {planOrganisation} from './organisation-model.mjs';
export async function saveOrganisation(db,campaignId,revision,orgId,op){
 const s=await readCandidateProfile(db);if(s.revision!==revision)throw Error('Revision conflict');
 const p=planOrganisation(s.profile,campaignId,orgId,op,new Date().toISOString());
 return writeOrganisation(db,campaignId,revision,p.campaigns.find(c=>c.id===campaignId),orgId);
}
