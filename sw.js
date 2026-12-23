/* Keep legacy and candidate assets available during the compatibility period. */
const CACHE = "forja-narrador-candidate-auto-stats-23122026";
const ASSETS = [
  "./",
  "./index.html",
  "./legacy.html",
  "./src/entry-compat.js",
  "./forja-agenda.html",
  "./forja-boards.html",
  "./forja-clock.html",
  "./forja-combat.html",
  "./forja-db-lab.html",
  "./forja-entities.html",
  "./src/entity-registry.css?v=23122026",
  "./forja-lore.html",
  "./src/lore-model.mjs",
  "./src/lore-model.mjs?v=notes-4",
  "./src/forja-db.mjs?v=notes-4",
  "./src/lore-editor.mjs?v=masonry-6",
  "./src/lore-editor.mjs?v=mosaic-5",
  "./src/lore-editor.mjs?v=notes-4",
  "./src/lore-editor.mjs",
  "./src/lore-editor.mjs?v=book-3",
  "./src/lore-editor.mjs?v=lore-load-2",
  "./src/forja-theme.mjs?v=lore-load-2",
  "./src/forja-db.mjs?v=lore-load-2",
  "./forja-history.html",
  "./forja-dungeon.html",
  "./forja-generator.html",
  "./forja-narrative.html",
  "./forja-player-preview.html",
  "./forja-session.html",
  "./src/session-preview.mjs?v=23122026",
  "./src/session-battle.mjs",
  "./src/session-battle.mjs?v=auto-stats-1",
  "./src/session-battle-model.mjs?v=auto-stats-1",
  "./src/combat.mjs?v=auto-stats-1",
  "./src/combat-service.mjs?v=auto-stats-1",
  "./src/session-battle.css?v=auto-stats-1",
  "./src/session-preview.mjs?v=auto-stats-1",
  "./src/session-battle-model.mjs",
  "./src/session-battle.css?v=23122026",
  "./src/forja-theme.mjs?v=23122026",
  "./src/campaign-drawer.mjs?v=23122026",
  "./src/campaign-drawer.css?v=23122026",
  "./forja.html",
  "./src/agenda-editor.mjs",
  "./src/agenda-pickers.mjs",
  "./src/campaign-calendar.mjs",
  "./src/agenda-service.mjs",
  "./src/agenda.mjs",
  "./src/atlas-candidate.css",
  "./src/atlas-authoring.mjs",
  "./src/atlas-model.mjs",
  "./src/atlas-objects.mjs",
  "./src/atlas-service.mjs",
  "./src/backup-zip.mjs",
  "./src/board-service.mjs",
  "./src/boards-editor.mjs",
  "./src/boards.css",
  "./src/boards.mjs",
  "./src/campaign-clock.mjs",
  "./src/campaign-management.mjs",
  "./src/clock-service.mjs",
  "./src/combat-editor.mjs",
  "./src/combat-service.mjs",
  "./src/combat.mjs",
  "./src/developer-home.mjs",
  "./src/developer-model.mjs",
  "./src/ficha-model.mjs",
  "./src/ficha-editor.mjs",
  "./src/story-model.mjs",
  "./src/story-sync.mjs",
  "./src/story-service.mjs",
  "./src/story-editor.mjs",
  "./src/history-candidate.mjs",
  "./src/history-candidate.css",
  "./src/rich-description.mjs",
  "./src/ficha-image-service.mjs",
  "./src/ficha-authoring.mjs",
  "./src/ficha-authoring-service.mjs",
  "./src/organisation-model.mjs",
  "./src/organisation-service.mjs",
  "./src/organisation-editor.mjs",
  "./src/developer-service.mjs",
  "./src/entities.mjs",
  "./src/entity-service.mjs",
  "./src/dungeon-adapter.mjs",
  "./src/dungeon-model.mjs",
  "./src/dungeon-library-model.mjs",
  "./src/dungeon-library.mjs",
  "./src/dungeon-service.mjs",
  "./src/forja-db.mjs",
  "./src/trash-model.mjs",
  "./src/trash-service.mjs",
  "./src/forja-theme.mjs",
  "./src/forja-theme.mjs?v=atlas-sheet-10",
  "./src/campaign-drawer.mjs",
  "./src/campaign-drawer.mjs?v=panel-1",
  "./src/campaign-drawer.css?v=panel-1",
  "./src/role-gate.mjs",
  "./src/role-gate.css",
  "./src/forja-ui.css",
  "./src/generator-chain.mjs",
  "./src/generator-editor.mjs",
  "./src/generator-engine.mjs",
  "./src/generator-model.mjs",
  "./src/generator-service.mjs",
  "./src/generator-templates.mjs",
  "./src/lighting-render.mjs",
  "./src/lighting.mjs",
  "./src/narrative-editor.mjs",
  "./src/narrative-engine.mjs",
  "./src/narrative-service.mjs",
  "./src/play-desk.mjs",
  "./src/play-model.mjs",
  "./src/play-service.mjs",
  "./src/player-view.mjs",
  "./src/player.css",
  "./src/projection-controller.mjs",
  "./src/projection-model.mjs",
  "./src/projection-render.mjs",
  "./src/session-model.mjs",
  "./src/session-preview.mjs",
  "./styles.css?v=2.15.7",
  "./compat/app.js?v=2.15.7",
  "./compat/history.js?v=2.15.7",
  "./compat/diary.js?v=2.15.7",
  "./compat/workspace.js?v=2.15.7",
  "./compat/world.js?v=2.15.7",
  "./compat/atlas.js?v=2.15.7",
  "./dungeon.js?v=2.15.7",
  "./manifest.webmanifest",
  "./assets/icon.svg",
  "./assets/statues/gladiador.png",
  "./assets/statues/poseidon.png",
  "./assets/statues/afrodita.png",
  "./assets/statues/bailarina.png"
];
const STATIC = new Set(ASSETS.map(p=>new URL(p,self.registration.scope).href));
self.addEventListener("install",event=>{
 event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS.map(p=>new Request(new URL(p,self.registration.scope),{cache:"reload"})))));
});
self.addEventListener("activate",event=>{
 event.waitUntil(self.clients.claim());
 // Do not delete other apps' caches or the legacy rollback cache.
});
self.addEventListener("fetch",event=>{
 if(event.request.method!=="GET")return;
 const url=new URL(event.request.url);
 if(url.origin!==self.location.origin||!url.href.startsWith(self.registration.scope))return;
 const exact=STATIC.has(url.href);
 const clean=new URL(url.href);clean.search="";clean.hash="";
 const compatibilityNav=event.request.mode==="navigate"&&STATIC.has(clean.href);
 const sharedPanel=["/src/forja-theme.mjs","/src/campaign-drawer.mjs","/src/campaign-drawer.css"].some(path=>clean.pathname.endsWith(path));
 if(!exact&&!compatibilityNav&&!sharedPanel)return;
 event.respondWith((async()=>{
  try{
   const response=await fetch(event.request,sharedPanel||compatibilityNav?{cache:'no-cache'}:undefined);
   if(response.ok&&(exact||sharedPanel)){const cache=await caches.open(CACHE);await cache.put(event.request,response.clone());}
   return response;
  }catch(error){
   const cache=await caches.open(CACHE),saved=await cache.match(exact||sharedPanel?event.request:clean.href);
   if(saved)return saved;throw error;
  }
 })());
});
