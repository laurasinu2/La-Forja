/* Private DM preview: pure read-only selectors, never used for player projection. */
const find=(items,id)=>Array.isArray(items)?items.find(x=>x.id===id):undefined;
export function markerRequirements(campaign,marker,sceneId){
 const result=[],seen=new Set(),events=campaign.history?.events||[],scenes=campaign.atlas?.scenes||[];
 function add(id){if(!id||seen.has(id))return;seen.add(id);const e=find(events,id);if(e?.status!=='occurred')result.push({id,title:e?.title||'Suceso no encontrado',status:e?.status||'missing'});}
 const overrides=campaign.forjaNarrative?.unlocks||[];
 function forced(kind,id,owner=''){return overrides.find(u=>u.ref?.campaignId===campaign.id&&u.ref.kind===kind&&u.ref.id===id&&(u.ref.owner||'')===owner)?.value;}
 const ownOverride=sceneId?forced('markers',marker.id,sceneId):undefined;
 if(ownOverride===false)result.push({id:'manual:'+marker.id,title:'Bloqueo manual del marcador',status:'manual'});
 else if(ownOverride!==true)add(marker.unlockEventId);
 let scene=find(scenes,marker.targetSceneId),visited=new Set();
 while(scene&&!visited.has(scene.id)){visited.add(scene.id);const override=forced('scenes',scene.id);if(override===false)result.push({id:'manual:'+scene.id,title:'Bloqueo manual de '+(scene.name||'escena'),status:'manual'});else if(override!==true)add(scene.unlockEventId);scene=find(scenes,scene.parentSceneId);}
 return result;
}
export function markerCards(campaign,marker){
 const cards=[];
 const add=(kind,items,id)=>{const item=id&&find(items,id);if(item&&!cards.some(c=>c.kind===kind&&c.id===id))cards.push({kind,id,data:structuredClone(item)});};
 add('Ficha interna',campaign.atlas?.markerSheets,marker.internalSheetId);
 const world={character:['Personaje',campaign.world?.characters],creature:['Criatura',campaign.world?.creatures],organisation:['Organización',campaign.world?.organisations]};
 const w=world[marker.worldRefType];if(w)add(w[0],w[1],marker.worldRefId);
 add('Cuaderno',campaign.entries,marker.primaryEntryId);
 for(const id of marker.relatedEntryIds||[])add('Cuaderno',campaign.entries,id);
 for(const r of marker.diaryRefs||[])add('Misión',campaign.diary?.missions,r.missionId);
 return cards;
}
export function positionedMarkers(scene){
 return (scene?.markers||[]).filter(m=>Number.isFinite(m.x)&&Number.isFinite(m.y)&&m.x>=0&&m.x<=1&&m.y>=0&&m.y<=1);
}
export function chooseScene(campaign,requested){
 const scenes=campaign.atlas?.scenes||[];
 return find(scenes,requested)||find(scenes,campaign.atlas?.currentSceneId)||scenes[0]||null;
}
