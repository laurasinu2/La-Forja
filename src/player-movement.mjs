import {validPosition,isPlayerToken,tokenIsPublic} from './atlas-model.mjs?v=light-visibility-1';
import {animationFor} from './atlas-animations.mjs';
import {blockingWalls,rayDistance} from './lighting.mjs?v=light7';

export const AUTO_PLAYER='@selected-player';
export function linkedPiece(c,scene,playerId){
 if(!playerId||!scene||!c?.players?.some(p=>p.id===playerId&&p.active!==false))return null;
 const matches=(c.forjaAtlas?.tokens||[]).filter(t=>t.sceneId===scene.id&&t.playerId===playerId&&isPlayerToken(t));
 const token=matches[0];
 if(matches.length!==1||!tokenIsPublic(token)||!validPosition(token)||animationFor(scene,{kind:'token',id:token.id}))return null;
 return token;
}

// Validate on the DM's copy of the map. Only the final coordinates travel back.
export function clearPath(from,to,doc,fog,width,height){
 if(!validPosition(from)||!validPosition(to)||!fog||width<1||height<1)return false;
 const dx=to.x-from.x,dy=to.y-from.y;
 if(rayDistance(from,dx,dy,blockingWalls(doc),1)<1)return false;
 const steps=Math.max(1,Math.ceil(Math.hypot(dx*width,dy*height)*2));
 for(let n=0;n<=steps;n++){
  const x=Math.min(width-1,Math.max(0,Math.floor((from.x+dx*n/steps)*width)));
  const y=Math.min(height-1,Math.max(0,Math.floor((from.y+dy*n/steps)*height)));
  if(fog[(y*width+x)*4+3]!==0)return false;
 }
 return true;
}
