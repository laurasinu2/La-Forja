import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hashBlob,splitProfile,joinProfile} from '../src/forja-db.mjs';
import {CLOUD_VERSION,CLOUD_POINTER,CLOUD_SNAPSHOTS,CLOUD_MEDIA,chooseSyncAction,validatePointer,validateSnapshot,localStateFor,snapshotMedia} from '../src/cloud-sync-model.mjs';
import {cloudFolderIO} from '../src/cloud-sync.mjs';
import {blankCampaign,newCampaignProfile} from '../src/campaign-management.mjs';
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),h='a'.repeat(64),ref=n=>({id:uuid(n),sha256:h}),workspaceId=uuid(99);
const config={workspaceId,baseHead:ref(1),baseRevision:17,baseLocalHash:'local'};
const remote={version:1,workspaceId,head:ref(1)};
test('local revisions are never compared across computers; dirty branches are not overwritten',()=>{
 const choose=(props={})=>chooseSyncAction({revision:17,localHash:'local',config,remote,...props});
 assert.equal(choose(),'clean');
 assert.equal(choose({revision:18}),'push');
 assert.equal(choose({localHash:'different'}),'push');
 assert.equal(choose({remote:{...remote,head:ref(2)}}),'pull');
 assert.equal(choose({revision:18,remote:{...remote,head:ref(2)}}),'conflict');
 assert.equal(choose({remote:null}),'missing-remote');
 assert.equal(choose({remote:{...remote,workspaceId:uuid(98)}}),'wrong-workspace');
 assert.equal(choose({config:{...config,pending:{head:ref(2)}},remote:{...remote,head:ref(2)}}),'finish-pending');
 assert.equal(choose({config:{...config,baseHead:null,baseRevision:null},remote:null}),'push');
});
test('only campaign draft and atlas scene preferences travel between devices',()=>{
 const data=new Map([['forja.atlas.developerScene:c','s'],['forja-oracle-drafts-v1:c','{}'],['forja-candidate-dm-lock-v1','secret'],['forja-oracle-drafts-v1:other','private']]);
 const state=localStateFor({getItem:k=>data.get(k)??null},['c']);
 assert.deepEqual(state,{'forja.atlas.developerScene:c':'s','forja-oracle-drafts-v1:c':'{}'});
 assert.throws(()=>validateSnapshot({version:1,workspaceId,id:uuid(1),parent:null,createdAt:new Date().toISOString(),profile:{campaigns:[{id:'c'}],activeCampaignId:'c'},media:[],localState:{'forja-candidate-dm-lock-v1':'secret'}},ref(1),workspaceId),/no permitida|no válidas/);
 assert.throws(()=>validatePointer({...remote,head:{id:'../../file',sha256:h}}));
});
class MockFile{
 constructor(){this.blob=new Blob([]);this.writes=0;}
 async getFile(){return this.blob;}
 async createWritable(){let data;return {write:async b=>data=b,close:async()=>{this.blob=data;this.writes++;},abort:async()=>{}};}
}
class MockDir{
 constructor(){this.files=new Map();this.dirs=new Map();}
 async getFileHandle(n,{create=false}={}){if(!this.files.has(n)){if(!create)throw new DOMException('Not Found','NotFoundError');this.files.set(n,new MockFile());}return this.files.get(n);}
 async getDirectoryHandle(n,{create=false}={}){if(!this.dirs.has(n)){if(!create)throw new DOMException('Not Found','NotFoundError');this.dirs.set(n,new MockDir());}return this.dirs.get(n);}
 async *keys(){yield* this.files.keys();yield* this.dirs.keys();}
}
const profile=newCampaignProfile(blankCampaign('c','s','Prueba','2026-12-26T00:00:00Z'));
async function addVersion(dir,n,parent,media=[]){
 const doc={version:CLOUD_VERSION,id:uuid(n),workspaceId,parent,createdAt:new Date().toISOString(),profile,media,localState:{}};
 const blob=new Blob([JSON.stringify(doc)]),r={id:doc.id,sha256:await hashBlob(blob)};
 await cloudFolderIO.writeFile(await dir.getDirectoryHandle(CLOUD_SNAPSHOTS,{create:true}),doc.id+'.json',blob);return r;
}
test('content-addressed binary written once and old versions stay accessible',async()=>{
 const dir=new MockDir(),folder=await dir.getDirectoryHandle(CLOUD_MEDIA,{create:true}),blob=new Blob(['original image'],{type:'image/png'}),sha256=await hashBlob(blob);
 const item={id:'img',blob,sha256,index:{id:'img',type:'image/png',name:'test',path:'media/img'},order:0},descriptor=snapshotMedia([item])[0];
 assert.equal(await cloudFolderIO.ensureMedia(folder,item,descriptor),true);
 assert.equal(await cloudFolderIO.ensureMedia(folder,item,descriptor),false);
 assert.equal((await folder.getFileHandle(sha256+'.bin')).writes,1);
 const first=await addVersion(dir,1,null,[descriptor]),second=await addVersion(dir,2,first,[descriptor]);
 // The second snapshot may be present before OneDrive has delivered the pointer.
 assert.equal(await cloudFolderIO.pointer(dir),null);
 await cloudFolderIO.writeFile(dir,CLOUD_POINTER,new Blob([JSON.stringify({version:1,workspaceId,head:second})]));
 const p=await cloudFolderIO.pointer(dir);
 assert.equal(p.head.id,second.id);assert.equal(await cloudFolderIO.descends(dir,p,first),true);
 assert.deepEqual((await cloudFolderIO.readSnapshot(dir,p,first)).profile,profile);
 assert.deepEqual(joinProfile(splitProfile((await cloudFolderIO.readSnapshot(dir,p)).profile)),profile);
 assert.equal(await cloudFolderIO.descends(dir,p,ref(3)),false);
});
test('missing or altered cloud versions cannot be loaded as valid snapshots',async()=>{
 const dir=new MockDir(),first=await addVersion(dir,1,null);
 const p={version:1,workspaceId,head:first};
 await assert.rejects(cloudFolderIO.readSnapshot(dir,p,ref(2)),/todavía no está disponible/);
 const versions=await dir.getDirectoryHandle(CLOUD_SNAPSHOTS);
 await cloudFolderIO.writeFile(versions,first.id+'.json',new Blob(['{}']));
 await assert.rejects(cloudFolderIO.readSnapshot(dir,p),/incompleta o dañada/);
});
