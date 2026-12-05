/* Explicit candidate-only campaign management. No legacy storage access. */
const check=(v,m)=>{if(!v)throw Error(m);};
export function campaignName(value){
 check(typeof value==='string'&&value.trim()&&value.trim().length<=100,'Nombre de campaña obligatorio (máximo 100 caracteres)');
 return value.trim();
}
export function blankCampaign(id,sceneId,label,now){
 check(typeof id==='string'&&id&&typeof sceneId==='string'&&sceneId&&id!==sceneId&&typeof now==='string','Invalid new campaign identity');
 return {id,version:8,campaignName:campaignName(label),setupPlaceholder:false,view:'notebook',selectedId:null,search:'',notebookChapterFilter:'all',
  entries:[],players:[],calendarEvents:[],trash:[],entriesCreated:0,mindmapLocationFilter:'',mindmapLayouts:{},
  gameCalendar:{startMonth:0,daysPerMonth:30,currentDay:1,cursorMonthOffset:0},
  history:{selectedChapterId:'',selectedEventId:'',chapters:[],events:[]},
  diary:{selectedSection:'history',selectedMissionId:'',chapterFilter:'all',typeFilter:'all',statusFilter:'open',missions:[]},
  session:{lastView:'notebook',pinnedMissionIds:[],note:''},
  dice:{counts:Object.fromEntries([4,6,8,10,12,20,100].map(n=>[n,n===20?1:0])),modifier:0,expression:'1d20',history:[],lastRoll:null},
  world:{selectedSection:'creatures',selectedCreatureId:'',selectedCreatureCategoryId:'__all',selectedOrganisationId:'',selectedOrganisationPanel:'hierarchy',selectedCharacterId:'',creatureCategories:[],creatures:[],characters:[],organisations:[]},
  atlas:{currentSceneId:sceneId,projectionSceneId:sceneId,playerNavigationMode:'follow',publicMerchantEntryId:'',battle:{active:false,sceneId:'',markerIds:[],playerIds:[]},presentation:{active:false,imageId:'',title:'',sourceType:'',sourceId:''},customCategories:[],markerSheets:[],
   scenes:[{id:sceneId,name:'Mundo',parentSceneId:'',imageId:'',imageName:'',imageType:'',imageWidth:1600,imageHeight:900,sourceType:'image',mapProject:null,discovered:true,unlockEventId:'',worldRefType:'',worldRefId:'',markers:[],objects:[],fogBase:'covered',fogStrokes:[],fogZones:[],createdAt:now,updatedAt:now}]},
  auth:{passwordHash:'',passwordSalt:'',updatedAt:''},createdAt:now,updatedAt:now};
}
export function newCampaignProfile(campaign){return {version:5,activeCampaignId:campaign.id,campaigns:[structuredClone(campaign)]};}
