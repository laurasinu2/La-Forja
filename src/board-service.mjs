import {readCandidateProfile,writeBoards} from './forja-db.mjs';
import {campaignDocument,validateCampaignDocument} from './entity-service.mjs';
import {emptyBoards,validateBoards} from './boards.mjs';
import {entityKey} from './entities.mjs';
export function boardSnapshot(profile,campaignId){
 const campaign=profile.campaigns.find(c=>c.id===campaignId);if(!campaign)throw Error('Unknown campaign');
 const {registry,document,warnings}=campaignDocument(profile,campaignId);
 const rules=campaign.forjaNarrative?.rules||[];
 return {campaign,registry,entities:document,warnings,rules,boards:validateBoards(registry,campaignId,campaign.forjaBoards??emptyBoards(),rules)};
}
export async function saveBoards(db,campaignId,revision,boards,additions=[]){
 const snapshot=await readCandidateProfile(db);if(snapshot.revision!==revision)throw Error('Revision conflict');
 const s=boardSnapshot(snapshot.profile,campaignId),doc=validateBoards(s.registry,campaignId,boards,s.rules);
 const entities=structuredClone(s.entities);
 for(const r of additions){if(entities.relations.some(x=>x.id===r.id))throw Error('Duplicate relation');entities.relations.push(r);}
 validateCampaignDocument(s.registry,campaignId,entities);
 for(const b of doc.boards)for(const e of b.edges){
  if(!e.relationId)continue;
  const r=entities.relations.find(r=>r.id===e.relationId);
  if(!r)continue; // a removed central link remains a local annotation
  const from=b.nodes.find(n=>n.id===e.from),to=b.nodes.find(n=>n.id===e.to);
  if(entityKey(from.ref)!==entityKey(r.from)||entityKey(to.ref)!==entityKey(r.to))throw Error('Central relation endpoints differ');
 }
 return writeBoards(db,campaignId,revision,doc,additions.length?entities:null);
}
