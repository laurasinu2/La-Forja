import {readCandidateProfile,appendStory,writeNarrativeCampaign} from './forja-db.mjs';
import {planStory} from './story-model.mjs';
export async function saveStory(db,campaignId,revision,op){
 const s=await readCandidateProfile(db);if(s.revision!==revision)throw Error('Revision conflict');
 const c=s.profile.campaigns.find(c=>c.id===campaignId);if(!c)throw Error('Unknown campaign');
 const planned=planStory(c,{...op,id:op.id||crypto.randomUUID(),signalKey:crypto.randomUUID()},new Date().toISOString());
 const next=planned.created?await appendStory(db,campaignId,revision,planned.campaign,planned.ref):await writeNarrativeCampaign(db,campaignId,revision,planned.campaign,'storyEdit');
 return {revision:next,ref:planned.ref};
}
