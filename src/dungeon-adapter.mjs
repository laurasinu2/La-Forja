/* No legacy app.js, atlas.js or legacy campaign database is loaded here. */
import {openForjaDB,readCandidateProfile} from './forja-db.mjs';
import {saveDungeon} from './dungeon-service.mjs';
const $=id=>document.getElementById(id);
const query=new URLSearchParams(location.search),campaignId=query.get('campaign'),sceneId=query.get('scene');
const back='./forja-session.html?'+new URLSearchParams({campaign:campaignId||'',scene:sceneId||'',...(query.get('mode')==='desarrollador'?{mode:'desarrollador'}:{})});
$('candidateDungeonBack').href=back;
let db,revision,draft,dirty=false,saving=false,leaving=false;
const status=message=>{$('candidateDungeonStatus').firstChild.textContent=message+' ';};
window.addEventListener('beforeunload',e=>{if(!leaving&&(dirty||saving)){e.preventDefault();e.returnValue='';}});
try{
 db=await openForjaDB();const s=await readCandidateProfile(db);revision=s.revision;
 const campaign=s.profile.campaigns.find(c=>c.id===campaignId),scene=campaign?.atlas?.scenes?.find(s=>s.id===sceneId);
 if(!scene)throw Error('Escena no encontrada');
 if(scene.mapProject&&scene.mapProject.version!==1)throw Error('Versión de proyecto no compatible');
 if(scene.rotationQuarterTurns)throw Error('Mapa rotado: requiere migración específica');
 if(campaign.forjaCombat?.active&&campaign.forjaCombat.sceneId===sceneId)throw Error('Finaliza primero el combate de esta escena');
 if(scene.sourceType!=='dungeon'&&!scene.mapProject&&scene.imageId)throw Error('Crea una escena sin imagen para dibujar una mazmorra nueva.');
 draft=structuredClone(campaign);draft.view='dungeon';
 window.ForjaApp={candidateDungeon:true,getState:()=>draft,now:()=>new Date().toISOString(),uid:()=>crypto.randomUUID(),
  setView(view){if(view==='dungeon'){$('dungeonView').hidden=false;return;}if(view==='atlas'){leaving=true;location.assign(back);}},
  saveState(){if(!saving){dirty=true;status('Borrador privado · guardar confirma proyecto y PNG.');}}
 };
 window.ForjaAtlas={render(){},async setSceneImageFromBlob(id,blob,meta){
  if(id!==sceneId||saving)throw Error('Invalid dungeon save');
  if(!confirm('¿Guardar proyecto y PNG en ForjaDB? La imagen anterior se conserva. Revisa la niebla antes de volver a proyectar el mapa.'))throw Error('Guardado cancelado');
  saving=true;try{
   const current=draft.atlas.scenes.find(s=>s.id===id);
   revision=await saveDungeon(db,campaignId,revision,id,current.mapProject,blob,meta);
   dirty=false;status('Guardado confirmado · revisión '+revision);
  }finally{saving=false;}
 }};
 const script=document.createElement('script');script.src='./dungeon.js?v=2.15.7';await new Promise((ok,no)=>{script.onload=ok;script.onerror=()=>no(Error('No se pudo cargar el editor'));document.head.append(script);});
 if(!window.ForjaDungeon)throw Error('Editor no disponible');
 window.ForjaDungeon.open(sceneId);status('Proyecto privado · los cambios se confirman al guardar.');
}catch(e){status('Error: '+e.message);console.error(e);}
