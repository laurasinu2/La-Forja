import {readCandidateProfile,writeNarrativeCampaign} from './forja-db.mjs';
import {recordSessionRoll,editSession} from './play-model.mjs';
export async function saveSessionRoll(db,id,revision,roll){
 const s=await readCandidateProfile(db);if(s.revision!==revision)throw Error('Revision conflict');
 const c=s.profile.campaigns.find(c=>c.id===id);if(!c)throw Error('Unknown campaign');
 return writeNarrativeCampaign(db,id,revision,recordSessionRoll(c,roll),'session');
}

export async function saveSessionDetails(db,id,revision,op){
 const s=await readCandidateProfile(db);if(s.revision!==revision)throw Error('Revision conflict');
 const c=s.profile.campaigns.find(c=>c.id===id);if(!c)throw Error('Unknown campaign');
 return writeNarrativeCampaign(db,id,revision,editSession(c,op),'session');
}
