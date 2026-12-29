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
import {lineages} from '../src/creature-ecology.mjs';
import {volumes} from '../src/world-book.mjs';
import {cardArt} from '../src/creature-art.mjs';
import {spread,choices,finish,redraw} from '../src/creature-model.mjs';
test('Cada linaje respeta hábitat, dificultad, estilo, retrato y ataque',()=>{
 assert.equal(new Set(species).size,328);
 for(const habitat of habitats.slice(0,-1)){
  const all=species.filter(x=>lineages.get(x).habitat===habitat);
  assert.ok(all.length>=20);
  for(const style of ['Natural','Fantástico','Quimérico'])for(const difficulty of ['moderate','challenge']){
   const cfg={habitat,style,difficulty},pool=choices(cfg,[]);
   assert.deepEqual(pool.sort(),all.filter(name=>{
    const r=lineages.get(name);
    return r.elite===(difficulty==='challenge')&&(style!=='Natural'||!r.magic);
   }).sort());
   for(const name of pool){
    const r=lineages.get(name),a=complete(cfg,[null,name],new Set([1]));
    assert.ok(a,name);assert.ok(r.art.index>=0&&r.art.index<16);
    for(const j of spread.slice(1))for(const v of candidates(cfg,a.slice(0,j))){
     assert.ok(cardArt(v),v);
     if(j===10&&r.i!==12&&r.i!==15&&r.i!==26)assert.doesNotMatch(v,/ballesta|daga|arpón|hacha|espada|arco largo/i);
    }
    const b=complete(cfg,a,new Set([1,8,10,11,14]));
    for(const j of [1,8,10,11,14])assert.equal(b[j],a[j]);
    assert.ok(candidates(cfg,a.slice(0,10)).includes(r.move));
    const patch=creature({},cfg,a);
    assert.ok(patch.abilities.includes(a[8]));
    if(r.i===12)assert.ok(patch.description.includes(r.outfit));
    if(r.elite){assert.ok(patch.loot.length);assert.equal(patch.disposition,'enemy')}
   }
  }
 }
});
test('Bosque sombrío comparte fichas antiguas sin duplicar la categoría',()=>{
 const cfg={habitat:'Bosque sombrio',style:'Fantástico'};
 assert.deepEqual(choices(cfg,[]),choices({...cfg,habitat:'Bosque sombrío'},[]));
 assert.deepEqual(choices({...cfg,habitat:'Mar'},[]),choices({...cfg,habitat:'Océano'},[]));
 const profile=newCampaignProfile(blankCampaign('c','s','Test','2026-12-25T00:00:00Z'));
 const world=profile.campaigns[0].world;
 world.creatureCategories=[{id:'a',name:'Bosque sombrio'},{id:'b',name:'Bosque sombrío'}];
 world.creatures=[{id:'old',name:'Antigua',categoryId:'b'}];
 const patch=creature({},cfg,complete(cfg));
 const {campaign,refs}=planCreature(profile,'c','Bosque sombrío',patch.name,patch);
 assert.equal(refs.length,1);assert.equal(campaign.world.creatures.at(-1).categoryId,'a');
 const groups=volumes(campaign,'creatures');
 assert.equal(groups.length,1);assert.equal(groups[0].entries.length,2);
 assert.equal(groups[0].name,'Bosque sombrío');
});
test('4 cartas visibles, 11 automáticas, respeta bloqueos y ataques por linaje',()=>{
 for(const habitat of habitats)for(const style of ['Natural','Fantástico','Quimérico'])for(const difficulty of ['low','moderate','high','challenge']){
  const config={habitat,style,difficulty};
  const draw=[];
  while(draw.length<4)draw.push(choices(config,draw).at(-1));
  assert.equal(choices(config,draw).length,0);
  const a=finish(config,draw);
  assert.equal(a.length,15);
  assert.deepEqual(spread.map(j=>a[j]),draw);
  const reroll=redraw(config,draw,new Set([3]));
  assert.ok(choices(config,reroll.slice(0,3)).includes(draw[3]));assert.equal(draw[3],reroll[3]);
  assert.ok(finish(config,reroll));
  assert.notEqual(redraw(config,draw,new Set(),3)[3],draw[3]);
 }
});
test('Desafío supera incluso los máximos defensivos de Alto para niveles 1 a 20',()=>{
 for(let level=1;level<=20;level++)for(const size of [1,4,8]){
  const campaign={players:Array.from({length:size},(_,j)=>({id:String(j),level}))};
  const config={habitat:'Cualquier entorno',style:'Fantástico',difficulty:'challenge'};
  const a=complete(config),p=creature(campaign,config,a);
  const high=creature(campaign,{...config,difficulty:'high'},a);
  const cr=Number(high['stats.cr']),base=cr<1?22:35+(cr-1)*19;
  assert.equal(p.disposition,'enemy');
  assert.ok(p['stats.hp']>Math.round(Math.ceil(base*1.25)*1.18*1.08));
  assert.ok(p['stats.ac']>14+Math.floor(cr/3));
  assert.ok(p['stats.con']>=17);
  assert.ok(Number(p.actions.match(/\+(\d+) al ataque/)[1])>4+Math.floor(cr/2));
  assert.ok(p.loot.length);
 }
});
