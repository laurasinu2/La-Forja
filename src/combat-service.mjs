import {readCandidateProfile,writeNarrativeCampaign} from './forja-db.mjs';
import {planCombat} from './combat.mjs?v=compact-turns-1';
export async function saveCombat(db,campaignId,revision,op){
 const s=await readCandidateProfile(db);if(s.revision!==revision)throw Error('Revision conflict');
 const c=s.profile.campaigns.find(c=>c.id===campaignId);if(!c)throw Error('Unknown campaign');
 return writeNarrativeCampaign(db,campaignId,revision,planCombat(c,op),'combat');
}
