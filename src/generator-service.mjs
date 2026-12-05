import {readCandidateProfile,appendGenerated} from './forja-db.mjs';
import {planGenerated} from './generator-model.mjs';
export async function saveGenerated(db,campaignId,revision,draft){
 const s=await readCandidateProfile(db);if(s.revision!==revision)throw Error('Revision conflict');
 const planned=planGenerated(s.profile,campaignId,draft,crypto.randomUUID(),new Date().toISOString());
 const next=await appendGenerated(db,campaignId,revision,planned.profile.campaigns.find(c=>c.id===campaignId),planned.ref);
 return {revision:next,ref:planned.ref};
}

import {planChain} from './generator-chain.mjs';
export async function saveGeneratedChain(db,campaignId,revision,batch){
 const s=await readCandidateProfile(db);if(s.revision!==revision)throw Error('Revision conflict');
 const planned=planChain(s.profile,campaignId,batch,new Date().toISOString());
 const next=await appendGenerated(db,campaignId,revision,planned.profile.campaigns.find(c=>c.id===campaignId),planned.refs);
 return {revision:next,refs:planned.refs};
}
