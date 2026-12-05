import {buildRegistry,entityRef,entityKey,resolveEntity} from './entities.mjs';
import {campaignDocument,validateCampaignDocument} from './entity-service.mjs';
import {validateDraft} from './generator-engine.mjs';
import {templateFor} from './generator-templates.mjs';
const check=(v,m)=>{if(!v)throw Error(m);};
export function generatorContext(registry,campaignId,refs={}){
 const out={location:null,organisation:null,scene:null,locationLabel:'',organisationLabel:''};
 for(const [key,allowed] of [['location',['entries']],['organisation',['organisations']],['scene',['scenes']]]){
  if(!refs[key])continue;
  const e=resolveEntity(registry,refs[key]);check(e&&e.ref.campaignId===campaignId&&allowed.includes(e.ref.kind),'Context outside campaign or wrong type');
  if(key==='location')check(e.data.type==='locations','Location must be a location entry');
  out[key]=e.ref;if(key!=='scene')out[key+'Label']=e.label;
 }
 return out;
}
function personality(wants=''){return {traits:[],speech:'',conduct:'',appearance:'',wants,past:'',origin:'',reactionToPlayers:'',contradictions:'',emotionalAnchor:'',entrance:'',voiceRange:'',accent:'',culturalLevel:'',expressions:'',bodyLanguage:'',tics:'',obsessions:'',fullEnabled:false};}
function htmlText(s){return '<p>'+s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])).replace(/\n/g,'<br>')+'</p>';}
const normalized=s=>s.trim().normalize('NFC').toLocaleLowerCase('es');
const locationSubtypes=['settlement','building','shop','dungeon','region','route','castle'];
export function planGenerated(profile,campaignId,draft,id,now){
 const template=templateFor(draft.templateId),{registry,document}=campaignDocument(profile,campaignId);
 const context=generatorContext(registry,campaignId,draft.context);
 // Ensure the preview was made using exactly these labels, not another campaign's text.
 check(context.locationLabel===(draft.context?.locationLabel||'')&&context.organisationLabel===(draft.context?.organisationLabel||''),'Context changed: regenerate preview');
 const {values:v}=validateDraft(template,{...draft,context});
 check(typeof id==='string'&&id&&typeof now==='string','Invalid ID/date');
 const ref=entityRef(campaignId,template.kind,id);
 check(!registry.has(entityKey(ref)),'Duplicate generated ID');
 check(![...registry.values()].some(e=>e.ref.campaignId===campaignId&&e.ref.kind===template.kind&&normalized(e.label)===normalized(v.name)),'Name already exists in this collection; edit or regenerate name');
 const next=structuredClone(profile),c=next.campaigns.find(c=>c.id===campaignId);
 if(['characters','creatures'].includes(template.kind)){
  c.world??={};c.world[template.kind]??=[];
  const stats=Object.fromEntries(['hp','maxhp','ac','speed','initiative','proficiency','str','dex','con','int','wis','cha'].map(k=>[k,'']));
  c.world[template.kind].push({id,kind:template.kind==='characters'?'character':'creature',name:v.name,imageId:'',type:v.ancestry||v.habitat||'',categoryId:'',tags:v.job||'',description:v.description,disposition:v.disposition||'neutral',communication:'',personality:personality(v.motive||''),stats,modifiers:'',abilities:'',combatStyle:'',nonAggression:'',actions:'',reactions:'',notes:v.problem||v.weakness||'',loot:[],createdAt:now,updatedAt:now});
 }else if(template.kind==='entries'){
  c.entries??=[];const subtype=template.subtype||'settlement',type=locationSubtypes.includes(subtype)?'locations':'things',parentId=type==='locations'?context.location?.id||null:null,order=Math.max(-1,...c.entries.filter(e=>e.type===type&&(e.parentId||null)===parentId).map(e=>Number.isFinite(Number(e.order))?Number(e.order):0))+1;
  c.entries.push({id,type,name:v.name,parentId,subtype,chapterId:'',description:v.description,descriptionHtml:htmlText(v.description),descriptionMarkdown:v.description,status:'notEncountered',collapsed:true,order,consumables:[],journal:[],connections:[],vendorItems:[],obtainableItems:[],communication:'',personality:personality(),thingDetails:type==='things'?{location:[],lore:[],abilities:[]}:null,stats:null,createdAt:now,updatedAt:now});
 }else if(template.kind==='organisations'){
  c.world??={};c.world.organisations??=[];c.world.organisations.push({id,name:v.name,imageId:'',description:v.description,headquarters:context.locationLabel,goals:v.purpose||v.belief||v.bond||'',attitude:'',notes:v.conflict||'',members:[],hierarchyLevels:[],objects:[],createdAt:now,updatedAt:now});
 }else if(template.kind==='missions'){
  c.diary??={};c.diary.missions??=[];c.diary.missions.push({id,title:v.name,type:'secondary',chapterId:'',status:'undiscovered',description:v.description,playerText:'',infoText:'No tienes suficiente información para entenderlo todavía.',allowEarlyDiscovery:false,appearRequirements:[],continueRequirements:[],completeRequirements:[],appearMode:'all',continueMode:'all',completeMode:'all',milestones:[],entryId:'',atlasSceneIds:context.scene?[context.scene.id]:[],atlasMarkerIds:[],historyEventIds:[],objectEntryIds:[],reward:v.reward,notes:'',createdAt:now,updatedAt:now});
 }else throw Error('Unsupported output kind');
 const doc=structuredClone(document);
 for(const [key,type] of [['location',template.kind==='entries'&&locationSubtypes.includes(template.subtype||'settlement')?'dentro de':'vínculo con lugar'],['organisation','contacto con organización']]){
  if(context[key])doc.relations.push({id:'generator:'+id+':'+key,from:ref,to:context[key],type,description:'Vínculo elegido por el DM durante la generación.',direction:'directed',visibility:'dm'});
 }
 if(context.scene&&template.kind!=='missions')doc.appearances.push({id:'generator:'+id+':scene',entity:ref,scene:context.scene,position:null,mode:'manual',visibility:'dm'});
 c.forjaEntities=validateCampaignDocument(buildRegistry(next),campaignId,doc);
 return {profile:next,ref};
}
