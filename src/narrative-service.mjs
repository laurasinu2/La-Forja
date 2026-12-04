import {readCandidateProfile,writeNarrativeCampaign} from './forja-db.mjs';
import {planSignal,decideApproval,saveRuleDraft,setRuleEnabled} from './narrative-engine.mjs';
export async function narrativeSnapshot(db,campaignId,revision){
 const s=await readCandidateProfile(db);if(revision!==undefined&&s.revision!==revision)throw Error('Revision conflict');
 const campaign=s.profile.campaigns.find(c=>c.id===campaignId);if(!campaign)throw Error('Unknown campaign');return {campaign,revision:s.revision};
}
export async function commitNarrative(db,campaignId,revision,operation){
 const {campaign}=await narrativeSnapshot(db,campaignId,revision);
 let result;
 switch(operation.type){
 case 'rule':result={campaign:saveRuleDraft(campaign,operation.rule),changes:[]};break;
 case 'enable':result={campaign:setRuleEnabled(campaign,operation.id,operation.enabled),changes:[]};break;
 case 'signal':result=planSignal(campaign,operation.signal);break;
 case 'approval':result=decideApproval(campaign,operation.id,operation.approve);break;
 default:throw Error('Unknown operation');
 }
 const next=await writeNarrativeCampaign(db,campaignId,revision,result.campaign);return {revision:next,changes:result.changes};
}
