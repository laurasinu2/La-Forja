import test from 'node:test';
import assert from 'node:assert/strict';
import {habitats,candidates,complete,creature} from '../src/creature-model.mjs';
import {patchFicha} from '../src/ficha-model.mjs';
import {participantFromMarker} from '../src/session-battle-model.mjs';
for(const style of ['Natural','Fantástico','Quimérico'])test(style+' · todos los hábitats y combate',()=>{
 for(const habitat of habitats)for(let k=0;k<20;k++){
 const config={style,habitat,difficulty:'moderate'},a=complete(config);
 assert.equal(a.length,15);
 a.forEach((v,j)=>assert.ok(candidates(config,a.slice(0,j)).includes(v)));
 if(!['Explorador','Caballero espectral'].includes(a[1]))assert.ok(!/Arco|Espada|Lanza/.test(a[10]));
 const patch=creature({players:[{id:'p',stats:{level:4}}]},config,a);
 const data=patchFicha('creatures',{id:'x',loot:[],stats:{}},patch,'now');
 const row=participantFromMarker({world:{creatures:[data]}},{id:'m',worldRefType:'creature',worldRefId:'x'});
 assert.ok(row.maxHp>0&&row.ac>0&&row.hitBonus!=null&&row.damageDice&&row.xpOverride>0);
 const b=complete(config,a,new Set([1,10]));assert.equal(b[1],a[1]);assert.equal(b[10],a[10]);
 }
});
import {blankCampaign,newCampaignProfile} from '../src/campaign-management.mjs';
import {splitProfile,validateGeneratedAppend,joinProfile} from '../src/forja-db.mjs';
import {planCreature} from '../src/creature-save.mjs';
test('Guarda categoría y retrato juntos sin duplicar la categoría ni tocar encuentros',()=>{
 let profile=newCampaignProfile(blankCampaign('c','s','Test','2026-12-25T00:00:00Z'));
 const config={habitat:'Nieve',style:'Natural'};
 for(let i=0;i<2;i++){
 const before=splitProfile(profile),patch=creature({},config,complete(config));
 const {campaign,refs}=planCreature(profile,'c','Ventisca',patch.name,patch,'portrait');
 assert.equal(refs.length,2-i);
 const after=splitProfile({...profile,campaigns:[campaign]});
 validateGeneratedAppend(before.campaigns[0],before.records,after.campaigns[0],after.records,refs,'manualFicha');
 assert.deepEqual(campaign.entries,profile.campaigns[0].entries);profile=joinProfile(after);
 assert.equal(profile.campaigns[0].world.creatures.at(-1).imageId,'portrait');
 }
});
import {additions,species} from '../src/creature-model.mjs';
test('Cada linaje nuevo respeta hábitat, estilo, ataques, habilidades, reacción y botín',()=>{
 assert.equal(new Set(species).size,32);
 for(const [name,type,zones,moves,gift,sense,response] of additions){
  for(const [h,habitat] of habitats.entries())for(const style of ['Natural','Fantástico','Quimérico']){
   const cfg={habitat,style};
   const available=candidates(cfg,[type]).includes(name);
   assert.equal(available,(h===15||zones.includes(h))&&(style!=='Natural'||type==='Bestia'),name+' '+habitat+' '+style);
   if(!available)continue;
   const locked=new Set([1,8,10,11,14]);
   const old=[];old[1]=name;old[8]=sense;old[10]=moves[0];old[11]=response;old[14]=gift;
   const a=complete(cfg,old,locked);
   assert.ok(a,name);for(const j of locked)assert.equal(a[j],old[j]);
   assert.deepEqual(candidates(cfg,a.slice(0,10)),moves);
   const patch=creature({},cfg,a);assert.ok(patch.abilities.includes(sense));assert.equal(patch.loot[0].patch.name,gift);
   locked.delete(10);assert.equal(complete(cfg,a,locked,10)[10],moves[1]);
  }
 }
});
