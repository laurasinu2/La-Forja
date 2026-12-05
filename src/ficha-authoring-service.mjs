import {readCandidateProfile,appendGenerated,writeNarrativeCampaign} from './forja-db.mjs';
import {planManualFicha,planMoveFicha} from './ficha-authoring.mjs';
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
