import {readCandidateProfile,writeNarrativeCampaign} from './forja-db.mjs';
import {campaignDocument,validateCampaignDocument} from './entity-service.mjs';
import {validateRoutine,createAgendaItem,cancelAgendaItem} from './agenda.mjs';
export function agendaSnapshot(profile,campaignId){
 const campaign=profile.campaigns.find(c=>c.id===campaignId);if(!campaign)throw Error('Unknown campaign');
 const {registry,document,warnings}=campaignDocument(profile,campaignId);return {campaign,registry,document,warnings};
}
export async function saveAgenda(db,campaignId,revision,operation){
 const snapshot=await readCandidateProfile(db);if(snapshot.revision!==revision)throw Error('Revision conflict');
 const s=agendaSnapshot(snapshot.profile,campaignId);let c=structuredClone(s.campaign);
 if(operation.type==='appearance'){
  const a=validateRoutine(c,s.registry,operation.appearance),doc=structuredClone(s.document),i=doc.appearances.findIndex(x=>x.id===a.id);
  if(a.legacyMarker||i>=0&&doc.appearances[i].legacyMarker)throw Error('Legacy marker is managed in Atlas');
  if(i<0)doc.appearances.push(a);else doc.appearances[i]=a;
  c.forjaEntities=validateCampaignDocument(s.registry,campaignId,doc);
 }else if(operation.type==='remove'){
  const doc=structuredClone(s.document),a=doc.appearances.find(x=>x.id===operation.id);
  if(!a||a.legacyMarker)throw Error('Cannot remove legacy marker');
  doc.appearances=doc.appearances.filter(x=>x.id!==operation.id);c.forjaEntities=validateCampaignDocument(s.registry,campaignId,doc);
 }else if(operation.type==='task')c=createAgendaItem(c,s.registry,operation.item);
 else if(operation.type==='cancel')c=cancelAgendaItem(c,operation.id);
 else throw Error('Unknown agenda operation');
 return writeNarrativeCampaign(db,campaignId,revision,c,'agenda');
}
