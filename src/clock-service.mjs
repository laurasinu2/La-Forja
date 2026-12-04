import {validateClock,clockDate} from './campaign-clock.mjs';
import {writeCampaignClock} from './forja-db.mjs';
export async function saveClock(db,campaignId,revision,clock){
 const value=validateClock(clock),date=clockDate(value);
 return writeCampaignClock(db,campaignId,revision,value,{currentDay:date.day,daysPerMonth:value.settings.daysPerMonth,startMonth:value.settings.startMonth});
}
