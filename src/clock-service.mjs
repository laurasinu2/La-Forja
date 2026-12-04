import {validateClock,clockDate,clockForCampaign} from './campaign-clock.mjs';
import {writeCampaignClock,readCandidateProfile,writeNarrativeCampaign} from './forja-db.mjs';
import {planClockRules} from './narrative-engine.mjs';
export async function saveClock(db,campaignId,revision,clock){
 const value=validateClock(clock),date=clockDate(value),patch={currentDay:date.day,daysPerMonth:value.settings.daysPerMonth,startMonth:value.settings.startMonth};
 const snapshot=await readCandidateProfile(db);
 if(snapshot.revision!==revision)throw Error('Revision conflict');
 const campaign=snapshot.profile.campaigns.find(c=>c.id===campaignId);
 if(!campaign)throw Error('Unknown campaign');
 if(campaign.forjaCombat?.active&&(value.seconds!==clockForCampaign(campaign).seconds||value.settings.roundSeconds!==clockForCampaign(campaign).settings.roundSeconds))throw Error('Combat active: advance rounds from Combat');
 if(!campaign.forjaNarrative)return writeCampaignClock(db,campaignId,revision,value,patch);
 const result=planClockRules(campaign,value);
 result.campaign.gameCalendar={...campaign.gameCalendar,...patch};
 return writeNarrativeCampaign(db,campaignId,revision,result.campaign,'clock');
}
