import {readCandidateProfile,appendGenerated,writeNarrativeCampaign} from './forja-db.mjs';
import {planManualFicha,planMoveFicha,planNotebookLink,planReorderNotebook,planNotebookProperties} from './ficha-authoring.mjs';
export async function createManualFicha(db,campaignId,revision,op){
 const s=await readCandidateProfile(db);if(s.revision!==revision)throw Error('Revision conflict');
 const planned=planManualFicha(s.profile,campaignId,{...op,id:crypto.randomUUID()},new Date().toISOString());
 const next=await appendGenerated(db,campaignId,revision,planned.profile.campaigns.find(c=>c.id===campaignId),planned.ref,'manualFicha');
 return {revision:next,ref:planned.ref};
}
export async function moveManualFicha(db,campaignId,revision,ref,target){
 const s=await readCandidateProfile(db);if(s.revision!==revision)throw Error('Revision conflict');
 const p=planMoveFicha(s.profile,campaignId,ref,target,new Date().toISOString());
 return writeNarrativeCampaign(db,campaignId,revision,p.campaigns.find(c=>c.id===campaignId),'fichaMove');
}

export async function saveNotebookLink(db,campaignId,revision,entryId,op){
 const s=await readCandidateProfile(db);if(s.revision!==revision)throw Error('Revision conflict');
 const p=planNotebookLink(s.profile,campaignId,entryId,op,new Date().toISOString());
 return writeNarrativeCampaign(db,campaignId,revision,p.campaigns.find(c=>c.id===campaignId),'fichaMove');
}

export async function reorderNotebook(db,campaignId,revision,id,direction){
 const s=await readCandidateProfile(db);if(s.revision!==revision)throw Error('Revision conflict');
 const p=planReorderNotebook(s.profile,campaignId,id,direction,new Date().toISOString());
 return writeNarrativeCampaign(db,campaignId,revision,p.campaigns.find(c=>c.id===campaignId),'fichaMove');
}

export async function saveNotebookProperties(db,campaignId,revision,id,patch){
 const s=await readCandidateProfile(db);if(s.revision!==revision)throw Error('Revision conflict');
 const p=planNotebookProperties(s.profile,campaignId,id,patch,new Date().toISOString());
 return writeNarrativeCampaign(db,campaignId,revision,p.campaigns.find(c=>c.id===campaignId),'fichaMove');
}
