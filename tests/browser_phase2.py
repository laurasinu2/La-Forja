"""Run against localhost in disposable Chromium; optional private ZIP argument."""
import sys, tempfile, pathlib, hashlib, threading, functools, os, shutil
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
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

root=pathlib.Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
    binary=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium')
    browser=p.chromium.launch(**({'executable_path':binary} if binary else {}))
    page=browser.new_page(accept_downloads=True)
    page.goto(f'http://127.0.0.1:{server.server_port}/forja-db-lab.html')
    unlock(page)
    result=page.evaluate('''async()=>{
      const d=await import('./src/forja-db.mjs'), z=await import('./src/backup-zip.mjs');
      const db=await d.openForjaDB('forja-db-candidate-test'), db2=await d.openForjaDB('forja-db-candidate-test');
      const profile={activeCampaignId:'a',campaigns:[{id:'a',entries:[{id:'e',name:'test',imageId:'im',extra:{n:2}}],atlas:{scenes:[{id:'s',markers:[{id:'m'}]}]}},{id:'b',entries:[{id:'e',name:'other'}]}]};
      const media=new Blob(['fixture-image'],{type:'image/png'}), index=[{id:'im',path:'media/im',name:'fixture.png',type:'image/png',extra:'keep'}];
      const zip=await z.writeZip(new Map([['profile.json',new Blob([JSON.stringify(profile)])],['media-index.json',new Blob([JSON.stringify(index)])],['media/im',media]]));
      const tests=[];function check(ok,name){if(!ok)throw Error(name);tests.push(name);}
      async function reject(fn,name){let failed=false;try{await fn();}catch(e){failed=true;}check(failed,name);}
      localStorage.setItem('forja-narrador-profile-v3','legacy sentinel');
      const corrupted=new Uint8Array(await zip.arrayBuffer());corrupted[45]^=1;await reject(()=>z.readZip(new Blob([corrupted])),'corrupt ZIP rejected');
      await reject(()=>d.migrateCandidate(db,profile,[]),'missing media rejected');
      await reject(()=>d.readCandidate(db),'failed validation leaves no head');
      const abortDb=await d.openForjaDB('forja-db-candidate-abort-test');
      await new Promise((ok,no)=>{const t=abortDb.transaction('media','readwrite');t.objectStore('media').add({id:'im'});t.oncomplete=ok;t.onabort=no;});
      await reject(()=>z.importBackup(abortDb,zip),'transaction failure rejected');
      await reject(()=>d.readCandidate(abortDb),'failed transaction leaves no head');
      check(await new Promise(ok=>{const r=abortDb.transaction('records').objectStore('records').count();r.onsuccess=()=>ok(r.result===0);}), 'transaction rolled back records');abortDb.close();
      await z.importBackup(db,zip);check((await z.verifyCandidate(db)).media===1,'migration verified');
      await reject(()=>z.importBackup(db,zip),'second import rejected');
      const rows=await d.listRecords(db,'a','entries');check(rows.length===1&&rows[0].value.name==='test','campaign index isolated');
      const r=rows[0];await reject(()=>d.updateRecord(db,r.key,1,{id:'e',name:'bad'}),'field omission rejected');
      check(await d.updateRecord(db,r.key,1,{...r.value,name:'edited'})===2,'edit committed');
      await reject(()=>d.updateRecord(db2,r.key,1,{...r.value,name:'stale'}),'stale concurrent revision rejected');
      await reject(()=>d.undoLatest(db,'b',2),'wrong campaign undo rejected');
      check(await d.undoLatest(db,'a',2)===3,'undo committed');
      check(d.equal((await d.readCandidate(db)).profile,profile),'undo restores original values');
      const parsed=await z.parseBackup(await z.exportBackup(db));check(d.equal(parsed.profile,profile)&&d.equal(parsed.media[0].index,index[0]),'ZIP export roundtrip');
      db.close();db2.close();const reopen=await d.openForjaDB('forja-db-candidate-test');check((await z.verifyCandidate(reopen)).revision===3,'reopen persists revisions');reopen.close();
      check(localStorage.getItem('forja-narrador-profile-v3')==='legacy sentinel','legacy untouched');return tests;
    }''')
    print('Synthetic checks:',len(result),result,flush=True)
    if len(sys.argv)>1:
        src=pathlib.Path(sys.argv[1]).resolve();out=pathlib.Path(sys.argv[2]).resolve() if len(sys.argv)>2 else pathlib.Path(tmp)/'candidate.zip'
        page.locator('#file').set_input_files(str(src));page.locator('#import').click()
        page.wait_for_function("document.querySelector('#status').textContent.startsWith('Migración') || document.querySelector('#status').textContent.startsWith('Error:')",timeout=180000)
        status=page.locator('#status').inner_text();print(status,flush=True);assert status.startswith('Migración'),status
        page.reload();page.get_by_text('↺ Recuperación y copia original',exact=True).click();page.locator('#verify').click();page.wait_for_function("document.querySelector('#status').textContent.startsWith('Coincide') || document.querySelector('#status').textContent.startsWith('Error:')",timeout=180000);print('Reload:',page.locator('#status').inner_text(),flush=True)
        assert '"media"' in page.locator('#report').text_content()
        with page.expect_download(timeout=180000) as download: page.locator('#export').click()
        download.value.save_as(str(out));print('Candidate ZIP exported',flush=True)
        with page.expect_download(timeout=180000) as download: page.locator('#original').click()
        recovered=pathlib.Path(tmp)/'original.zip';download.value.save_as(str(recovered))
        def digest(path):
            with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
        assert digest(src)==digest(recovered);print('Original ZIP SHA-256 identical',flush=True)
    browser.close()
server.shutdown()
