"""Synthetic real service-worker installation and offline navigation test."""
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

ROOT=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{server.server_port}/"
try:
    with sync_playwright() as p:
        browser=p.chromium.launch()
        context=browser.new_context(service_workers="allow")
        page=context.new_page()
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.goto(base+"forja-db-lab.html")
        unlock(page)
        page.evaluate("""async () => {
          const d=await import('./src/forja-db.mjs'),db=await d.openForjaDB();
          const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32;
          canvas.getContext('2d').fillRect(0,0,32,32);
          const blob=await new Promise(ok=>canvas.toBlob(ok,'image/png'));
          const profile={version:5,activeCampaignId:'a',campaigns:[{id:'a',campaignName:'Prueba sin red',entries:[{id:'e',name:'Ficha sin red',type:'things'}],atlas:{currentSceneId:'s',scenes:[{id:'s',name:'Mapa sin red',imageId:'im',markers:[],fogBase:'covered'}]}}]};
          try{await d.migrateCandidate(db,profile,[{id:'im',blob,index:{id:'im',name:'map.png',type:'image/png',path:'media/im'}}]);}finally{db.close();}
          const other=await caches.open('forja-unrelated-test');
          await other.put('./unrelated-test',new Response('keep'));
        }""")
        page.goto(base+"index.html")
        page.wait_for_function("document.querySelector('#devName').textContent==='Prueba sin red'")
        page.wait_for_function("!!navigator.serviceWorker.controller",timeout=60000)
        assert page.evaluate("""async () => {
          const names=await caches.keys(),candidate=names.find(n=>n.startsWith('forja-narrador-candidate-'));
          return !!candidate&&names.includes('forja-unrelated-test')&&!!(await (await caches.open(candidate)).match('./forja-session.html'));
        }""")
        # Query-specific responses must not be cached as private resources.
        assert page.evaluate("""async () => {
          const u='./index.html?private-probe=synthetic';
          await fetch(u);return !(await caches.match(u));
        }""")
        context.set_offline(True)
        server.shutdown()
        server.server_close()
        page.goto(base+"forja-entities.html?campaign=a&entity=%5B%22a%22%2C%22entries%22%2C%22%22%2C%22e%22%5D")
        page.wait_for_function("document.querySelector('#title').textContent==='Ficha sin red'")
        page.goto(base+"forja-session.html?campaign=a&scene=s")
        page.wait_for_function("document.querySelector('#map').naturalWidth===32 && !document.querySelector('#stage').hidden")
        page.goto(base+"index.html")
        page.wait_for_function("document.querySelector('#devName').textContent==='Prueba sin red'")
        assert page.evaluate("""async () => {
          const c=await caches.open('forja-unrelated-test'),r=await c.match('./unrelated-test');
          return !!r&&(await r.text())==='keep';
        }""")
        assert not errors,errors
        print("Service worker installed; private query not cached; offline entities, Atlas image and home loaded; unrelated cache preserved",flush=True)
        context.close();browser.close()
finally:
    server.shutdown()
    server.server_close()
