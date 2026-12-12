import test from'node:test'
import assert from'node:assert/strict'
import{probeOfficialEaUpdate,inspectLocalEaFile}from'../../../services/eaUpdateDetection'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
const spec={url:'https://eafc27.content.easports.com/approved-roster-metadata.xml',authorizedExactUrl:'https://eafc27.content.easports.com/approved-roster-metadata.xml',officialEvidenceRef:'a'.repeat(64)},now=new Date('2026-12-04T12:00:00Z')
test('local hashing distinguishes a first observation, unchanged bytes and an actual later change',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'ea-tracking-signal-'))
 try{const file=path.join(root,'Squads-test');await fs.writeFile(file,'first');const time=new Date(Date.now()-10000);await fs.utimes(file,time,time)
  const first=await inspectLocalEaFile(file,null);assert.equal(first.status,'FIRST_OBSERVATION_REQUIRES_BASELINE')
  assert.equal((await inspectLocalEaFile(file,first.sha256)).status,'UNCHANGED_HASH')
  await fs.writeFile(file,'second');await fs.utimes(file,time,time)
  assert.equal((await inspectLocalEaFile(file,first.sha256)).status,'CHANGED_REQUIRES_EXPORT')
 }finally{const resolved=path.resolve(root);if(path.dirname(resolved)!==path.resolve(os.tmpdir())||!path.basename(resolved).startsWith('ea-tracking-signal-'))throw Error('TEMP_PATH_INVALID');await fs.rm(resolved,{recursive:true,force:true})}
})
test('official metadata uses conditional headers, manual redirects, bounded bytes and separate acquisition',async()=>{
 let called=0;const result=await probeOfficialEaUpdate(spec,{etag:'old'},(async(_url,options)=>{called++;assert.equal(options?.redirect,'manual');assert.equal((options?.headers as Record<string,string>)['If-None-Match'],'old');return new Response('<version>new</version>',{headers:{etag:'new'}})}) as typeof fetch,now)
 assert.equal(result.status,'METADATA_CHANGED_ACQUISITION_SEPARATE');assert.equal(called,1)
})
test('429 creates cooldown, no retry and no subsequent request before nextCheckAt',async()=>{
 let n=0;const fetcher=(async()=>{n++;return new Response(null,{status:429})}) as typeof fetch,r=await probeOfficialEaUpdate(spec,{},fetcher,now);assert.equal(r.status,'RATE_LIMITED_STOP');assert.equal((await probeOfficialEaUpdate(spec,r,fetcher,now)).status,'DEFERRED');assert.equal(n,1)
})
test('unauthorized URLs, redirects and excessive declared or streamed metadata are rejected',async()=>{
 await assert.rejects(probeOfficialEaUpdate({...spec,url:'https://other.example/a'},{}));await assert.rejects(probeOfficialEaUpdate(spec,{},(async()=>new Response(null,{status:302,headers:{location:'https://other.example'}})) as typeof fetch,now));await assert.rejects(probeOfficialEaUpdate(spec,{},(async()=>new Response('x',{headers:{'content-length':'600000'}})) as typeof fetch,now),/LIMIT/)
 let cancelled=false;const stream=new ReadableStream<Uint8Array>({start(c){c.enqueue(new Uint8Array(512*1024+1))},cancel(){cancelled=true}});await assert.rejects(probeOfficialEaUpdate(spec,{},(async()=>new Response(stream)) as typeof fetch,now),/LIMIT/);assert(cancelled)
})
