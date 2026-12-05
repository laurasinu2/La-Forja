const check=(v,m)=>{if(!v)throw Error(m);};
export function planDungeon(campaign,sceneId,project,media){
 const c=structuredClone(campaign),s=c.atlas?.scenes?.find(s=>s.id===sceneId);check(s,'Unknown scene');
 check(!c.forjaCombat?.active||c.forjaCombat.sceneId!==sceneId,'Finaliza el combate de esta escena');
 check(s.sourceType==='dungeon'||s.mapProject||!s.imageId,'Existing image scene cannot be converted');
 check(!s.rotationQuarterTurns,'Mapa rotado: requiere migración específica');
 check(project?.version===1&&Number.isInteger(project.widthCells)&&project.widthCells>=10&&project.widthCells<=120&&Number.isInteger(project.heightCells)&&project.heightCells>=10&&project.heightCells<=120&&Array.isArray(project.elements)&&project.elements.length<=3000&&project.style&&typeof project.style==='object','Invalid dungeon project');
 const ids=new Set();
 for(const e of project.elements){check(typeof e.id==='string'&&e.id&&!ids.has(e.id)&&typeof e.type==='string'&&[e.x,e.y,e.w,e.h,e.x2,e.y2,e.rotation].every(Number.isFinite)&&e.w>0&&e.h>0,'Invalid dungeon element');ids.add(e.id);}
 check(typeof media?.id==='string'&&media.id&&media.type==='image/png'&&Number.isInteger(media.width)&&media.width>0&&Number.isInteger(media.height)&&media.height>0&&Math.abs(media.width/media.height/(project.widthCells/project.heightCells)-1)<.01,'Invalid dungeon image');
 // Existing overlays use normalized coordinates. Changing the grid may shift their meaning.
 const geometry=(s.markers||[]).length||(s.objects||[]).length||(s.fogStrokes||[]).length||(s.fogZones||[]).length||(s.forjaLighting?.lights||[]).length||(s.forjaLighting?.walls||[]).length||(c.forjaAtlas?.tokens||[]).some(t=>t.sceneId===sceneId)||(c.forjaEntities?.appearances||[]).some(a=>a.scene?.id===sceneId&&a.position);
 if(geometry&&s.imageId)check(s.mapProject?.widthCells===project.widthCells&&s.mapProject?.heightCells===project.heightCells,'No cambies dimensiones mientras existan anotaciones, niebla, luces o fichas');
 Object.assign(s,{sourceType:'dungeon',mapProject:structuredClone(project),imageId:media.id,imageName:media.name,imageType:media.type,imageWidth:media.width,imageHeight:media.height,rotationQuarterTurns:0,updatedAt:media.now});
 return c;
}
