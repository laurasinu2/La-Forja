import {completeBeast} from './bestiary-variants.mjs';
import {participantFromMarker,playerForMarker} from './session-battle-model.mjs';
import {worldSheet} from './marker-life.mjs?v=combat-life-1';
import {markerCards} from './session-model.mjs';
import {entityKey} from './entities.mjs';

export function markerHealth(campaign,scene,m,dead=false,agendaState=null){
 const battle=campaign.forjaCombat;
 const profile=participantFromMarker(campaign,m);
 const unit=battle?.active&&battle.sceneId===scene.id?battle.participants.find(p=>
  (m.token?p.tokenId===m.token.id:p.markerId===m.id)||p.id===profile.id||
  (profile.playerId&&p.playerId===profile.playerId)):null;
 const row=unit||profile;
 const linked=worldSheet(campaign,m);
 const cards=markerCards(campaign,m).map(card=>card.data);
 const sources=[unit,m.worldCreatureOverrides,playerForMarker(campaign,m),m.token,m,
  m.appearanceRef&&agendaState?.registry.get(entityKey(m.appearanceRef))?.data,
  m.sheetMode==='internal'&&campaign.atlas?.markerSheets?.find(x=>x.id===m.internalSheetId),
  m.sheetMode==='notebook'&&campaign.entries?.find(x=>x.id===m.primaryEntryId),linked,...cards,profile];
 const read=v=>v!==''&&v!=null&&Number.isFinite(+v)?+v:null;
 let max,hp;
 for(const source of sources){
  if(!source)continue;
  const stats=source.stats||source;
  hp=read(stats.hp)??read(source.oracleEncounter?.character?.hp);
  max=read(stats.maxhp)||read(stats.maxHp)||read(stats.hpMax)||hp;
  if(max>0)break;
 }
 if(!(max>0)){
  const beast=[linked,...cards].find(v=>v&&campaign.world?.creatures?.some(b=>b.id===v.id));
  if(!beast)return null;
  const stats=completeBeast(campaign,beast).value.stats;
  max=Number(stats.maxhp);hp=Number(stats.hp);
 }
 if(!(max>0))return null;
 
 hp=dead?0:Math.min(max,Math.max(0,hp??max));
 return {unit,row,hp,max};
}
