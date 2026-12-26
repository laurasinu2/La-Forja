/* Native, uncompressed La Forja ZIP. Strict validation; no network or extraction. */
import {hashBlob,equal,imageRefs,readOriginal,readCandidate,readCandidateProfile,migrateCandidate,restoreEmptyMedia} from './forja-db.mjs';
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const check=(ok,msg)=>{if(!ok)throw new Error(msg);};
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const table=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
async function crc(blob){let c=0xffffffff;for(let i=0;i<blob.size;i+=1048576){for(const b of new Uint8Array(await blob.slice(i,i+1048576).arrayBuffer()))c=table[(c^b)&255]^(c>>>8);}return (c^0xffffffff)>>>0;}
async function bytes(blob,start,end){check(start>=0&&end>=start&&end<=blob.size,'ZIP truncated');return new Uint8Array(await blob.slice(start,end).arrayBuffer());}
function safe(name){return name&&!name.includes('\\')&&!name.includes(':')&&name.split('/').every(p=>p&&p!=='.'&&p!=='..');}
export async function readZip(blob){
 check(blob.size>=22&&blob.size<0xffffffff,'Unsupported ZIP size');
 const e=view(await bytes(blob,blob.size-22,blob.size));
 check(e.getUint32(0,true)===0x06054b50&&e.getUint16(4,true)===0&&e.getUint16(6,true)===0&&e.getUint16(20,true)===0,'Unsupported ZIP end record');
 const count=e.getUint16(10,true),start=e.getUint32(16,true),size=e.getUint32(12,true);
 check(count===e.getUint16(8,true)&&count<65535&&start+size===blob.size-22,'Invalid central directory');
 const files=new Map(),ranges=[];let p=start;
 for(let i=0;i<count;i++){
  const h=view(await bytes(blob,p,p+46));check(h.getUint32(0,true)===0x02014b50,'Invalid central header');
  const flags=h.getUint16(8,true),method=h.getUint16(10,true),sum=h.getUint32(16,true),n=h.getUint32(24,true),nl=h.getUint16(28,true),el=h.getUint16(30,true),cl=h.getUint16(32,true),off=h.getUint32(42,true);
  check((flags&~0x800)===0&&method===0&&h.getUint32(20,true)===n&&h.getUint16(34,true)===0,'Only native stored ZIP supported');
  const name=dec.decode(await bytes(blob,p+46,p+46+nl));check(safe(name)&&!files.has(name),'Unsafe or duplicate ZIP path');p+=46+nl+el+cl;check(p<=start+size,'Invalid central directory length');
  const l=view(await bytes(blob,off,off+30));check(l.getUint32(0,true)===0x04034b50&&l.getUint16(6,true)===flags&&l.getUint16(8,true)===0&&l.getUint32(14,true)===sum&&l.getUint32(18,true)===n&&l.getUint32(22,true)===n&&l.getUint16(26,true)===nl,'Local ZIP header mismatch');
  check(dec.decode(await bytes(blob,off+30,off+30+nl))===name,'Local ZIP name mismatch');
  const pos=off+30+nl+l.getUint16(28,true),end=pos+n;check(end<=start,'Invalid ZIP member bounds');ranges.push([off,end]);
  const data=blob.slice(pos,end);check(await crc(data)===sum,'ZIP CRC mismatch: '+name);files.set(name,data);
 }
 ranges.sort((a,b)=>a[0]-b[0]);let end=0;for(const [a,b] of ranges){check(a===end,'ZIP gaps or overlapping members');end=b;}check(end===start&&p===start+size,'Invalid ZIP layout');return files;
}
export async function writeZip(files){
 const parts=[],central=[];let offset=0;check(files.size<65535,'Too many ZIP members');
 for(const [name,blob] of files){
  check(safe(name)&&blob instanceof Blob&&blob.size<0xffffffff,'Invalid ZIP member');const key=enc.encode(name),n=blob.size,c=await crc(blob);check(key.length<65536,'ZIP name too long');
  const a=new Uint8Array(30+key.length),b=new Uint8Array(46+key.length),x=view(a),y=view(b);
  x.setUint32(0,0x04034b50,true);x.setUint16(4,20,true);x.setUint16(6,0x800,true);x.setUint32(14,c,true);x.setUint32(18,n,true);x.setUint32(22,n,true);x.setUint16(26,key.length,true);a.set(key,30);
  y.setUint32(0,0x02014b50,true);y.setUint16(4,20,true);y.setUint16(6,20,true);y.setUint16(8,0x800,true);y.setUint32(16,c,true);y.setUint32(20,n,true);y.setUint32(24,n,true);y.setUint16(28,key.length,true);y.setUint32(42,offset,true);b.set(key,46);
  parts.push(a,blob);central.push(b);offset+=a.length+n;check(offset<0xffffffff,'ZIP64 unsupported');
 }
 const size=central.reduce((s,b)=>s+b.length,0);check(offset+size+22<0xffffffff,'ZIP64 unsupported');
 const e=new Uint8Array(22),v=view(e);v.setUint32(0,0x06054b50,true);v.setUint16(8,files.size,true);v.setUint16(10,files.size,true);v.setUint32(12,size,true);v.setUint32(16,offset,true);return new Blob([...parts,...central,e],{type:'application/zip'});
}
export async function parseBackup(zip){
 const files=await readZip(zip);check(files.has('profile.json')&&files.has('media-index.json'),'Missing manifests');
 const profile=JSON.parse(dec.decode(await files.get('profile.json').arrayBuffer())),index=JSON.parse(dec.decode(await files.get('media-index.json').arrayBuffer()));
 check(Array.isArray(index),'Invalid media index');const media=[],ids=new Set();
 for(const [order,item] of index.entries()){
  check(item&&typeof item.id==='string'&&item.id&&!ids.has(item.id)&&item.path==='media/'+item.id&&typeof item.name==='string'&&typeof item.type==='string'&&files.has(item.path),'Invalid or missing media');ids.add(item.id);
  const member=files.get(item.path),blob=member.slice(0,member.size,item.type);
  check(blob.size===member.size,'Media slice length mismatch: '+item.id);
  const sha256=await hashBlob(member);check(sha256===await hashBlob(blob),'Media slice digest mismatch: '+item.id);
  media.push({id:item.id,index:item,order,blob,sha256});
 }
 check(files.size===index.length+2,'Unrecognized ZIP members; original must be preserved');for(const id of imageRefs(profile))check(ids.has(id),'Missing referenced image');return {profile,media};
}
export async function verifyCandidate(db){
 const saved=await readOriginal(db),a=saved.originalZip?await parseBackup(saved.originalZip):saved,b=await readCandidate(db);check(equal(a.profile,b.profile),'Profile differs from original');check(a.media.length===b.media.length,'Media count mismatch');
 const original=new Map(a.media.map(m=>[m.id,m]));for(const m of b.media){const x=original.get(m.id);check(x&&equal(x.index,m.index)&&x.sha256===await hashBlob(m.blob),'Media verification failed');}
 return {revision:b.revision,campaigns:b.profile.campaigns.length,media:b.media.length};
}
export async function importBackup(db,zip){const {profile,media}=await parseBackup(zip);const result=await migrateCandidate(db,profile,media,zip);await verifyCandidate(db);return result;}
export async function exportBackup(db){return exportSnapshot(await readCandidate(db));}
export async function exportSnapshot({profile,media}){
 const files=new Map(),sorted=media.slice().sort((a,b)=>a.order-b.order);
 const index=sorted.map(m=>m.index??{id:m.id,name:m.name||m.id,type:m.type||m.blob.type,path:'media/'+m.id});
 files.set('profile.json',new Blob([JSON.stringify(profile,null,2)]));files.set('media-index.json',new Blob([JSON.stringify(index,null,2)]));
 for(const [i,m] of sorted.entries()){check(m.sha256===await hashBlob(m.blob),'Stored media digest mismatch');files.set(index[i].path,m.blob);}return writeZip(files);
}

/* Integrity after edits is not equality with the initial migration. */
export async function verifyCurrent(db){
 const snapshot=await readCandidate(db),ids=new Set(snapshot.media.map(m=>m.id));
 const source=await readOriginal(db);
 if(source.originalZip&&!source.detached){const archived=await parseBackup(source.originalZip),current=new Map(snapshot.media.map(m=>[m.id,m]));for(const original of archived.media){const m=current.get(original.id);check(m&&m.blob.size===original.blob.size&&m.sha256===original.sha256,'Original media differs: '+original.id+'; use recovery if empty');}}
 check(ids.size===snapshot.media.length,'Duplicate media ID');
 for(const id of imageRefs(snapshot.profile))check(ids.has(id),'Missing referenced image: '+id);
 for(const m of snapshot.media)check(m.sha256===await hashBlob(m.blob),'Stored media digest mismatch: '+m.id);
 return {revision:snapshot.revision,campaigns:snapshot.profile.campaigns.length,media:snapshot.media.length};
}
export async function verifiedExport(db){
 const verified=await verifyCurrent(db),before=await readCandidate(db);check(verified.revision===before.revision,'Campaign changed during validation; retry');const zip=await exportSnapshot(before),parsed=await parseBackup(zip),after=await readCandidateProfile(db);
 check(before.revision===after.revision,'Campaign changed during export; retry');
 check(equal(before.profile,parsed.profile),'Export profile differs');
 const originals=new Map(before.media.map(m=>[m.id,m]));
 check(parsed.media.length===originals.size,'Export media count differs');
 for(const m of parsed.media){const old=originals.get(m.id);check(old&&m.sha256===old.sha256&&equal(m.index,old.index??{id:old.id,name:old.name||old.id,type:old.type||old.blob.type,path:'media/'+old.id}),'Export media differs: '+m.id);}
 return zip;
}

/* Explicit recovery for earlier imports with zero-length media. No profile writes. */
export async function recoverEmptyMedia(db){
 const snapshot=await readCandidate(db),source=await readOriginal(db);
 check(source.originalZip&&!source.detached,'La copia original pertenece a otro estado del proyecto; descarga su ZIP para recuperarlo.');
 const archived=await parseBackup(source.originalZip),current=new Map(snapshot.media.map(m=>[m.id,m])),repairs=[];
 for(const original of archived.media){
  const m=current.get(original.id);check(m&&equal(m.index,original.index),'Original media metadata differs: '+original.id);
  const digest=await hashBlob(m.blob);check(digest===m.sha256,'Stored media digest mismatch: '+m.id);
  if(m.blob.size===original.blob.size&&digest===original.sha256)continue;
  check(m.blob.size===0&&original.blob.size>0,'Nonempty media differs; refusing automatic replacement: '+m.id);
  repairs.push({before:m,after:{...m,blob:original.blob,sha256:original.sha256}});
 }
 if(!repairs.length)return {revision:snapshot.revision,recovered:0};
 const revision=await restoreEmptyMedia(db,snapshot.revision,repairs);
 return {revision,recovered:repairs.length};
}
