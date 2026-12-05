import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {createHash} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
const exec=promisify(execFile),script=path.resolve('scripts/runEaRosterTracking.ts')
test('CLI retains unreviewed hashes across unchanged scans and acknowledges only a complete accepted ingest',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'ea-tracking-cli-'))
 try{
  const file=path.join(root,'Squads-test'),config=path.join(root,'config.json'),hash=(v:string)=>createHash('sha256').update(v).digest('hex')
  await fs.writeFile(file,'synthetic-source');const time=new Date(Date.now()-10000);await fs.utimes(file,time,time)
  await fs.writeFile(config,JSON.stringify({schemaVersion:1,storageDir:'state',currentEdition:'FC27',autoWrite:false,watch:[{id:'test',directory:root,prefix:'Squads-',edition:'FC27',kind:'SQUADS'}]}))
  const run=async(...args:string[])=>JSON.parse((await exec(process.execPath,['--import','tsx',script,...args],{cwd:process.cwd(),timeout:15000})).stdout)
  assert.equal((await run('scan',config)).pendingReview,1)
  const unchanged=await run('scan',config);assert.equal(unchanged.changed,0);assert.equal(unchanged.pendingReview,1)
  const exported=JSON.stringify([{eaId:'1',birthDate:'2000-01-01',gender:'0',fields:{overall:70}}])
  await fs.writeFile(path.join(root,'players.json'),exported)
  const manifest=path.join(root,'manifest.json'),input={scope:{edition:'FC27',kind:'SQUADS',platform:'test',population:'SYNTHETIC',lineage:'test'},exportFile:'players.json',exportSha256:hash(exported),sourceFileSha256:hash('synthetic-source'),rosterVersion:null,updatedAt:null,expectedPlayers:1,parserValidated:true,complete:false,parserErrors:[],format:'CANONICAL_JSON'}
  await fs.writeFile(manifest,JSON.stringify(input));await run('ingest',config,manifest)
  assert.equal((await run('scan',config)).pendingReview,1)
  await fs.writeFile(manifest,JSON.stringify({...input,complete:true}));await run('ingest',config,manifest)
  assert.equal((await run('scan',config)).pendingReview,0)
  await run('review',config);const before=await fs.readFile(path.join(root,'state','fortnight-review.json'),'utf8')
  assert.equal((await run('review',config)).status,'UNCHANGED_NO_NEW_REVIEW_WRITE')
  assert.equal(await fs.readFile(path.join(root,'state','fortnight-review.json'),'utf8'),before)
 }finally{const resolved=path.resolve(root);if(path.dirname(resolved)!==path.resolve(os.tmpdir())||!path.basename(resolved).startsWith('ea-tracking-cli-'))throw Error('TEMP_PATH_INVALID');await fs.rm(resolved,{recursive:true,force:true})}
})
