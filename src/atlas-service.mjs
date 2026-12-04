import {readCandidateProfile,writeNarrativeCampaign} from './forja-db.mjs';
import {campaignDocument,validateCampaignDocument} from './entity-service.mjs';
import {planAtlas} from './atlas-model.mjs';
export async function saveAtlas(db,campaignId,revision,operation){
 const snapshot=await readCandidateProfile(db);if(snapshot.revision!==revision)throw Error('Revision conflict');
 const campaign=snapshot.profile.campaigns.find(c=>c.id===campaignId);if(!campaign)throw Error('Unknown campaign');
 const {registry,document}=campaignDocument(snapshot.profile,campaignId);
 const next=planAtlas(campaign,registry,document,operation);
 if(next.forjaEntities)validateCampaignDocument(registry,campaignId,next.forjaEntities);
 return writeNarrativeCampaign(db,campaignId,revision,next,'atlas');
}
