import {readCandidateProfile,appendGenerated} from './forja-db.mjs';
import {planGenerated} from './generator-model.mjs';
export async function saveGenerated(db,campaignId,revision,draft){
 const s=await readCandidateProfile(db);if(s.revision!==revision)throw Error('Revision conflict');
 const planned=planGenerated(s.profile,campaignId,draft,crypto.randomUUID(),new Date().toISOString());
 const next=await appendGenerated(db,campaignId,revision,planned.profile.campaigns.find(c=>c.id===campaignId),planned.ref);
 return {revision:next,ref:planned.ref};
}
