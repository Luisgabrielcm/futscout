import test from'node:test'
import assert from'node:assert/strict'
import fs from'node:fs/promises'
import os from'node:os'
import path from'node:path'
import{makeRosterSnapshot,trackingHash}from'../../../lib/eaRosterTracking'
import{trackSnapshot,reconcileTracking,readTrackingDashboard}from'../../../services/eaRosterTrackingStore'
const snap=(ids:string[],n:number,complete=true)=>makeRosterSnapshot({scope:{edition:'FC27',kind:'SQUADS',platform:'pc64',population:'MEN',lineage:'test'},fileSha256:trackingHash(ids),rosterVersion:null,updatedAt:null,detectedAt:new Date(Date.UTC(2026,11,4,12,n)).toISOString(),proof:{complete,expectedPlayers:ids.length,parserValidated:true,errors:[]},players:ids.map(eaId=>({eaId,birthDate:'2000-01-02',gender:'0',fields:{overall:70}}))})
async function temp(run:(dir:string)=>Promise<void>){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ea-tracking-test-'));try{await run(dir)}finally{assert(path.resolve(dir).startsWith(path.resolve(os.tmpdir())+path.sep)&&path.basename(dir).startsWith('ea-tracking-test-'));await fs.rm(dir,{recursive:true,force:true})}}
test('atomic local checkpoint is idempotent and preserves a repeated historical content snapshot as a new observation',()=>temp(async dir=>{
 const a=snap(['1','2'],0),b=snap(['1','3'],1);await trackSnapshot(dir,a,'FC27');assert.equal((await trackSnapshot(dir,snap(['1','2'],1),'FC27')).status,'ALREADY_OBSERVED');await trackSnapshot(dir,b,'FC27');await trackSnapshot(dir,snap(['1','2'],2),'FC27');
 assert.equal((await readTrackingDashboard(dir))?.counts.RETURNED,1);assert.equal((await fs.readdir(path.join(dir,'snapshots'))).length,2);assert.equal((await fs.readdir(path.join(dir,'events'))).length,3)
}))
test('incomplete source records an error without advancing the accepted baseline',()=>temp(async dir=>{
 await trackSnapshot(dir,snap(['1','2'],0),'FC27');const before=await fs.readFile(path.join(dir,'state.json'),'utf8');await trackSnapshot(dir,snap(['1'],1,false),'FC27');assert.equal(await fs.readFile(path.join(dir,'state.json'),'utf8'),before);assert.equal((await readTrackingDashboard(dir))?.counts.REMOVED,0)
}))
test('filesystem publication failure keeps the pending marker and read-only reconciliation never retries ingestion',()=>temp(async dir=>{
 await fs.mkdir(path.join(dir,'status.json'));await assert.rejects(trackSnapshot(dir,snap(['1'],0),'FC27'));const marker=await fs.readFile(path.join(dir,'pending.json'),'utf8'),state=await fs.readFile(path.join(dir,'state.json'),'utf8');assert.equal(JSON.parse(marker).status,'PENDING');assert.equal((await reconcileTracking(dir)).state,'AFTER');assert.equal(await fs.readFile(path.join(dir,'pending.json'),'utf8'),marker);assert.equal(await fs.readFile(path.join(dir,'state.json'),'utf8'),state);await assert.rejects(trackSnapshot(dir,snap(['2'],1),'FC27'),/RECONCILIATION/)
}))
