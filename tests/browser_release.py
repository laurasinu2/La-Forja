"""Synthetic release smoke test. Never reads a private campaign or uploads a ZIP."""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
def unlock(page, remember=False):
    page.locator("#chooseDmRole").click()
    page.locator("#dmPassword").fill("Forja-sintetica-2026")
    if page.locator("#dmPasswordConfirm").is_visible():
        page.locator("#dmPasswordConfirm").fill("Forja-sintetica-2026")
    if remember:
        page.locator("#rememberDmDevice").check()
    page.locator("#dmAuthForm button[type=submit]").click()
    page.locator("#roleGate").wait_for(state="detached")

ROOT = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(ROOT)))
Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}/"
try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(service_workers="block")
        page = context.new_page()
        errors = []
        console_errors = []
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        def wait_map():
            try:
                page.locator("#stage").wait_for(state="visible", timeout=10000)
            except Exception as exc:
                state = page.evaluate("""() => ({status:document.querySelector('#status')?.textContent,empty:document.querySelector('#map-empty')?.textContent,campaign:document.querySelector('#campaign')?.value,scene:document.querySelector('#scene')?.value,image:document.querySelector('#map')?.naturalWidth})""")
                raise AssertionError((state, errors, console_errors)) from exc
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(base + "forja-db-lab.html")
        unlock(page,remember=True)
        checks = page.evaluate("""async () => {
          const dbm=await import('./src/forja-db.mjs'),zip=await import('./src/backup-zip.mjs'),gen=await import('./src/generator-service.mjs'),chain=await import('./src/generator-chain.mjs'),model=await import('./src/generator-model.mjs'),ent=await import('./src/entities.mjs'),atlas=await import('./src/atlas-service.mjs'),clock=await import('./src/clock-service.mjs'),cm=await import('./src/campaign-clock.mjs'),combat=await import('./src/combat-service.mjs'),projection=await import('./src/projection-render.mjs'),lights=await import('./src/lighting.mjs');
          const checks=[];function check(v,n){if(!v)throw Error(n);checks.push(n);}
          const db=await dbm.openForjaDB(),canvas=document.createElement('canvas');canvas.width=100;canvas.height=100;const ctx=canvas.getContext('2d');ctx.fillStyle='#ff0000';ctx.fillRect(0,0,100,100);
          const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
          const profile={version:5,activeCampaignId:'a',campaigns:[{id:'a',version:8,campaignName:'Prueba sintética',entries:[{id:'l',name:'Puerto',type:'locations',description:'Lugar'}],world:{characters:[],creatures:[],organisations:[]},diary:{missions:[]},history:{chapters:[],events:[]},gameCalendar:{currentDay:1,startMonth:0,daysPerMonth:30},atlas:{currentSceneId:'s',scenes:[{id:'s',name:'Mapa',imageId:'im',discovered:true,fogBase:'covered',fogZones:[{id:'z',x:0,y:0,width:.5,height:1,revealed:true}],fogStrokes:[],markers:[]}]},session:{pinnedMissionIds:[]}},{id:'b',campaignName:'Aislada',entries:[]}]};
          const source=await zip.writeZip(new Map([['profile.json',new Blob([JSON.stringify(profile)])],['media-index.json',new Blob([JSON.stringify([{id:'im',name:'fixture.png',type:'image/png',path:'media/im'}])])],['media/im',blob]]));
          localStorage.setItem('forja-narrador-profile-v3','legacy sentinel');
          const parsedSource=await zip.parseBackup(source);check(parsedSource.media[0].blob.size===blob.size&&parsedSource.media[0].sha256===await dbm.hashBlob(blob),'ZIP extraction preserves independent original bytes');
          await zip.importBackup(db,source);check((await zip.verifyCandidate(db)).media===1,'original migration');
          let s=await dbm.readCandidateProfile(db),c=s.profile.campaigns[0];
          const refs=model.generatorContext(ent.buildRegistry(s.profile),'a',{location:ent.entityRef('a','entries','l')});
          const batch=chain.generateChain(s.profile,'a',{seed:'test',context:refs,existing:true},()=>crypto.randomUUID(),'2026-01-01');
          await gen.saveGeneratedChain(db,'a',s.revision,batch);s=await dbm.readCandidateProfile(db);
          check(s.profile.campaigns[0].world.characters.length===1,'chain saved');
          await dbm.undoGenerated(db,'a',s.revision);s=await dbm.readCandidateProfile(db);
          check(dbm.equal(s.profile,profile),'undo batch restores profile');
          await atlas.saveAtlas(db,'a',s.revision,{type:'token',sceneId:'s',token:{id:'t',sceneId:'s',name:'Grupo',x:.25,y:.5,color:'#668e82'}});
          s=await dbm.readCandidateProfile(db);c=s.profile.campaigns[0];
          await atlas.saveAtlas(db,'a',s.revision,{type:'lighting',sceneId:'s',document:{...lights.defaultLighting(),enabled:true,mode:'day'}});
          s=await dbm.readCandidateProfile(db);c=s.profile.campaigns[0];
          await clock.saveClock(db,'a',s.revision,cm.advanceClock(cm.clockForCampaign(c),60).clock);
          s=await dbm.readCandidateProfile(db);c=s.profile.campaigns[0];
          const before=cm.clockForCampaign(c).seconds;
          await combat.saveCombat(db,'a',s.revision,{type:'start',sceneId:'s',participants:[{id:'p',name:'Grupo',tokenId:'t',initiative:10,hp:10,maxHp:10,condition:''}]});
          s=await dbm.readCandidateProfile(db);await combat.saveCombat(db,'a',s.revision,{type:'next'});s=await dbm.readCandidateProfile(db);c=s.profile.campaigns[0];
          check(cm.clockForCampaign(c).seconds===before+6,'combat round clock');
          await combat.saveCombat(db,'a',s.revision,{type:'finish'});s=await dbm.readCandidateProfile(db);c=s.profile.campaigns[0];
          const stored=await dbm.readCandidateMedia(db,'im');check(stored.blob.size===blob.size&&await dbm.hashBlob(stored.blob)===await dbm.hashBlob(blob),'stored PNG bytes match original');
          // Reproduce an old broken import after campaign edits, then recover.
          const empty=new Blob([],{type:'image/png'}),emptyHash=await dbm.hashBlob(empty);
          await new Promise((ok,no)=>{const tx=db.transaction('media','readwrite');tx.objectStore('media').put({...stored,blob:empty,sha256:emptyHash});tx.oncomplete=ok;tx.onabort=()=>no(tx.error);});
          let refused=false;try{await zip.verifiedExport(db);}catch{refused=true;}check(refused,'export blocks truncated original media');
          const recovered=await zip.recoverEmptyMedia(db);check(recovered.recovered===1,'empty media recovered from original archive');
          const repaired=await dbm.readCandidateMedia(db,'im');check(repaired.blob.size===blob.size&&await dbm.hashBlob(repaired.blob)===await dbm.hashBlob(blob),'recovered bytes match independent original');
          const afterRepair=await dbm.readCandidateProfile(db);check(dbm.equal(afterRepair.profile,s.profile),'recovery preserves edited campaign');s=afterRepair;
          check((await zip.recoverEmptyMedia(db)).recovered===0,'recovery idempotent');
          const image=new Image(),url=URL.createObjectURL(repaired.blob);image.src=url;await image.decode();
          const frame=await projection.makeProjection(c,c.atlas.scenes[0],image,{tokens:[],observer:null,names:false});
          const bitmap=await createImageBitmap(frame.frame);ctx.drawImage(bitmap,0,0);bitmap.close();URL.revokeObjectURL(url);
          check(ctx.getImageData(25,50,1,1).data[0]===255,'revealed pixel');
          check([...ctx.getImageData(75,50,1,1).data].join(',')==='0,0,0,255','covered pixel redacted');
          // Create a new image and scene, then undo without touching existing media.
          const prior=s;
          const created=await atlas.createAtlasRecord(db,'a',s.revision,{type:'createScene',id:'child',name:'Ciudad nueva',parentId:'s'},new File([blob],'new-map.png',{type:'image/png'}));
          s=await dbm.readCandidateProfile(db);const child=s.profile.campaigns[0].atlas.scenes.find(x=>x.id==='child');
          check(child.parentSceneId==='s'&&child.fogBase==='covered'&&child.imageId,'new scene saved');
          check(await dbm.hashBlob((await dbm.readCandidateMedia(db,child.imageId)).blob)===await dbm.hashBlob(blob),'new map bytes preserved');
          await dbm.undoAtlas(db,'a',created.revision);s=await dbm.readCandidateProfile(db);
          check(dbm.equal(s.profile,prior.profile)&&!(await dbm.readCandidateMedia(db,child.imageId)),'undo scene and new media');
          const mark=await atlas.createAtlasRecord(db,'a',s.revision,{type:'createMarker',id:'newmarker',sceneId:'s',name:'Taberna',category:'tavern',visibility:'dm',entryId:'l',position:{x:.1,y:.3}});
          s=await dbm.readCandidateProfile(db);check(s.profile.campaigns[0].atlas.scenes[0].markers[0].primaryEntryId==='l','new linked marker saved');
          await atlas.saveAtlas(db,'a',s.revision,{type:'editMarker',sceneId:'s',markerId:'newmarker',patch:{category:'secret',visibility:'dm',mapSize:2}});
          s=await dbm.readCandidateProfile(db);check(s.profile.campaigns[0].atlas.scenes[0].markers[0].category==='secret','marker property saved');
          await dbm.undoAtlas(db,'a',s.revision);s=await dbm.readCandidateProfile(db);
          // Undo only the latest operation; recreate a clean fixture for map tests below.
          const createdMarker=s.profile.campaigns[0].atlas.scenes[0].markers[0];check(createdMarker.category==='tavern','marker property restored');
          const linkBefore=s;
          await atlas.saveAtlas(db,'a',s.revision,{type:'editMarker',sceneId:'s',markerId:'newmarker',patch:{sheetLink:{mode:'',id:''},relatedEntryIds:[]}});
          s=await dbm.readCandidateProfile(db);const unlinked=s.profile.campaigns[0].atlas.scenes[0].markers[0];
          check(unlinked.sheetMode===''&&unlinked.primaryEntryId===''&&unlinked.relatedEntryIds.length===0,'marker links cleared');
          await dbm.undoAtlas(db,'a',s.revision);s=await dbm.readCandidateProfile(db);check(dbm.equal(s.profile,linkBefore.profile),'marker link undo preserves full profile');
          await atlas.saveAtlas(db,'a',s.revision,{type:'editMarker',sceneId:'s',markerId:'newmarker',patch:{category:'merchant',sheetLink:{mode:'',id:''}}});
          s=await dbm.readCandidateProfile(db);const unlinkedBeforeSheet=s;
          const createdSheet=await atlas.createAtlasRecord(db,'a',s.revision,{type:'createMarkerSheet',id:'merchant-sheet',sceneId:'s',markerId:'newmarker',name:'Mercader'});
          s=await dbm.readCandidateProfile(db);
          check(s.profile.campaigns[0].atlas.markerSheets.find(x=>x.id==='merchant-sheet')?.kind==='creature','internal sheet stored');
          check(s.profile.campaigns[0].atlas.scenes[0].markers[0].internalSheetId==='merchant-sheet','sheet link stored');
          await dbm.undoAtlas(db,'a',createdSheet.revision);s=await dbm.readCandidateProfile(db);check(dbm.equal(s.profile,unlinkedBeforeSheet.profile),'undo sheet and marker link');
          // Restore fixture explicitly: undo is deliberately limited to the last revision.
          await atlas.saveAtlas(db,'a',s.revision,{type:'editMarker',sceneId:'s',markerId:'newmarker',patch:{category:'tavern',sheetLink:{mode:'notebook',id:'l'}}});
          s=await dbm.readCandidateProfile(db);check(s.profile.campaigns[0].atlas.scenes[0].markers[0].primaryEntryId==='l','fixture linked again');
          const replacementScene=await atlas.createAtlasRecord(db,'a',s.revision,{type:'createScene',id:'replacement-test',name:'Map test'},new File([blob],'original.png',{type:'image/png'}));
          s=await dbm.readCandidateProfile(db);const oldMap=s.profile.campaigns[0].atlas.scenes.find(x=>x.id==='replacement-test').imageId;
          const beforeReplace=s;
          const replaced=await atlas.replaceAtlasImage(db,'a',s.revision,'replacement-test',new File([blob],'replacement.png',{type:'image/png'}));
          s=await dbm.readCandidateProfile(db);const newMap=s.profile.campaigns[0].atlas.scenes.find(x=>x.id==='replacement-test').imageId;
          check(oldMap!==newMap&&!!await dbm.readCandidateMedia(db,oldMap),'replacement preserves original media');
          await dbm.undoAtlas(db,'a',replaced);s=await dbm.readCandidateProfile(db);
          check(dbm.equal(s.profile,beforeReplace.profile)&&!(await dbm.readCandidateMedia(db,newMap)),'undo replacement restores prior map');
          // Further edits are intentionally retained in this synthetic campaign.
          s=await dbm.readCandidateProfile(db);
          const dupBase=await dbm.readCandidateProfile(db);
          const baseMarker=await atlas.createAtlasRecord(db,'a',dupBase.revision,{type:'createMarker',id:'dup-source',sceneId:'s',name:'Original',category:'poi',visibility:'visible',entryId:'l',position:{x:.1,y:.3}});
          const marked=await dbm.readCandidateProfile(db);
          const duplicated=await atlas.createAtlasRecord(db,'a',marked.revision,{type:'duplicateScene',id:'dup-scene',sourceId:'s',name:'Copia',copyMarkers:true,markerIds:marked.profile.campaigns[0].atlas.scenes[0].markers.map((_,i)=>'dup-marker-'+i)});
          s=await dbm.readCandidateProfile(db);const copied=s.profile.campaigns[0].atlas.scenes.find(x=>x.id==='dup-scene');
          check(copied.imageId===marked.profile.campaigns[0].atlas.scenes[0].imageId&&copied.markers.length===marked.profile.campaigns[0].atlas.scenes[0].markers.length&&copied.markers.every((m,i)=>m.id==='dup-marker-'+i&&m.visibility==='dm')&&!copied.discovered,'duplicate scene and private markers');
          await dbm.undoAtlas(db,'a',duplicated.revision);s=await dbm.readCandidateProfile(db);
          check(dbm.equal(s.profile,marked.profile)&&!!(await dbm.readCandidateMedia(db,copied.imageId)),'undo duplicate preserves shared image');
          // Check actual flattened pixels, not just public flag filtering.
          const objectsBefore=s;
          const draw={id:'annotation',kind:'line',x1:.1,y1:.4,x2:.9,y2:.4,text:'',visibleToPlayers:true};
          await atlas.saveAtlas(db,'a',s.revision,{type:'objects',action:'add',sceneId:'s',object:draw});
          s=await dbm.readCandidateProfile(db);c=s.profile.campaigns[0];
          check(c.atlas.scenes[0].objects[0].visibleToPlayers===false,'new drawing private');
          const projectionImage=new Image(),projectionURL=URL.createObjectURL(repaired.blob);projectionImage.src=projectionURL;await projectionImage.decode();
          async function pixelAt(x,y,objects){
            const result=await projection.makeProjection(c,c.atlas.scenes[0],projectionImage,{tokens:[],observer:null,names:false,objects});
            const bmp=await createImageBitmap(result.frame);ctx.drawImage(bmp,0,0);bmp.close();
            return [...ctx.getImageData(x,y,1,1).data].join(',');
          }
          check(await pixelAt(25,40,true)==='255,0,0,255','private annotation not projected');
          await atlas.saveAtlas(db,'a',s.revision,{type:'objects',action:'visibility',sceneId:'s',id:'annotation',value:true});
          s=await dbm.readCandidateProfile(db);c=s.profile.campaigns[0];
          check(await pixelAt(25,40,false)==='255,0,0,255','public annotation requires scene opt-in');
          check(await pixelAt(25,40,true)!=='255,0,0,255','approved annotation projected');
          check(await pixelAt(75,40,true)==='0,0,0,255','annotation under fog redacted');
          URL.revokeObjectURL(projectionURL);
          await dbm.undoAtlas(db,'a',s.revision);s=await dbm.readCandidateProfile(db);
          check(s.profile.campaigns[0].atlas.scenes[0].objects[0].visibleToPlayers===false,'undo object authorization');
          const checked=await zip.verifiedExport(db),parsed=await zip.parseBackup(checked);
          check(dbm.equal(parsed.profile,s.profile),'verified export after changes');
          check((await zip.verifyCurrent(db)).revision===s.revision,'current integrity');
          check(dbm.equal(s.profile.campaigns[1],profile.campaigns[1]),'campaign isolation');
          check(localStorage.getItem('forja-narrador-profile-v3')==='legacy sentinel','legacy untouched');
          db.close();return checks;
        }""")
        print("Browser integration:", checks, flush=True)
        for route in ["index.html","forja.html","forja-entities.html","forja-clock.html","forja-narrative.html","forja-boards.html","forja-agenda.html","forja-generator.html","forja-combat.html","forja-session.html","forja-player-preview.html"]:
            response = page.goto(base + route, wait_until="networkidle")
            assert response and response.ok, route
            assert not errors, (route, errors)
            print("Loaded", route, flush=True)
        # Actual controls, not just module import and page load.
        page.goto(base + "forja-session.html?campaign=a&scene=s")
        wait_map()
        page.locator("#fogToggle").click()
        page.wait_for_function("document.querySelector('#fogToggle').getAttribute('aria-expanded') === 'true'")
        page.locator("#fogReveal").click()
        page.locator("#map").click(position={"x": 20, "y": 20})
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Guardado confirmado')")
        assert "1 trazos" in page.locator("#fogStatus").inner_text()
        # One drag is one save, and its points survive reload.
        page.locator("#fogReveal").click()
        page.locator("#map").scroll_into_view_if_needed()
        box = page.locator("#map").bounding_box()
        page.mouse.move(box["x"]+box["width"]*.1, box["y"]+box["height"]*.2)
        page.mouse.down()
        page.mouse.move(box["x"]+box["width"]*.4, box["y"]+box["height"]*.2, steps=8)
        page.mouse.up()
        page.wait_for_function("parseInt(document.querySelector('#fogStatus').textContent.split(' · ')[1]) > 1")
        before_cancel = page.locator("#fogStatus").inner_text()
        page.locator("#fogHide").click()
        box = page.locator("#map").bounding_box()
        page.mouse.move(box["x"]+box["width"]*.1, box["y"]+box["height"]*.2)
        page.mouse.down()
        page.mouse.move(box["x"]+box["width"]*.3, box["y"]+box["height"]*.2, steps=4)
        page.keyboard.press("Escape")
        page.mouse.up()
        assert page.locator("#fogStatus").inner_text() == before_cancel
        page.locator("#fogOpacity").fill("25")
        page.locator("#fogOpacitySave").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Guardado confirmado')")
        page.reload()
        wait_map()
        page.locator("#fogToggle").click()
        assert page.locator("#fogOpacity").input_value() == "25"
        assert page.locator("#fogStatus").inner_text() == before_cancel
        page.locator("#fogToggle").click()
        page.locator("#lightingToggle").click()
        page.wait_for_function("document.querySelector('#lightingToggle').getAttribute('aria-expanded') === 'true'")
        assert page.locator("#lightEnabled").is_checked()
        page.locator("#lightMode").select_option("night")
        page.locator("#lightSave").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Guardado confirmado')")
        page.reload()
        wait_map()
        page.locator("#lightingToggle").click()
        assert page.locator("#lightMode").input_value() == "night", "Lighting mode persisted"
        page.locator("#lightMode").select_option("day")
        page.locator("#lightSave").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Guardado confirmado')")
        page.locator("#lightingToggle").click()
        page.locator("#projectOpen").click()
        with page.expect_popup() as popup:
            page.locator("#projectStart").click()
        player = popup.value
        player.on("pageerror", lambda e: errors.append(str(e)))
        page.wait_for_function("!document.querySelector('#projectPublish').disabled")
        page.locator("#projectTokens input[value='t']").check()
        page.locator("#projectControl").select_option("t")
        page.locator("#projectPublish").click()
        player.locator("#playerMap").wait_for(state="visible")
        player.wait_for_function("document.querySelector('#playerMap').naturalWidth > 0")
        assert player.locator("#publicTime").inner_text() == ""
        assert player.locator(".player-brand").inner_text()=="La Forja · Jugador"
        assert player.locator(".f-shell").count()==0
        assert player.locator("[data-forja-theme-toggle]").count()==0
        assert player.locator("#playerMove").is_visible()
        player.locator("#playerMove").click()
        player.locator("#playerMap").click(position={"x": 20, "y": 20})
        page.locator("#projectRequests").get_by_role("button", name="Rechazar", exact=True).wait_for(state="visible")
        page.locator("#projectRequests").get_by_role("button", name="Rechazar", exact=True).click()
        page.locator("#projectTokens input[value='t']").uncheck()
        player.locator("#playerMove").wait_for(state="hidden")
        page.locator("#campaign").select_option("b")
        player.locator("#playerMap").wait_for(state="hidden")
        page.locator("#projectStop").click()
        assert not errors, errors
        print("Lighting controls, persistence, popup, revoked token and campaign isolation checked", flush=True)
        page.locator("#campaign").select_option("a")
        wait_map()
        page.locator("#authorToggle").click()
        page.locator("#newMarkerName").fill("Marcador de prueba")
        page.locator("#newMarkerEntry").select_option("l")
        page.locator("#markerCreate button").click()
        page.locator("#map").click(position={"x": 20, "y": 20})
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Guardado confirmado')")
        assert "Marcador de prueba" in page.locator("#marker-list").inner_text()
        page.locator("#newSceneName").fill("Escena de prueba")
        page.locator("#sceneCreate button").first.click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Guardado confirmado')")
        assert page.locator("#scene option:checked").inner_text() == "Escena de prueba"
        # Reuse the full original dungeon editor against the candidate storage only.
        new_scene = page.locator("#scene").input_value()
        page.locator("#openDungeon").click()
        page.wait_for_url("**/forja-dungeon.html?*")
        page.locator("#dungeonView").wait_for(state="visible")
        page.locator("[data-forja-theme-toggle]").click()
        assert page.locator("html").get_attribute("data-theme")=="light"
        page.locator("[data-forja-theme-toggle]").click()
        assert page.locator("html").get_attribute("data-theme")=="dark"
        page.locator("[data-dungeon-tool='room']").click()
        overlay = page.locator("#dungeonOverlayCanvas").bounding_box()
        assert overlay and overlay["width"] > 0 and overlay["height"] > 0
        page.mouse.move(overlay["x"]+overlay["width"]*.2, overlay["y"]+overlay["height"]*.2)
        page.mouse.down()
        page.mouse.move(overlay["x"]+overlay["width"]*.45, overlay["y"]+overlay["height"]*.45, steps=8)
        page.mouse.up()
        page.wait_for_function("""() => window.ForjaApp.getState().atlas.scenes.find(s => s.id === new URLSearchParams(location.search).get('scene')).mapProject.elements.length > 0""")
        page.once("dialog", lambda dialog: dialog.accept())
        page.locator("#dungeonSaveBack").click()
        page.wait_for_url("**/forja-session.html?*")
        wait_map()
        assert page.locator("#scene").input_value() == new_scene
        persisted = page.evaluate("""async () => {const m=await import('./src/forja-db.mjs'),db=await m.openForjaDB();try{const p=await m.readCandidateProfile(db),s=p.profile.campaigns.find(c=>c.id==='a').atlas.scenes.find(s=>s.id===new URLSearchParams(location.search).get('scene'));const image=await m.readCandidateMedia(db,s.imageId);return s.sourceType==='dungeon'&&s.mapProject.elements.some(e=>e.type==='room')&&image.blob.size>0&&s.fogBase==='covered';}finally{db.close();}}""")
        assert persisted, "Dungeon project and PNG were not persisted"
        print("Dungeon editor room, atomic PNG and return to Atlas checked", flush=True)
        library_checks = page.evaluate("""async () => {
          const lib=await import('./src/dungeon-library.mjs');
          const results=[];const check=(v,m)=>{if(!v)throw Error(m);results.push(m);};
          const canvas=document.createElement('canvas');canvas.width=12;canvas.height=12;canvas.getContext('2d').fillRect(0,0,12,12);
          const asset={id:'table:original',objectType:'table',name:'Fixture',mime:'image/png',dataUrl:canvas.toDataURL('image/png'),width:12,height:12,aspect:1,createdAt:1,updatedAt:2,unknown:'preserve'};
          check((await lib.migrateObjectLibrary()).noSource===true,'missing legacy library does not create it');
          const db=await new Promise((ok,no)=>{const r=indexedDB.open('forja-object-image-library',1);r.onupgradeneeded=()=>{const s=r.result.createObjectStore('assets',{keyPath:'id'});s.createIndex('objectType','objectType');s.createIndex('updatedAt','updatedAt');};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
          await new Promise((ok,no)=>{const tx=db.transaction('assets','readwrite');tx.objectStore('assets').add(asset);tx.oncomplete=ok;tx.onabort=()=>no(tx.error);});
          check((await lib.migrateObjectLibrary()).added===1,'copy library asset');
          check((await lib.migrateObjectLibrary()).skipped===1,'copy idempotent');
          const file=await lib.exportObjectLibrary(),archive=JSON.parse(await file.text());
          check(archive.records.length===1&&JSON.stringify(archive.records[0])===JSON.stringify(asset),'archive preserves metadata and bytes');
          check((await lib.importObjectLibrary(file)).skipped===1,'archive reimport idempotent');
          canvas.getContext('2d').clearRect(0,0,12,12);
          const other={...asset,dataUrl:canvas.toDataURL('image/png')};let rejected=false;
          try{await lib.mergeObjectLibrary([{...asset,id:'table:new'},other]);}catch{rejected=true;}
          check(rejected&&JSON.parse(await (await lib.exportObjectLibrary()).text()).records.length===1,'collision rejects entire merge');
          const untouched=await new Promise((ok,no)=>{const r=db.transaction('assets','readonly').objectStore('assets').get(asset.id);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});db.close();
          check(JSON.stringify(untouched)===JSON.stringify(asset),'legacy asset unchanged');
          return results;
        }""")
        print("Object library:", library_checks, flush=True)
        # Existing notebook and generated creature/character records share the new editor.
        page.goto(base + "forja-entities.html?campaign=a&entity=" + '%5B%22a%22%2C%22entries%22%2C%22%22%2C%22l%22%5D')
        page.locator("#expandedFields").get_by_label("Nombre", exact=True).wait_for(state="visible")
        page.locator("#expandedFields").get_by_label("Nombre", exact=True).fill("Puerto revisado")
        page.locator("#expandedFields").get_by_text("Inventario comercial", exact=True).click()
        inventory = page.locator("#expandedFields details").filter(has=page.get_by_text("Inventario comercial", exact=True))
        inventory.get_by_role("button", name="Añadir fila").click()
        inventory.get_by_label("Artículo").fill("Cuerda")
        inventory.get_by_label("Precio").fill("2")
        inventory.get_by_label("Moneda").select_option("sp")
        page.locator("#basicSave").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Ficha guardada')")
        page.reload()
        page.locator("#expandedFields").get_by_label("Nombre", exact=True).wait_for(state="visible")
        assert page.locator("#expandedFields").get_by_label("Nombre", exact=True).input_value() == "Puerto revisado"
        page.locator("#expandedFields").get_by_text("Inventario comercial", exact=True).click()
        assert inventory.get_by_label("Artículo").input_value() == "Cuerda"
        assert inventory.get_by_label("Precio").input_value() == "2"
        assert inventory.get_by_label("Moneda").input_value() == "sp"
        page.once("dialog", lambda dialog: dialog.accept())
        page.locator("#basicUndo").click()
        page.wait_for_function("document.querySelector('#expandedFields input').value === 'Puerto'")
        assert not errors, errors
        print("Expanded notebook editor, vendor inventory persistence and undo checked", flush=True)
        page.locator("#manualPanel summary").click()
        page.locator("#manualName").fill("Tienda manual")
        page.locator("#manualSubtype").select_option("shop")
        page.locator("#manualTarget").select_option("l")
        page.locator("#manualForm button").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Ficha creada')")
        assert page.locator("#expandedFields").get_by_label("Nombre", exact=True).input_value() == "Tienda manual"
        assert page.locator("#locationHint").inner_text() == "Ubicación: Puerto"
        page.locator("#moveTarget").select_option("")
        page.locator("#moveFicha button").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Ficha movida')")
        assert page.locator("#moveTarget").input_value() == ""
        page.once("dialog", lambda d: d.accept())
        page.locator("#manualUndo").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Organización restaurada')")
        assert page.locator("#moveTarget").input_value() == "l"
        page.once("dialog", lambda d: d.accept("Copia manual"))
        page.locator("#duplicateFicha").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Ficha creada')")
        assert page.locator("#expandedFields").get_by_label("Nombre", exact=True).input_value() == "Copia manual"
        page.once("dialog", lambda d: d.accept())
        page.locator("#manualUndo").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Organización restaurada')")
        assert "Copia manual" not in page.locator("#list").inner_text()
        assert not errors, errors
        print("Manual notebook create, move, duplicate and undo checked", flush=True)
        page.goto(base+"forja-entities.html?campaign=a&entity=%5B%22a%22%2C%22entries%22%2C%22%22%2C%22l%22%5D")
        page.locator("#notebookLinks").get_by_role("button",name="Añadir conexión").wait_for(state="visible")
        page.locator("#notebookLinks").get_by_label("Destino de conexión",exact=True).select_option(label="Tienda manual")
        page.locator("#notebookLinks").get_by_label("Etiqueta de conexión",exact=True).fill("Camino comercial")
        page.locator("#notebookLinks").get_by_role("button",name="Añadir conexión").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Vínculo guardado')")
        page.reload()
        page.locator("#notebookLinks").get_by_role("button",name="Guardar conexión").wait_for(state="visible")
        assert page.locator("#notebookLinks").get_by_label("Etiqueta de conexión",exact=True).first.input_value()=="Camino comercial"
        page.once("dialog",lambda d:d.accept())
        page.locator("#notebookLinks").get_by_role("button",name="Quitar conexión").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Vínculo guardado')")
        assert page.locator("#notebookLinks").get_by_role("button",name="Guardar conexión").count()==0
        page.once("dialog",lambda d:d.accept())
        page.locator("#manualUndo").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Organización restaurada')")
        assert page.locator("#notebookLinks").get_by_role("button",name="Guardar conexión").count()==1
        print("Original notebook link editing, persistence and undo checked", flush=True)
        page.goto(base+"forja-generator.html?campaign=a")
        page.locator("#work").wait_for(state="visible")
        page.locator("#template").select_option("region")
        page.locator("#seed").fill("prueba-region")
        page.locator("#same").click()
        assert page.locator("#fields").get_by_label("Paisaje",exact=True).input_value()
        page.once("dialog",lambda d:d.accept())
        page.locator("#chainMode").click()
        page.locator("#chainTheme").select_option("exploration")
        page.locator("#chainSeed").fill("expedicion-prueba")
        page.locator("#chainGenerate").click()
        page.locator("#chainPanel").wait_for(state="visible")
        assert page.locator("#chainPreview details").count()==5
        page.locator("#chainPreview summary").first.click()
        page.locator("#chainPreview details").first.get_by_label("Nombre",exact=True).fill("Región de expedición editada")
        page.once("dialog",lambda d:d.accept())
        page.locator("#chainSave").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Conjunto guardado')")
        assert "Región de expedición editada" in page.locator("#saved").inner_text()
        page.once("dialog",lambda d:d.accept())
        page.locator("#undo").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Revisión')")
        assert page.locator("#saved a").count()==0
        print("Expanded generator, editable exploration chain, save and undo checked", flush=True)
        # Manual organisation child records share existing entities.
        org_checks=page.evaluate("""async () => {
          const dbm=await import('./src/forja-db.mjs'),f=await import('./src/ficha-authoring-service.mjs'),o=await import('./src/organisation-service.mjs'),db=await dbm.openForjaDB();
          try{
            let s=await dbm.readCandidateProfile(db);const create=async(op)=>{const r=await f.createManualFicha(db,'a',s.revision,op);s=await dbm.readCandidateProfile(db);return r.ref.id;};
            const character=await create({kind:'characters',name:'Maestre'}),org=await create({kind:'organisations',name:'Gremio de prueba'}),thing=await create({kind:'entries',type:'things',subtype:'item',name:'Sello'});
            const save=async op=>{await o.saveOrganisation(db,'a',s.revision,org,op);s=await dbm.readCandidateProfile(db);};
            await save({type:'levelAdd',id:'rank1',name:'Maestre'});
            await save({type:'memberAdd',id:'member1',characterId:character,levelId:'rank1',role:'Jefe',mode:'none',parents:[]});
            await save({type:'objectAdd',id:'orgObject',entryId:thing,relationship:'symbol',members:['member1'],purpose:'Identificar',finding:'Cofre',notes:''});
            const data=s.profile.campaigns.find(c=>c.id==='a').world.organisations.find(o=>o.id===org);
            if(data.members[0].characterId!==character||data.objects[0].notebookEntryId!==thing)throw Error('Organisation links not persisted');
            await dbm.undoFichaOrganization(db,'a',s.revision);s=await dbm.readCandidateProfile(db);
            if(s.profile.campaigns.find(c=>c.id==='a').world.organisations.find(o=>o.id===org).objects.length!==0)throw Error('Organisation undo failed');
            return {org,character,thing};
          }finally{db.close();}
        }""")
        page.goto(base + "forja-entities.html?campaign=a&entity=" + __import__("urllib.parse", fromlist=["quote"]).quote(__import__("json").dumps(["a","organisations","",org_checks["org"]],separators=(",",":"))))
        page.locator("#orgStructure").wait_for(state="visible")
        assert "Maestre" in page.locator("#orgStructure").inner_text()
        page.locator("#orgStructure").get_by_label("Nombre del nuevo rango").fill("Aprendiz")
        page.locator("#orgStructure").get_by_role("button",name="Añadir rango",exact=True).click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Organización guardada')")
        assert "Aprendiz" in page.locator("#orgStructure").inner_text()
        assert not errors, errors
        print("Organisation child transactions, undo and rank editor checked", flush=True)
        rich_checks=page.evaluate("""async () => {
          const m=await import('./src/rich-description.mjs');
          const html='<h2>Historia</h2><p><strong>Valle</strong> y <em>bosque</em></p><ul><li>Ruta</li></ul><a href="javascript:alert(1)" onclick="alert(1)">Malo</a><script>alert(1)</script><img src="https://invalid.example/a"><svg onload="alert(1)"></svg>';
          const r=m.richDocument(html);
          if(!r.html.includes('<strong>Valle</strong>')||!r.markdown.includes('**Valle**')||!r.markdown.includes('- Ruta')||/javascript:|onclick|<script|<img|<svg/.test(r.html))throw Error('Rich sanitization failed');
          const clean=m.cleanRich('<p>Texto <a href="https://example.com">link</a></p>');
          if(!clean.html.includes('https://example.com/')||!clean.html.includes('noopener'))throw Error('Link sanitization failed');
          return true;
        }""")
        assert rich_checks
        page.goto(base + "forja-entities.html?campaign=a&entity=" + '%5B%22a%22%2C%22entries%22%2C%22%22%2C%22l%22%5D')
        rich = page.get_by_role("textbox",name="Descripción enriquecida",exact=True)
        rich.fill("Historia del puerto")
        rich.press("Control+a")
        page.get_by_role("button",name="Negrita",exact=True).click()
        page.once("dialog",lambda d:d.accept())
        page.locator("#basicSave").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Ficha guardada')")
        page.reload()
        rich.wait_for(state="visible")
        assert rich.locator("b,strong").inner_text() == "Historia del puerto"
        assert "**Historia del puerto**" in page.locator("#raw").text_content()
        page.once("dialog",lambda d:d.accept())
        page.locator("#basicUndo").click()
        page.wait_for_function("!document.querySelector('.f-rich-editor').textContent.includes('Historia del puerto')")
        png = __import__("base64").b64decode(page.evaluate("""() => {const c=document.createElement('canvas');c.width=16;c.height=16;c.getContext('2d').fillRect(0,0,16,16);return c.toDataURL('image/png').split(',')[1]}"""))
        page.locator("#fichaImageFile").set_input_files({"name":"portrait.png","mimeType":"image/png","buffer":png})
        page.locator("#fichaImageSave").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Imagen guardada')")
        page.locator("#fichaImagePreview").wait_for(state="visible")
        page.reload()
        page.locator("#fichaImagePreview").wait_for(state="visible")
        assert page.locator("#fichaImagePreview").evaluate("(im) => im.naturalWidth") == 16
        page.once("dialog",lambda d:d.accept())
        page.locator("#fichaImageRemove").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Imagen guardada')")
        assert page.locator("#fichaImagePreview").is_hidden()
        page.once("dialog",lambda d:d.accept())
        page.locator("#basicUndo").click()
        page.locator("#fichaImagePreview").wait_for(state="visible")
        assert not errors, errors
        print("Rich description sanitation, formatting, image persistence and undo checked", flush=True)
        page.locator("#storyCreatePanel summary").click()
        page.locator("#storyCreate").get_by_label("Título nuevo").fill("Capítulo de prueba")
        page.locator("#storyCreate").get_by_role("button",name="Crear registro narrativo").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Registro narrativo guardado')")
        page.locator("#storyPanel").get_by_label("Título narrativo").fill("Capítulo revisado")
        page.locator("#storyPanel").get_by_role("button",name="Guardar registro narrativo").click()
        page.wait_for_function("document.querySelector('#title').textContent === 'Capítulo revisado'")
        page.locator("#storyCreate").get_by_label("Tipo de registro").select_option("missions")
        page.locator("#storyCreate").get_by_label("Título nuevo").fill("Misión de prueba")
        page.locator("#storyCreate").get_by_role("button",name="Crear registro narrativo").click()
        page.wait_for_function("document.querySelector('#title').textContent === 'Misión de prueba'")
        page.locator("#storyPanel").get_by_label("Título del hito").fill("Hito de prueba")
        page.locator("#storyPanel").get_by_role("button",name="Añadir hito").click()
        page.wait_for_function("document.querySelector('#title').textContent === 'Hito de prueba'")
        page.locator("#storyPanel").get_by_label("Estado narrativo").select_option("completed")
        page.locator("#storyPanel").get_by_role("button",name="Cambiar estado").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Registro narrativo guardado')")
        page.once("dialog",lambda d:d.accept())
        page.locator("#manualUndo").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Organización restaurada')")
        assert page.locator("#storyPanel").get_by_label("Estado narrativo").input_value() == "pending"
        assert not errors, errors
        print("Diary chapter, mission, milestone creation and status undo checked", flush=True)
        quest=page.evaluate("""async () => {
          const d=await import('./src/forja-db.mjs'),f=await import('./src/ficha-authoring-service.mjs'),db=await d.openForjaDB();
          try{const s=await d.readCandidateProfile(db);return (await f.createManualFicha(db,'a',s.revision,{kind:'entries',type:'quests',subtype:'secondary',name:'Ficha misión vinculada'})).ref.id;}finally{db.close();}
        }""")
        mission_id=page.evaluate("""async () => {const d=await import('./src/forja-db.mjs'),db=await d.openForjaDB();try{return (await d.readCandidateProfile(db)).profile.campaigns.find(c=>c.id==='a').diary.missions.find(m=>m.title==='Misión de prueba').id;}finally{db.close();}}""")
        def story_url(kind,ident):
            return base+"forja-entities.html?campaign=a&entity="+__import__("urllib.parse",fromlist=["quote"]).quote(__import__("json").dumps(["a",kind,"",ident],separators=(",",":")))
        page.goto(story_url("missions",mission_id))
        page.locator("#storyPanel").get_by_label("Ficha de misión del Cuaderno",exact=True).select_option(quest)
        page.locator("#storyPanel").get_by_role("button",name="Guardar registro narrativo").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Registro narrativo guardado')")
        page.goto(story_url("entries",quest))
        page.locator("#notebookLinks").get_by_label("Estado de la misión vinculada").select_option("active")
        page.locator("#notebookLinks").get_by_role("button",name="Cambiar estado desde Cuaderno").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Estado de misión guardado')")
        page.locator("#notebookLinks").get_by_role("button",name="Abrir misión del Diario").click()
        assert page.locator("#storyPanel").get_by_label("Estado narrativo").input_value()=="active"
        print("Reciprocal mission notebook linking and status update checked", flush=True)
        page.goto(base + "forja-history.html?campaign=a")
        page.locator("#historySettings summary").click()
        page.locator("#historyChapter").select_option(label="Capítulo revisado")
        page.once("dialog",lambda d:d.accept("Suceso visual A"))
        page.locator("#historyNewEvent").click()
        page.wait_for_function("document.querySelector('#historyStatus').textContent.startsWith('Guardado confirmado')")
        first=page.locator(".history-node").filter(has_text="Suceso visual A")
        first_id=first.get_attribute("data-event-id")
        page.once("dialog",lambda d:d.accept("Suceso visual B"))
        page.locator("#historyNewEvent").click()
        page.wait_for_function("document.querySelector('#historySelection').textContent.startsWith('Suceso visual B')")
        page.locator('[data-choice="Sucesos necesarios"] > summary').click()
        page.locator('[data-choice="Sucesos necesarios"] details summary').filter(has_text="Capítulo revisado").click()
        page.locator('[data-choice="Sucesos necesarios"]').get_by_label("Suceso visual A",exact=True).check()
        page.locator("#historyEditor").get_by_role("button",name="Guardar registro narrativo").click()
        page.wait_for_function("document.querySelectorAll('#historyEdges path').length === 1")
        second=page.locator(".history-node").filter(has_text="Suceso visual B")
        second.scroll_into_view_if_needed()
        x=second.evaluate("(n)=>parseFloat(n.style.left)")
        second.focus()
        second.press("ArrowRight")
        page.wait_for_function("(x)=>[...document.querySelectorAll('.history-node')].find(n=>n.textContent.includes('Suceso visual B'))?.style.left === (x+24)+'px'",arg=x)
        page.wait_for_function("document.querySelector('#historyStatus').textContent.startsWith('Guardado confirmado')")
        page.reload()
        page.locator("#historySettings summary").click()
        page.locator("#historyChapter").select_option(label="Capítulo revisado")
        assert second.evaluate("(n)=>parseFloat(n.style.left)") == x+24
        assert page.locator("#historyEdges path").count() == 1
        assert not errors, errors
        print("Visual History chapter, prerequisite edge, keyboard move and persistence checked", flush=True)
        assert page.locator("#historyDetails").is_hidden()
        page.locator(".history-node").filter(has_text="Suceso visual B").click()
        page.locator("#historyEntity").click()
        assert page.locator("#historyFichaModal").is_visible()
        assert page.locator("#historyFichaTitle").inner_text()=="Suceso visual B"
        page.locator("#historyFichaClose").click()
        page.locator("#historyClose").click()
        assert page.locator("#historyDetails").is_hidden()
        page.locator("#historyZoomIn").click()
        assert page.locator("#historyZoom").input_value()=="1.25"
        page.locator("#historyZoomOut").click()
        assert page.locator("#historyZoom").input_value()=="1"
        assert page.evaluate("document.documentElement.scrollHeight<=innerHeight+2")
        print("History full-height canvas, collapsible inspector, zoom and ficha modal checked",flush=True)
        page.locator(".history-node").filter(has_text="Suceso visual B").click()
        page.locator("#historyEditor").get_by_label("Estado narrativo",exact=True).select_option("locked")
        page.locator("#historyEditor").get_by_role("button",name="Cambiar estado").click()
        page.wait_for_function("document.querySelector('#historyStatus').textContent.startsWith('Guardado confirmado')")
        page.locator(".history-node").filter(has_text="Suceso visual A").click()
        page.locator("#historyEditor").get_by_label("Estado narrativo",exact=True).select_option("occurred")
        page.locator("#historyEditor").get_by_role("button",name="Cambiar estado").click()
        page.wait_for_function("document.querySelector('#historyStatus').textContent.startsWith('Guardado confirmado')")
        assert page.locator(".history-node").filter(has_text="Suceso visual B").get_attribute("data-state") == "available"
        assert not errors, errors
        print("History dependent state synchronization checked", flush=True)
        # Reversible archive of a synthetic notebook entry with a real image.
        ids=page.evaluate("""async () => {
          const d=await import('./src/forja-db.mjs'),f=await import('./src/ficha-authoring-service.mjs'),i=await import('./src/ficha-image-service.mjs'),db=await d.openForjaDB();
          try{
            let s=await d.readCandidateProfile(db);
            const parent=await f.createManualFicha(db,'a',s.revision,{kind:'entries',type:'things',subtype:'item',name:'Papelera padre'});
            s=await d.readCandidateProfile(db);
            const child=await f.createManualFicha(db,'a',s.revision,{kind:'entries',type:'things',subtype:'item',name:'Papelera ficha',parentId:parent.ref.id});
            // A persisted hierarchy relation protects the child too; use an unrelated leaf.
            s=await d.readCandidateProfile(db);
            const leaf=await f.createManualFicha(db,'a',s.revision,{kind:'entries',type:'things',subtype:'item',name:'Papelera libre'});
            s=await d.readCandidateProfile(db);
            const canvas=document.createElement('canvas');canvas.width=12;canvas.height=12;canvas.getContext('2d').fillRect(0,0,12,12);
            const blob=await new Promise(ok=>canvas.toBlob(ok,'image/png'));
            await i.saveFichaImage(db,leaf.ref,s.revision,new File([blob],'trash.png',{type:'image/png'}));
            s=await d.readCandidateProfile(db);
            const record=s.profile.campaigns.find(c=>c.id==='a').entries.find(e=>e.id===leaf.ref.id);
            return {parent:parent.ref.id,leaf:leaf.ref.id,record};
          }finally{db.close();}
        }""")
        def entity_url(id):
            return base+"forja-entities.html?campaign=a&entity="+__import__("urllib.parse",fromlist=["quote"]).quote(__import__("json").dumps(["a","entries","",id],separators=(",",":")))
        page.goto(entity_url(ids["parent"]))
        page.locator("#archiveCheck").click()
        assert "Referencias detectadas" in page.locator("#archiveHint").inner_text()
        page.locator("#archiveReferences").get_by_role("button",name="Abrir origen: Papelera ficha",exact=True).first.click()
        assert page.locator("#title").inner_text()=="Papelera ficha"
        assert not page.locator("#archiveReferences").inner_text()
        page.goto(entity_url(ids["parent"]))
        page.once("dialog",lambda d:d.accept())
        page.locator("#archiveFicha").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Error: Ficha referenciada')")
        page.goto(entity_url(ids["leaf"]))
        page.locator("#fichaImagePreview").wait_for(state="visible")
        page.locator("#detailText").fill("Nota que debe conservarse")
        page.locator("#detailTarget").select_option(__import__("json").dumps(["a","entries","",ids["parent"]],separators=(",",":")))
        page.locator("#detailForm button").click()
        page.locator("#save").click()
        page.wait_for_function("!document.querySelector('main').inert && document.querySelector('#save').disabled")
        page.locator("#details").get_by_role("button",name="Desvincular ficha").click()
        page.locator("#save").click()
        page.wait_for_function("!document.querySelector('main').inert && document.querySelector('#save').disabled")
        page.reload()
        detail=page.locator("#details article").filter(has_text="Nota que debe conservarse")
        detail.wait_for(state="visible")
        assert "Papelera" not in detail.inner_text()
        assert detail.get_by_role("button",name="Desvincular ficha").count()==0
        detail.get_by_role("button",name="Quitar",exact=True).click()
        page.locator("#save").click()
        page.wait_for_function("!document.querySelector('main').inert && document.querySelector('#save').disabled")
        page.locator("#fichaImagePreview").wait_for(state="visible")
        page.once("dialog",lambda d:d.accept())
        page.locator("#archiveFicha").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Ficha en papelera')")
        assert "Papelera libre" not in page.locator("#list").inner_text()
        assert "Papelera libre" in page.locator("#trashList").inner_text()
        archived=page.evaluate("""async (original) => {
          const d=await import('./src/forja-db.mjs'),z=await import('./src/backup-zip.mjs'),db=await d.openForjaDB();
          try{const p=await z.parseBackup(await z.verifiedExport(db));const c=p.profile.campaigns.find(c=>c.id==='a'),t=c.trash.find(t=>t.record?.id===original.id);return d.equal(t.record,original)&&p.media.some(m=>m.id===original.imageId)&&!c.entries.some(e=>e.id===original.id);}finally{db.close();}
        }""",ids["record"])
        assert archived
        page.reload()
        page.locator("#trashPanel summary").click()
        page.once("dialog",lambda d:d.accept())
        page.locator("#trashList article").filter(has_text="Papelera libre").get_by_role("button",name="Restaurar ficha").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Ficha restaurada')")
        page.locator("#fichaImagePreview").wait_for(state="visible")
        assert "Papelera libre" in page.locator("#list").inner_text()
        assert not errors, errors
        print("Trash reference protection, ZIP archive, image retention and restore checked", flush=True)
        # Independently exercise nested records in the real candidate DB writer.
        nested_trash=page.evaluate("""async () => {
          const d=await import('./src/forja-db.mjs'),t=await import('./src/trash-service.mjs'),db=await d.openForjaDB('forja-db-candidate-trash-structures-test');
          const profile={activeCampaignId:'c',campaigns:[{id:'c',entries:[],trash:[{id:'legacy-entry',kind:'notebookEntry',label:'Old entry',payload:{entries:[{id:'old-entry',name:'Old entry',extra:{keep:7}}]},deletedAt:'old'},{id:'legacy-marker',kind:'atlasMarker',label:'Old marker',payload:{sceneId:'legacy-owner',marker:{id:'old-marker',name:'Old marker',x:.4}},deletedAt:'old'},{id:'legacy-complex',kind:'notebookEntry',payload:{entries:[{id:'old-one'},{id:'old-two'}]}}],atlas:{scenes:[{id:'legacy-owner',markers:[]},{id:'scene-root',markers:[{id:'marker-one',name:'One'},{id:'marker-two',name:'Two'}],fogStrokes:[]}]},diary:{missions:[{id:'mission-root',milestones:[{id:'milestone-one',title:'Hito'}]}]},history:{chapters:[{id:'chapter-root'}],events:[{id:'event-one',chapterId:'chapter-root'}]},world:{characters:[{id:'person-one'}],organisations:[{id:'org-root',members:[{id:'member-one',characterId:'person-one',levelId:'rank-one'}],hierarchyLevels:[{id:'rank-one'}],objects:[{id:'object-one',memberIds:['member-one']}]}]}}]};
          try{
            await d.migrateCandidate(db,profile,[]);
            let s=await d.readCandidateProfile(db),count=0;
            const check=(v,m)=>{if(!v)throw Error(m);};
            async function round(kind,id,owner=''){
              const before=s.profile,r=await t.archiveFicha(db,'c',s.revision,{campaignId:'c',kind,id,owner});s=await d.readCandidateProfile(db);
              const trash=s.profile.campaigns[0].trash.find(x=>x.id===r.trashId);check(trash?.record.id===id,'Missing archive');
              check(!d.splitProfile(s.profile).records.some(x=>x.kind===kind&&x.id===id&&x.owner===owner),'Live record remains');
              await t.restoreFicha(db,'c',s.revision,r.trashId);s=await d.readCandidateProfile(db);check(d.equal(s.profile,before),'Nested restore differs: '+kind);count++;
            }
            await round('markers','marker-one','scene-root');
            await round('scenes','scene-root');
            await round('milestones','milestone-one','mission-root');
            await round('missions','mission-root');
            await round('organisation.objects','object-one','org-root');
            await round('organisations','org-root');
            await round('historyEvents','event-one');
            let rejected=false;try{await t.archiveFicha(db,'c',s.revision,{campaignId:'c',kind:'chapters',id:'chapter-root',owner:''});}catch{rejected=true;}
            check(rejected,'Referenced chapter removal allowed');check(d.equal((await d.readCandidateProfile(db)).profile,profile),'Rejected operation changed data');
            await t.restoreFicha(db,'c',s.revision,'legacy-entry');s=await d.readCandidateProfile(db);
            check(d.equal(s.profile.campaigns[0].entries[0],profile.campaigns[0].trash[0].payload.entries[0]),'Legacy entry lost data');count++;
            await t.restoreFicha(db,'c',s.revision,'legacy-marker');s=await d.readCandidateProfile(db);
            check(d.equal(s.profile.campaigns[0].atlas.scenes.find(x=>x.id==='legacy-owner').markers.at(-1),profile.campaigns[0].trash[1].payload.marker),'Legacy marker lost data');count++;
            const before=s;rejected=false;try{await t.restoreFicha(db,'c',s.revision,'legacy-complex');}catch{rejected=true;}
            s=await d.readCandidateProfile(db);check(rejected&&s.revision===before.revision&&d.equal(s.profile,before.profile),'Unsupported legacy restore changed data');
            return count;
          }finally{db.close();}
        }""")
        assert nested_trash == 9
        print("Nested and legacy trash transactions, owner membership and exact restore checked", flush=True)
        assert not errors, errors
        # The specialised fields are editable from the actual central entity UI.
        page.evaluate("""async () => {
          const d=await import('./src/forja-db.mjs'),a=await import('./src/atlas-service.mjs'),db=await d.openForjaDB();
          try{
            for(const category of ['secret','mission','chest']){
              let s=await d.readCandidateProfile(db);
              await a.createAtlasRecord(db,'a',s.revision,{type:'createMarker',id:'special-marker-'+category,sceneId:'s',name:'Marcador '+category,category,visibility:'dm',position:{x:.4,y:.4}});
              s=await d.readCandidateProfile(db);
              await a.createAtlasRecord(db,'a',s.revision,{type:'createMarkerSheet',id:'special-sheet-'+category,sceneId:'s',markerId:'special-marker-'+category,name:'Ficha '+category});
            }
          }finally{db.close();}
        }""")
        def open_special(category,section):
            key=__import__("json").dumps(["a","markerSheets","","special-sheet-"+category],separators=(",",":"))
            page.goto(base+"forja-entities.html?campaign=a&entity="+__import__("urllib.parse",fromlist=["quote"]).quote(key))
            page.locator("#expandedFields").get_by_text(section,exact=True).click()
        def save_special():
            page.locator("#basicSave").click()
            page.wait_for_function("document.querySelector('#status').textContent.startsWith('Ficha guardada')")
        open_special("secret","Secreto")
        page.locator("#expandedFields").get_by_label("Revelación",exact=True).fill("Puerta oculta")
        page.locator("#expandedFields").get_by_label("Dificultad del secreto",exact=True).fill("15")
        page.locator("#expandedFields").get_by_label("Secreto descubierto",exact=True).check()
        save_special()
        open_special("secret","Secreto")
        assert page.locator("#expandedFields").get_by_label("Revelación",exact=True).input_value()=="Puerta oculta"
        assert page.locator("#expandedFields").get_by_label("Secreto descubierto",exact=True).is_checked()
        open_special("mission","Misión interna")
        page.locator("#expandedFields").get_by_label("Estado de la misión",exact=True).select_option("active")
        page.locator("#expandedFields").get_by_text("Etapas de la misión",exact=True).click()
        stages=page.locator("#expandedFields details").filter(has=page.get_by_text("Etapas de la misión",exact=True))
        stages.get_by_role("button",name="Añadir fila").click()
        stages.get_by_label("Etapa",exact=True).fill("Encontrar la llave")
        stages.get_by_label("Completada",exact=True).check()
        save_special()
        open_special("mission","Etapas de la misión")
        assert stages.get_by_label("Etapa",exact=True).input_value()=="Encontrar la llave"
        assert stages.get_by_label("Completada",exact=True).is_checked()
        open_special("chest","Cofre y tesoro")
        page.locator("#expandedFields").get_by_label("Oro",exact=True).fill("25")
        page.locator("#expandedFields").get_by_label("Tiene trampa",exact=True).check()
        page.locator("#expandedFields").get_by_label("Dificultad para desactivar",exact=True).fill("18")
        save_special()
        open_special("chest","Cofre y tesoro")
        assert page.locator("#expandedFields").get_by_label("Oro",exact=True).input_value()=="25"
        assert page.locator("#expandedFields").get_by_label("Dificultad para desactivar",exact=True).input_value()=="18"
        assert not errors, errors
        print("Specialized internal sheet editors and persistence checked", flush=True)
        world_id=page.evaluate("""async () => {
          const d=await import('./src/forja-db.mjs'),f=await import('./src/ficha-authoring-service.mjs'),db=await d.openForjaDB();
          try{const s=await d.readCandidateProfile(db);return (await f.createManualFicha(db,'a',s.revision,{kind:'characters',name:'PNJ de vínculo'})).ref.id;}finally{db.close();}
        }""")
        page.goto(base+"forja-session.html?campaign=a&scene=s")
        wait_map()
        page.locator("#marker-list").get_by_role("button",name="Marcador secret",exact=True).click()
        page.locator("#markerActions").get_by_text("Propiedades del marcador",exact=True).click()
        page.locator("#markerActions").get_by_label("Referencia de Mundo",exact=True).select_option(__import__("json").dumps(["character",world_id],separators=(",",":")))
        page.locator("#markerActions").get_by_role("button",name="Guardar propiedades").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Guardado confirmado')")
        assert page.evaluate("""async id => {
          const d=await import('./src/forja-db.mjs'),db=await d.openForjaDB();
          try{const s=await d.readCandidateProfile(db),c=s.profile.campaigns.find(x=>x.id==='a'),m=c.atlas.scenes.find(x=>x.id==='s').markers.find(x=>x.id==='special-marker-secret');return m.worldRefId===id&&m.internalSheetId==='special-sheet-secret'&&c.forjaEntities.appearances.some(a=>a.entity.id===id&&a.legacyMarker?.id===m.id);}finally{db.close();}
        }""",world_id)
        page.once("dialog",lambda dialog:dialog.accept())
        page.locator("#undoAtlas").click()
        page.wait_for_function("""async () => {const d=await import('./src/forja-db.mjs'),db=await d.openForjaDB();try{const s=await d.readCandidateProfile(db);return !s.profile.campaigns.find(x=>x.id==='a').atlas.scenes.find(x=>x.id==='s').markers.find(x=>x.id==='special-marker-secret').worldRefId;}finally{db.close();}}""")
        assert not errors, errors
        print("World reference edit, derived appearance and undo checked", flush=True)
        page.goto(base+"forja-session.html?campaign=a&scene=s")
        wait_map()
        page.locator("#authorToggle").click()
        # Create an independent root, then move the map below it.
        page.locator("#newSceneParent").select_option("")
        page.locator("#newSceneName").fill("Región de prueba")
        page.locator("#sceneCreate button").first.click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Guardado confirmado')")
        region=page.locator("#scene").input_value()
        page.locator("#scene").select_option("s")
        wait_map()
        if not page.locator("#authorPanel").evaluate("(e)=>e.open"):
            page.locator("#authorToggle").click()
        page.locator("#editSceneParent").select_option(region)
        page.once("dialog",lambda d:d.accept())
        page.locator("#sceneSettings button").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Guardado confirmado')")
        assert page.locator("#editSceneParent").input_value()==region
        assert page.locator("#sceneEntityLink").get_attribute("href").startswith("./forja-entities.html?")
        page.once("dialog",lambda d:d.accept())
        page.locator("#undoAtlas").click()
        page.wait_for_function("document.querySelector('#editSceneParent').value==='' && !document.querySelector('#atlasTools').inert")
        assert not errors, errors
        print("Scene hierarchy editor, navigation link and undo checked", flush=True)
        page.goto(base + "index.html")
        page.wait_for_function("document.querySelector('#devName').textContent === 'Prueba sintética'")
        assert page.locator("a[href='./legacy.html']").count() == 1
        assert page.locator("#devSearchResults").is_hidden()
        assert page.locator("#devResults article").count()==0
        page.set_viewport_size({"width":1366,"height":768})
        assert page.evaluate("document.documentElement.scrollHeight<=innerHeight+2"),"Home requires scroll on a laptop"
        page.locator("#devSearch").fill("Orden")
        page.locator("#devSearchResults").wait_for(state="visible")
        page.locator("#devSearch").fill("")
        assert page.locator("#devSearchResults").is_hidden()
        page.set_viewport_size({"width":1280,"height":900})
        page.locator("#devManage summary").click()
        page.locator("#devCreateName").fill("Campaña adicional")
        page.locator("#devCreate button").click()
        page.wait_for_function("document.querySelector('#devStatus').textContent.startsWith('Guardado confirmado')")
        assert page.locator("#devName").inner_text()=="Campaña adicional"
        new_id=page.locator("#devSelect").input_value()
        page.locator("#devRenameName").fill("Campaña renombrada")
        page.locator("#devRename button").first.click()
        page.wait_for_function("document.querySelector('#devStatus').textContent.startsWith('Guardado confirmado')")
        assert page.locator("#devName").inner_text()=="Campaña renombrada"
        page.once("dialog",lambda d:d.accept())
        page.locator("#devUndoManage").click()
        page.wait_for_function("document.querySelector('#devStatus').textContent.startsWith('Deshacer confirmado')")
        assert page.locator("#devName").inner_text()=="Campaña adicional"
        page.locator("#devSelect").select_option("a")
        page.locator("#devActivate").click()
        page.wait_for_function("document.querySelector('#devStatus').textContent.startsWith('Guardado confirmado')")
        assert page.evaluate("""async id => {
          const d=await import('./src/forja-db.mjs'),z=await import('./src/backup-zip.mjs'),db=await d.openForjaDB();
          try{const p=await z.parseBackup(await z.verifiedExport(db));return p.profile.activeCampaignId==='a'&&p.profile.campaigns.find(c=>c.id===id).entries.length===0&&p.profile.campaigns.find(c=>c.id==='a').entries.length>0;}finally{db.close();}
        }""",new_id)
        # New installation is independent of the imported campaign fixture.
        blank=browser.new_context(service_workers="block")
        fresh=blank.new_page()
        fresh.goto(base+"index.html")
        unlock(fresh)
        fresh.locator("#devCreateName").fill("Primera campaña")
        fresh.once("dialog",lambda d:d.accept())
        fresh.locator("#devCreate button").click()
        fresh.wait_for_function("document.querySelector('#devStatus').textContent.startsWith('Guardado confirmado')")
        assert fresh.locator("#devName").inner_text()=="Primera campaña"
        fresh.reload()
        fresh.wait_for_function("document.querySelector('#devName').textContent==='Primera campaña'")
        assert fresh.evaluate("""async () => {const d=await import('./src/forja-db.mjs'),z=await import('./src/backup-zip.mjs'),db=await d.openForjaDB();try{return (await z.verifyCurrent(db)).campaigns===1;}finally{db.close();}}""")
        blank.close()
        print("Campaign creation, rename, undo, default selection and empty initialization checked", flush=True)
        page.goto(base+"forja-entities.html?campaign=a")
        page.locator("#manualPanel summary").click()
        page.locator("#manualKind").select_option("players")
        page.locator("#manualName").fill("Jugador de prueba")
        page.locator("#manualForm button").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Ficha creada')")
        page.locator("#expandedFields").get_by_label("Personaje del jugador",exact=True).fill("Ayla")
        page.locator("#expandedFields").get_by_label("Clase / rol",exact=True).fill("Exploradora")
        page.locator("#expandedFields").get_by_text("Estadísticas",exact=True).click()
        page.locator("#expandedFields").get_by_label("Nivel",exact=True).fill("3")
        page.locator("#expandedFields").get_by_label("PG actuales",exact=True).fill("17")
        page.locator("#basicSave").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Ficha guardada')")
        assert page.locator("#expandedFields").get_by_label("Personaje del jugador",exact=True).input_value()=="Ayla"
        page.locator("#expandedFields").get_by_text("Estadísticas",exact=True).click()
        assert page.locator("#expandedFields").get_by_label("PG actuales",exact=True).input_value()=="17"
        page.once("dialog",lambda d:d.accept())
        page.locator("#archiveFicha").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Ficha en papelera')")
        player_card=page.locator("#trashList").get_by_text("Jugador de prueba",exact=True)
        assert player_card.count()==1
        page.once("dialog",lambda d:d.accept())
        page.locator("#trashList").locator("article").filter(has_text="Jugador de prueba").get_by_role("button",name="Restaurar ficha").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Ficha restaurada')")
        assert page.locator("#expandedFields").get_by_label("Personaje del jugador",exact=True).input_value()=="Ayla"
        print("Player creation, statistics, archive and restore checked",flush=True)
        reorder_ids=page.evaluate("""async () => {
          const d=await import('./src/forja-db.mjs'),f=await import('./src/ficha-authoring-service.mjs'),db=await d.openForjaDB();
          try{const ids=[];for(const name of ['Orden A','Orden B']){
            const s=await d.readCandidateProfile(db),r=await f.createManualFicha(db,'a',s.revision,{kind:'entries',type:'locations',subtype:'building',name,parentId:'l'});ids.push(r.ref.id);
          }return ids;}finally{db.close();}
        }""")
        key=__import__("json").dumps(["a","entries","",reorder_ids[1]],separators=(",",":"))
        page.goto(base+"forja-entities.html?campaign=a&entity="+__import__("urllib.parse",fromlist=["quote"]).quote(key))
        page.locator("#notebookUp").wait_for(state="visible")
        assert "Orden A" in page.locator("#notebookSiblings").inner_text()
        page.locator("#notebookUp").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Orden guardado')")
        names=page.locator("#notebookSiblings li").all_inner_texts()
        assert names.index("Orden B")<names.index("Orden A")
        page.reload()
        page.locator("#notebookUp").wait_for(state="visible")
        names=page.locator("#notebookSiblings li").all_inner_texts()
        assert names.index("Orden B")<names.index("Orden A")
        page.once("dialog",lambda d:d.accept())
        page.locator("#manualUndo").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Organización restaurada')")
        names=page.locator("#notebookSiblings li").all_inner_texts()
        assert names.index("Orden A")<names.index("Orden B")
        print("Notebook sibling order persisted and undo checked",flush=True)
        page.locator("#notebookTreePanel summary").click()
        page.locator("#notebookTree").get_by_role("button",name="Orden A",exact=True).click()
        assert page.locator("#title").inner_text()=="Orden A"
        page.locator("#notebookProperties").get_by_label("Estado del Cuaderno",exact=True).select_option("encountered")
        page.locator("#notebookProperties").get_by_label("Subtipo del Cuaderno",exact=True).select_option("castle")
        page.locator("#notebookProperties button").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Clasificación guardada')")
        assert page.locator("#notebookProperties").get_by_label("Estado del Cuaderno",exact=True).input_value()=="encountered"
        assert page.locator("#notebookProperties").get_by_label("Subtipo del Cuaderno",exact=True).input_value()=="castle"
        page.once("dialog",lambda d:d.accept())
        page.locator("#manualUndo").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Organización restaurada')")
        assert page.locator("#notebookProperties").get_by_label("Estado del Cuaderno",exact=True).input_value()=="notEncountered"
        print("Notebook tree navigation, legacy status and classification undo checked",flush=True)
        page.goto(base+"forja-session.html?campaign=a&scene=s")
        wait_map()
        page.locator('[data-desk-shortcut="notes"]').click()
        page.locator("#playNote").fill("Nota de partida sintética")
        page.locator("#playNoteSave").click()
        page.wait_for_function("document.querySelector('#playNoteState').textContent==='Nota privada de campaña.'")
        page.reload()
        wait_map()
        page.locator('[data-desk-shortcut="notes"]').click()
        assert page.locator("#playNote").input_value()=="Nota de partida sintética"
        page.locator('[data-desk-tab="missions"]').click()
        option=page.locator("#playPinSelect option").nth(1)
        option.wait_for(state="attached")
        mission_id=option.get_attribute("value")
        page.locator("#playPinSelect").select_option(mission_id)
        page.locator("#playPinAdd").click()
        page.wait_for_function("""async id => {const d=await import('./src/forja-db.mjs'),db=await d.openForjaDB();try{const s=await d.readCandidateProfile(db);return s.profile.campaigns.find(c=>c.id==='a').session.pinnedMissionIds.includes(id);}finally{db.close();}}""",arg=mission_id)
        assert page.locator("#playMissions").get_by_role("button",name="Desfijar misión",exact=True).count()>0
        print("Private session note and pinned mission persisted",flush=True)
        page.evaluate("""async () => {
          const d=await import('./src/forja-db.mjs'),f=await import('./src/ficha-image-service.mjs'),db=await d.openForjaDB();
          try{const s=await d.readCandidateProfile(db),c=document.createElement('canvas');c.width=18;c.height=12;c.getContext('2d').fillRect(0,0,18,12);const blob=await new Promise(ok=>c.toBlob(ok,'image/png'));await f.saveFichaImage(db,{campaignId:'a',kind:'entries',owner:'',id:'l'},s.revision,blob);}finally{db.close();}
        }""")
        page.reload()
        wait_map()
        page.locator("#projectOpen").click()
        with page.expect_popup() as popup:
            page.locator("#projectStart").click()
        player=popup.value
        player.on("pageerror",lambda e: errors.append(str(e)))
        page.wait_for_function("!document.querySelector('#projectPublish').disabled")
        page.locator("#projectPicture").select_option(__import__("json").dumps(["entries","","l"],separators=(",",":")))
        page.wait_for_function("!document.querySelector('#projectPicturePublish').disabled")
        assert player.locator("#playerMap").is_hidden()
        page.once("dialog",lambda d:d.accept())
        page.locator("#projectPicturePublish").click()
        player.wait_for_function("!document.querySelector('#playerMap').hidden && document.querySelector('#playerMap').naturalWidth===18")
        assert player.locator("#playerMove").is_hidden()
        page.locator("#projectHide").click()
        player.locator("#playerMap").wait_for(state="hidden")
        page.once("dialog",lambda d:d.accept())
        page.locator("#projectPicturePublish").click()
        player.wait_for_function("!document.querySelector('#playerMap').hidden && document.querySelector('#playerMap').naturalWidth===18")
        page.locator("#campaign").select_option("b")
        player.locator("#playerMap").wait_for(state="hidden")
        page.locator("#projectStop").click()
        print("Explicit illustration preview, presentation, hide and campaign isolation checked",flush=True)
        page.goto(base+"forja-clock.html?campaign=a")
        page.locator("#calendarViewBtn").click()
        page.locator("#calendarNew").click()
        page.locator("#calendarReminderTitle").fill("Evento de calendario sintético")
        page.locator("#calendarReminderDay").fill("12")
        page.locator("#calendarReminderEntry").select_option("l")
        page.locator("#calendarReminderSave").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Calendario guardado')")
        page.reload()
        page.locator("#calendarViewBtn").click()
        page.locator("#calendarList summary").click()
        row=page.locator("#legacy article").filter(has_text="Evento de calendario sintético")
        row.get_by_role("button",name="Editar evento",exact=True).click()
        assert page.locator("#calendarReminderDay").input_value()=="12"
        assert page.locator("#calendarReminderEntry").input_value()=="l"
        page.locator("#calendarReminderTime").fill("14:30")
        page.locator("#calendarReminderSave").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Calendario guardado')")
        assert "14:30" in row.inner_text()
        page.once("dialog",lambda d:d.accept())
        row.get_by_role("button",name="Mover evento a papelera",exact=True).click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Calendario guardado')")
        assert row.count()==0
        page.goto(base+"forja-entities.html?campaign=a")
        page.locator("#trashPanel summary").click()
        card=page.locator("#trashList article").filter(has_text="Evento de calendario sintético")
        page.once("dialog",lambda d:d.accept())
        card.get_by_role("button",name="Restaurar ficha").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Ficha restaurada')")
        page.goto(base+"forja-clock.html?campaign=a")
        page.locator("#calendarViewBtn").click()
        page.locator("#calendarList summary").click()
        page.locator("#legacy article").filter(has_text="Evento de calendario sintético").wait_for(state="visible")
        print("Legacy calendar creation, linked entry, editing, archive and restore checked",flush=True)
        page.goto(base+"forja-session.html?campaign=a&scene=s")
        wait_map()
        page.locator('[data-desk-shortcut="dice"]').click()
        page.locator("#diceFormula").fill("2d6 + 1d4 - 2")
        page.locator("#playFormula button").click()
        page.wait_for_function("document.querySelector('#playDiceResult').textContent.includes(' = ')")
        page.reload()
        wait_map()
        page.locator('[data-desk-shortcut="dice"]').click()
        assert " = " in page.locator("#playDiceResult").inner_text()
        page.get_by_text("Historial de tiradas y reutilizar fórmula",exact=True).click()
        page.locator("#playDiceHistory").get_by_role("button",name=__import__("re").compile(r"^2d6 \+ 1d4 - 2 =")).click()
        assert page.locator("#diceFormula").input_value()=="2d6 + 1d4 - 2"
        print("Mixed dice formula, persistent roll and reuse checked",flush=True)
        page.goto(base+"forja-generator.html?campaign=a")
        page.locator("#work").wait_for(state="visible")
        page.locator("#template").select_option("region")
        page.locator("#tablePanel summary").click()
        page.locator("#tableField").select_option(__import__("json").dumps(["region","name"],separators=(",",":")))
        page.locator("#tableRows").fill("5 | Región personalizada")
        page.once("dialog",lambda d:d.accept())
        page.locator("#tableSave").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Tabla guardada')")
        page.reload()
        page.locator("#work").wait_for(state="visible")
        page.locator("#template").select_option("region")
        page.locator("#same").click()
        assert page.locator("#fields").get_by_label("Nombre",exact=True).input_value()=="Región personalizada"
        page.once("dialog",lambda d:d.accept())
        page.locator("#discard").click()
        page.locator("#tablePanel summary").click()
        page.locator("#tableField").select_option(__import__("json").dumps(["region","name"],separators=(",",":")))
        assert page.locator("#tableRows").input_value()=="5 | Región personalizada"
        page.once("dialog",lambda d:d.accept())
        page.locator("#tableUndo").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Tabla restaurada')")
        assert "Región personalizada" not in page.locator("#tableRows").input_value()
        print("Campaign-specific custom weighted tables, reload and undo checked",flush=True)
        page.locator("#chainMode").click()
        page.locator("#chainTheme").select_option("intrigue")
        page.locator("#chainSeed").fill("cierre-generador")
        page.locator("#chainGenerate").click()
        page.locator("#chainPanel").wait_for(state="visible")
        assert "Intriga" in page.locator("#chainInfo").inner_text()
        assert page.locator("#chainLinks li").count()==4
        page.locator("#chainPreview summary").first.click()
        page.locator("#chainPreview details").first.get_by_label("Nombre",exact=True).fill("Nombre de cierre")
        assert "Nombre de cierre" in page.locator("#chainPreview summary").first.inner_text()
        page.locator("#genContext summary").click()
        page.once("dialog",lambda d:d.dismiss())
        page.locator("#location").select_option(index=1)
        assert page.locator("#location").input_value()==""
        assert page.locator("#chainPanel").is_visible()
        assert page.locator("#chainPreview details").first.get_by_label("Nombre",exact=True).input_value()=="Nombre de cierre"
        page.once("dialog",lambda d:d.accept())
        page.locator("#location").select_option(index=1)
        assert page.locator("#chainPanel").is_hidden()
        page.locator("#singleMode").click()
        page.locator("#template").select_option("character")
        page.locator("#seed").fill("cierre-semilla")
        page.locator("#same").click()
        original=page.locator("#fields input:not([type=checkbox])").evaluate_all("(xs)=>xs.map(x=>x.value)")
        page.locator("#same").click()
        assert page.locator("#fields input:not([type=checkbox])").evaluate_all("(xs)=>xs.map(x=>x.value)")==original
        assert page.locator("#previewTitle").inner_text()==page.locator("#fields").get_by_label("Nombre",exact=True).input_value()
        assert page.locator("#template optgroup").count()>=5
        assert page.locator("#chainControls").is_hidden()
        assert page.locator("#singlePreview").is_visible()
        assert page.locator("#genEmpty").is_hidden()
        page.locator("#fields").get_by_role("checkbox",name="Conservar Nombre al regenerar",exact=True).check()
        name=page.locator("#fields").get_by_label("Nombre",exact=True).input_value()
        page.locator("#generate").click()
        assert page.locator("#fields").get_by_label("Nombre",exact=True).input_value()==name
        page.set_viewport_size({"width":1366,"height":768})
        assert page.evaluate("document.documentElement.scrollHeight<=innerHeight+2")
        page.set_viewport_size({"width":1280,"height":900})
        print("Generator final preview, cancel context change and deterministic seed checked",flush=True)
        page.once("dialog",lambda d:d.accept())
        page.locator("#discard").click()
        # Unified private navigation carries campaign selection, never changes the default.
        page.goto(base+"index.html?campaign=b")
        page.wait_for_function("document.querySelector('#devSelect').value==='b'")
        assert page.locator("#forjaScope").inner_text().endswith("Aislada")
        page.locator(".f-nav").get_by_role("link",name="Generador",exact=True).click()
        page.wait_for_function("document.querySelector('#campaign').value==='b'")
        page.locator(".f-nav").get_by_role("link",name="Historia",exact=True).click()
        page.wait_for_function("document.querySelector('#historyCampaign').value==='b'")
        assert page.locator(".f-nav a[aria-current=page]").inner_text()=="Historia"
        page.locator(".f-nav").get_by_role("link",name="Inicio",exact=True).click()
        page.wait_for_function("document.querySelector('#devSelect').value==='b'")
        page.locator("#devSelect").select_option("a")
        page.locator(".f-nav").get_by_role("link",name="Reglas",exact=True).click()
        page.wait_for_function("document.querySelector('#campaign').value==='a'")
        for name in ["Tramas","Agendas","Cuaderno"]:
            page.locator(".f-nav").get_by_role("link",name=name,exact=True).click()
            page.wait_for_function("document.querySelector('#campaign').value==='a'")
        page.locator("[data-forja-theme-toggle]").click()
        assert page.locator("html").get_attribute("data-forja-theme")=="light"
        page.locator("#dmMode").select_option("forja-session.html")
        wait_map()
        assert page.locator("html").get_attribute("data-forja-theme")=="light"
        assert "campaign=a" in page.locator(".f-nav").get_by_role("link",name="Combate",exact=True).get_attribute("href")
        assert "scene=" in page.locator(".f-nav").get_by_role("link",name="Combate",exact=True).get_attribute("href")
        assert page.locator("#dmMode option").count()==2
        assert page.locator("#dmMode").input_value()=="forja-session.html"
        page.set_viewport_size({"width":390,"height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"),"Mobile shell overflows"
        page.locator("[data-forja-theme-toggle]").click()
        page.set_viewport_size({"width":1280,"height":900})
        print("Unified navigation, selected campaign, scene, theme and mobile shell checked",flush=True)
        # Legacy runtime is a separate recovery path; never load it in the candidate context.
        fallback=browser.new_context(service_workers="block")
        legacy=fallback.new_page()
        loaded=[]
        legacy.on("response",lambda response: loaded.append((response.url,response.status)))
        legacy.goto(base+"legacy.html",wait_until="load")
        for name in ["app.js","atlas.js","diary.js","history.js","workspace.js","world.js"]:
            assert any("/compat/"+name+"?" in url and status==200 for url,status in loaded),name
        assert legacy.evaluate("typeof window.ForjaApp")== "object"
        legacy.goto(base+"index.html?projection=1",wait_until="load")
        legacy.wait_for_url("**/legacy.html?projection=1")
        fallback.close()
        assert page.evaluate("typeof window.ForjaApp")=="undefined"
        print("Legacy scripts isolated, original recovery path and old projection URL checked",flush=True)
        remembered=context.new_page()
        remembered.goto(base+"index.html")
        remembered.locator("#chooseDmRole").click()
        remembered.locator("#roleGate").wait_for(state="detached")
        remembered.locator("#dmExit").click()
        remembered.locator("#chooseDmRole").click()
        remembered.locator("#dmPassword").fill("Incorrecta-2026")
        remembered.locator("#dmAuthForm button[type=submit]").click()
        remembered.locator("#dmAuthError").get_by_text("La contraseña no es correcta.",exact=True).wait_for()
        remembered.locator("#dmPassword").fill("Forja-sintetica-2026")
        remembered.locator("#dmAuthForm button[type=submit]").click()
        remembered.locator("#roleGate").wait_for(state="detached")
        remembered.close()
        guest=browser.new_context(service_workers="block")
        visitor=guest.new_page();visitor.goto(base+"index.html")
        visitor.locator("#choosePlayerRole").click()
        visitor.wait_for_url("**/forja-player-preview.html")
        assert visitor.locator("#devCampaign").count()==0
        guest.close()
        print("Role choice, password verification, remember device, logout and player isolation checked",flush=True)
        page.goto(base+"forja-entities.html?campaign=a&library=notebook")
        page.locator("#libraryTree").wait_for(state="visible")
        assert page.locator("#libraryEmpty").is_visible()
        assert page.locator("#listRow").is_hidden()
        page.locator("#libraryTabs").get_by_role("button",name=__import__("re").compile("Localizaciones")).click()
        page.locator("#search").fill("Orden A")
        page.locator("#libraryTree").get_by_role("button",name="Orden A",exact=True).click()
        page.wait_for_function("document.querySelector('#title').textContent==='Orden A'")
        page.locator("[data-sheet-tab=relations]").click()
        assert page.locator("#relationForm").is_visible() and page.locator("#basicForm").is_hidden()
        page.locator("[data-sheet-tab=ficha]").click()
        assert page.locator("#basicForm").is_visible()
        page.locator(".f-nav").get_by_role("link",name="Mundo",exact=True).click()
        page.locator("#libraryTabs").get_by_role("button",name=__import__("re").compile("Bestiario")).wait_for()
        assert page.locator("#campaign").input_value()=="a"
        assert page.locator("body").get_attribute("data-library")=="world"
        page.locator("#libraryTabs").get_by_role("button",name=__import__("re").compile("Personajes")).click()
        assert page.locator("#manualKind").input_value()=="characters"
        for width in [1920,1366,1280]:
            page.set_viewport_size({"width":width,"height":768})
            assert page.evaluate("""() => {const a=document.querySelector('.f-brand').getBoundingClientRect(),b=document.querySelector('.f-nav').getBoundingClientRect(),c=document.querySelector('#dmMode').getBoundingClientRect();return Math.abs(a.top+a.height/2-b.top-b.height/2)<3&&Math.abs(c.top+c.height/2-b.top-b.height/2)<3&&document.querySelector('.f-shell').offsetHeight<65&&document.documentElement.scrollWidth<=innerWidth+1;}"""),width
        print("Single-row desktop header verified at 1920, 1366 and 1280",flush=True)
        print("Separate notebook and world views, tree search, sheet tabs and context checked",flush=True)
        page.goto(base+"forja-boards.html?campaign=a")
        page.locator("#boardSettings summary").click()
        page.once("dialog",lambda d:d.accept("Trama sintética"))
        page.locator("#newBoard").click()
        page.locator("#viewport").wait_for(state="visible")
        page.locator("#search").fill("Orden A")
        a=page.locator("#library .t-library-row").filter(has_text="Orden A")
        a.drag_to(page.locator("#viewport"),target_position={"x":120,"y":110})
        page.locator("#search").fill("Orden B")
        page.locator("#library .t-library-row").filter(has_text="Orden B").drag_to(page.locator("#viewport"),target_position={"x":440,"y":170})
        assert page.locator(".t-node").count()==2
        n1=page.locator(".t-node").filter(has_text="Orden A")
        n2=page.locator(".t-node").filter(has_text="Orden B")
        p1=n1.locator(".t-port-right").bounding_box()
        p2=n2.locator(".t-port-left").bounding_box()
        page.mouse.move(p1["x"]+p1["width"]/2,p1["y"]+p1["height"]/2)
        page.mouse.down()
        page.mouse.move(p2["x"]+p2["width"]/2,p2["y"]+p2["height"]/2,steps=12)
        page.mouse.up()
        page.locator("#edgeDialog").wait_for(state="visible")
        assert page.locator("#target").input_value()==n2.get_attribute("data-id")
        page.locator("#edgeLabel").fill("Alianza")
        page.locator("#direction").check()
        page.locator("#edgeForm button").click()
        assert page.locator("#edges line.t-edge").count()==1
        assert page.locator("#edges line.t-edge").get_attribute("marker-start")=="url(#t-arrow)"
        page.locator("#groupsOpen").click()
        page.locator("#groupName").fill("Aliados")
        page.locator("#groupColor").fill("#33aa55")
        page.locator("#groupForm button").click()
        page.locator('[data-close="groupsDialog"]').click()
        n1.click(button="right")
        page.locator("#menuGroup").click()
        page.locator("#nodeGroup").select_option(label="Aliados")
        page.locator('[data-close="nodeDialog"]').click()
        assert n1.evaluate("(n)=>['borderTopColor','borderRightColor','borderBottomColor','borderLeftColor'].every(k=>getComputedStyle(n)[k]==='rgb(51, 170, 85)')")
        page.locator("#viewport").evaluate("(v)=>{v.scrollLeft=5000;v.scrollTop=5000;}")
        assert page.locator("#viewport").evaluate("(v)=>v.scrollLeft")>=4900
        page.locator("#saveBoards").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Guardado confirmado')")
        page.reload()
        page.locator(".t-node").first.wait_for(state="attached")
        assert page.locator("#edges line.t-edge").count()==1
        assert page.locator(".t-node").count()==2
        print("Board drag/drop, anchor connection, group border, free canvas and persistence checked",flush=True)
        page.goto(base+"forja-agenda.html?campaign=a")
        page.locator("#search").fill("Orden A")
        page.locator("#agendaTree").get_by_role("button",name="Orden A",exact=True).click()
        page.locator("#newAppearance").click()
        page.locator("#appearanceDialog").wait_for(state="visible")
        page.locator("#appearanceDialog").get_by_role("button",name="Mapa",exact=True).click()
        page.locator("#agendaSceneTree").get_by_role("button",name="Mapa",exact=True).click()
        page.get_by_role("button",name="⌖ Colocar en mapa",exact=True).click()
        page.locator("#agendaMapImage").wait_for(state="visible")
        page.locator("#agendaMapImage").click()
        page.get_by_role("button",name="Confirmar posición",exact=True).click()
        page.get_by_label("Inicio · hora",exact=True).select_option("9")
        page.get_by_label("Fin · hora",exact=True).select_option("18")
        page.get_by_role("button",name="Elegir días",exact=True).click()
        page.locator('#agendaDateGrid [data-day="2"]').click()
        page.locator('#agendaDateGrid [data-day="5"]').click()
        assert page.locator("#agendaDateGrid .chosen").count()==4
        page.locator("#agendaDateConfirm").click()
        page.locator("#appearanceForm button.f-primary").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Guardado confirmado')")
        assert "09:00" in page.locator("#appearances").inner_text()
        assert "Posición en mapa" in page.locator("#appearances").inner_text()
        page.locator("#newTask").click()
        page.locator("#taskTitle").fill("Plan sintético")
        page.get_by_role("button",name="Elegir día",exact=True).click()
        page.locator('#agendaDateGrid [data-day="6"]').click()
        page.locator("#agendaDateConfirm").click()
        page.get_by_label("Plan · hora",exact=True).select_option("14")
        page.get_by_label("Plan · minuto",exact=True).select_option("30")
        page.locator("#taskForm button.f-primary").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Guardado confirmado')")
        assert "Plan sintético" in page.locator("#tasks").inner_text()
        assert "14:30" in page.locator("#tasks").inner_text()
        page.locator("#newTask").click()
        page.get_by_role("button",name="Elegir día",exact=True).click()
        assert "Plan sintético" in page.locator('#agendaDateGrid [data-day="6"]').inner_text()
        page.locator("#agendaDate header button").click()
        page.locator('[data-agenda-close="taskDialog"]').click()
        print("Agenda tree, map position, date range, time picker and scheduled calendar items checked",flush=True)
        page.goto(base+"forja-clock.html?campaign=a")
        page.locator("#bar").wait_for(state="visible")
        assert page.locator("#start").is_hidden()
        assert page.locator("#pause").is_hidden()
        assert page.locator('[data-seconds="14400"]').is_visible()
        before=page.locator("#bar").get_attribute("aria-valuenow")
        page.locator("#bar").press("ArrowRight")
        assert page.locator("#bar").get_attribute("aria-valuenow")!=before
        page.locator("#save").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Guardado confirmado')")
        page.locator("#calendarViewBtn").click()
        assert page.locator("#calendarGrid").is_visible()
        assert page.locator("#clockView").is_hidden()
        page.locator("#calendarNext").click()
        page.locator("#calendarToday").click()
        page.goto(base+"forja-clock.html?campaign=a&mode=partida")
        page.locator("#start").wait_for(state="visible")
        assert page.locator("#dmMode").input_value()=="forja-session.html"
        assert page.locator("#round").count()==0
        print("Clock direct control, compact views and session-only running controls checked",flush=True)
        page.goto(base+"forja-narrative.html?campaign=a")
        page.locator("#new").click()
        page.locator("#title").fill("Regla visual sintética")
        page.locator("#actions article select").first.select_option("flag")
        page.locator("#actions article input").fill("regla_visual")
        page.locator("#saveRule").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Guardado confirmado')")
        page.locator("#ruleSearch").fill("Regla visual sintética")
        row=page.locator("#rules article").filter(has_text="Regla visual sintética")
        row.get_by_role("button",name="Simular",exact=True).click()
        page.locator("#ruleSimulation").wait_for(state="visible")
        assert "Requiere confirmación" in page.locator("#simulation").inner_text()
        page.locator("#closeSimulation").click()
        row.get_by_role("button",name="Editar Regla visual sintética",exact=True).click()
        page.locator("#addCondition").evaluate("(b)=>b.closest('details').open=true")
        page.locator("#addCondition").click()
        page.locator("#conditions article select").first.select_option("discovered")
        page.locator("#conditions article button").filter(has_text="Seleccionar ficha").click()
        page.locator("#referenceSearch").fill("Mapa")
        page.locator("#referenceTree").get_by_role("button",name="Mapa",exact=True).click()
        assert page.locator("#conditions article select[hidden]").input_value()
        page.once("dialog",lambda d:d.accept())
        page.locator("#cancel").click()
        page.locator('[data-rule-tab="state"]').click()
        assert page.locator("#ruleStatePanel").is_visible()
        assert page.locator(".rule-layout").is_hidden()
        page.locator('[data-rule-tab="history"]').click()
        assert page.locator("#ruleHistoryPanel").is_visible()
        print("Rules workspace, saved rule, simulation, hierarchical reference and tabs checked",flush=True)
        page.goto(base+"forja-db-lab.html")
        page.wait_for_function("document.querySelector('#backupState').textContent.startsWith('Campañas guardadas')")
        assert page.locator("#import").is_disabled()
        assert page.locator("#file").is_disabled()
        assert page.locator("#repair").is_hidden()
        page.locator("#integrity").click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Integridad comprobada')")
        assert page.locator("#backupReport").is_visible()
        assert page.locator("#report").is_hidden()
        with page.expect_download() as downloaded:
            page.locator("#export").click()
        assert downloaded.value.suggested_filename=="forja-candidata.zip"
        page.get_by_text("↺ Recuperación y copia original",exact=True).click()
        with page.expect_download() as original:
            page.locator("#original").click()
        assert original.value.suggested_filename=="forja-original.zip"
        fresh_backup=browser.new_context(service_workers="block")
        fresh_page=fresh_backup.new_page()
        fresh_page.goto(base+"forja-db-lab.html")
        unlock(fresh_page)
        fresh_page.wait_for_function("document.querySelector('#backupState').textContent==='Instalación sin campañas'")
        assert fresh_page.locator("#export").is_disabled()
        assert fresh_page.locator("#file").is_enabled()
        fresh_page.locator("#file").set_input_files(str(original.value.path()))
        fresh_page.locator("#import").click()
        fresh_page.wait_for_function("document.querySelector('#status').textContent.startsWith('Migración confirmada')")
        assert fresh_page.locator("#import").is_disabled()
        fresh_backup.close()
        print("Backup UI: verified downloads, initial import and overwrite protection checked",flush=True)
        page.goto(base+"index.html?campaign=a")
        page.locator("#devAtlas").click()
        wait_map()
        assert page.locator("#dmMode").input_value()=="index.html"
        assert page.locator(".f-nav").get_by_role("link",name="Atlas",exact=True).get_attribute("aria-current")=="page"
        assert page.locator("#playStart").is_hidden()
        page.set_viewport_size({"width":1366,"height":768})
        assert page.evaluate("document.documentElement.scrollHeight<=innerHeight+2")
        assert page.locator("#sceneTree .atlas-scene-choice[aria-current=true]").count()==1
        before=page.locator("#mapViewport").bounding_box()
        page.locator("#lightingToggle").click()
        page.locator("#lightingPanel").wait_for(state="visible")
        assert page.locator("#lightEnabled").is_visible()
        after=page.locator("#mapViewport").bounding_box()
        assert abs(before["height"]-after["height"])<2
        page.locator("#lightingToggle").click()
        page.locator("#sceneRailToggle").click()
        assert page.locator("#sceneRailBody").is_hidden()
        assert page.locator("#mapViewport").bounding_box()["width"]>before["width"]
        page.locator("#sceneRailToggle").click()
        page.locator("#layerRailToggle").click()
        assert page.locator("#atlasRightBody").is_hidden()
        page.locator("#layerRailToggle").click()
        page.locator("#dmMode").select_option("forja-session.html")
        wait_map()
        assert page.locator("#dmMode").input_value()=="forja-session.html"
        assert page.locator("#playStart").is_visible()
        assert page.locator("#scene").input_value()
        print("Atlas developer and session navigation, three-pane workspace, collapsible rails and lighting checked",flush=True)
        page.locator("#campaignDrawerOpen").click()
        page.wait_for_function("document.querySelector('#drawerCampaignName').textContent==='Prueba sintética'")
        assert page.locator("#drawerPlayers").get_by_role("link",name=__import__("re").compile("Jugador de prueba")).count()==1
        assert "campaign=a" in page.locator("#drawerPlayerAdd").get_attribute("href")
        assert "create=players" in page.locator("#drawerPlayerAdd").get_attribute("href")
        assert page.locator("#campaignDrawer").is_visible()
        page.keyboard.press("Escape")
        assert page.locator("#campaignDrawer").is_hidden()
        page.locator('[data-desk-shortcut="notes"]').click()
        assert page.locator("#playNote").is_visible()
        assert page.locator("#playFormula").is_hidden()
        page.locator('[data-desk-tab="dice"]').click()
        assert page.locator("#playFormula").is_visible()
        assert page.locator("#playNote").is_hidden()
        page.locator("#campaignDrawerOpen").click()
        page.locator("#drawerPlayerAdd").click()
        page.locator("#manualName").wait_for(state="visible")
        assert page.locator("#manualKind").input_value()=="players"
        assert page.locator("#dmMode").input_value()=="forja-session.html"
        page.goto(base+"forja-session.html?campaign=b")
        page.locator("#campaignDrawerOpen").click()
        page.wait_for_function("document.querySelector('#drawerCampaignName').textContent==='Aislada'")
        assert "Jugador de prueba" not in page.locator("#drawerPlayers").inner_text()
        print("Shared campaign drawer, player creation link, campaign isolation and focused quick actions checked",flush=True)
        page.keyboard.press("Escape")
        page.goto(base+"forja-session.html?campaign=a&scene=s")
        wait_map()
        assert page.locator("#playFour").is_visible()
        assert page.locator("#playDawn").is_visible()
        assert page.locator("#playDusk").is_visible()
        assert page.locator("#playNextTurn").is_hidden()
        page.locator(".f-nav").get_by_role("link",name="Cuaderno",exact=True).click()
        page.locator("#libraryTree").wait_for(state="visible")
        assert page.locator("#dmMode").input_value()=="forja-session.html"
        assert "scene=s" in page.locator(".f-nav").get_by_role("link",name="Atlas",exact=True).get_attribute("href")
        page.locator(".f-nav").get_by_role("link",name="Tiempo y calendario",exact=True).click()
        page.locator("#bar").wait_for(state="visible")
        assert "scene=s" in page.locator(".f-nav").get_by_role("link",name="Atlas",exact=True).get_attribute("href")
        page.locator(".f-nav").get_by_role("link",name="Combate",exact=True).click()
        page.locator("#name").wait_for(state="visible")
        assert page.locator("#scene").input_value()=="s"
        page.locator("#name").fill("Participante sintético")
        page.locator("#form button").click()
        assert page.locator("#participants").get_by_text(__import__("re").compile("Participante sintético")).count()==1
        assert page.locator("#start").is_enabled()
        page.locator("#participants").get_by_role("button",name="Quitar",exact=True).click()
        assert page.locator("#start").is_disabled()
        assert page.evaluate("document.documentElement.scrollHeight<=innerHeight+2")
        page.locator(".f-nav").get_by_role("link",name="Atlas",exact=True).click()
        wait_map()
        assert page.locator("#scene").input_value()=="s"
        print("Session quick time actions, library context, combat workspace and scene roundtrip checked",flush=True)
        assert not errors, errors
        context.close()
        browser.close()
finally:
    server.shutdown()
