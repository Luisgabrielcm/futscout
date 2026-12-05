import test from 'node:test'
import assert from 'node:assert/strict'
import { publishAcceptedRosterObservation, reconcileRosterPublication, rollbackRosterSelection, type TrackingPublication, type TrackingPublicationStore, type TrackingPublicationTx } from '../../../services/eaRosterPublication'
import { makeRosterSnapshot, trackingHash, compareRosterSnapshots, trackingScopeKey } from '../../../lib/eaRosterTracking'
import type { TrackingDashboard } from '../../../services/eaRosterTrackingStore'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {fileRosterPublicationJournal} from '../../../services/eaRosterPublicationJournal'
import {trackNormalizedEaPlayers} from '../../../services/eaRosterTrackingAdapters'
import type {NormalizedPlayer} from '../../../types/normalizedPlayer'

const snapshot=makeRosterSnapshot({scope:{edition:'FC27',kind:'SQUADS',platform:'pc64',population:'MEN',lineage:'official'},fileSha256:trackingHash('source'),rosterVersion:'1199',updatedAt:null,detectedAt:'2026-12-04T18:00:00.000Z',proof:{complete:true,parserValidated:true,expectedPlayers:1,errors:[]},players:[{eaId:'1',birthDate:'2000-01-01',gender:'0',fields:{overall:70}}]})
const summary:TrackingDashboard={schemaVersion:1,currentEdition:'FC27',lastDetectedAt:snapshot.detectedAt,lastSyncAt:null,status:'PREPARED_APPROVAL_REQUIRED',snapshotId:snapshot.id,observationId:'test',edition:'FC27',kind:'SQUADS',rosterVersion:'1199',updatedAt:null,players:1,counts:compareRosterSnapshots(null,snapshot).counts,changedFields:{},conflicts:[],writeEnabled:false,availabilityScope:'SELECTED_ROSTER_ONLY',coverage:null}
const input=()=>({journal:{intent:async()=>{},confirmed:async()=>{}},approved:{decisionReference:'TEST_ONLY_APPROVAL',snapshotId:snapshot.id},expectedHead:null,expectedHeadVersion:0,snapshot,previous:null,summary,ratings:[],source:{provider:'ea-ratings' as const,endpoint:'test-only',eaGameVersion:'FC27',gameVersionEvidence:null,gameVersionEvidenceUrl:null,catalogVersion:'1199',sourceUpdatedAt:null,observedAt:new Date(snapshot.detectedAt),responseDate:null,etag:null,lastModified:null,locale:'pt-BR',gender:0,requestOffset:0,requestLimit:1,totalItems:1}})
function memory(){let records=new Map<string,TrackingPublication>(),head:string|null=null,version=0,writes=0;let failInsert=false,failRead=false
 const store:TrackingPublicationStore={readHead:async()=>head?{id:head,version}:null,read:async id=>{if(failRead)throw Error('CONNECTION_LOST');return structuredClone(records.get(id)??null)},transaction:async work=>{
  const next=new Map(records);let h=head,v=version
  const tx:TrackingPublicationTx={assertGameIdentities:async()=>{},head:async()=>h,record:async id=>next.get(id)??null,persistAcceptedRatings:async()=>{writes++},insert:async r=>{if(failInsert)throw Error('INSERT_FAILED');next.set(r.id,r)},select:async(_scope,expected,id,expectedVersion)=>{if(h!==expected||v!==expectedVersion)throw Error('EA_TRACKING_HEAD_CONFLICT');h=id;v++}}
  const result=await work(tx);records=next;head=h;version=v;return result
 }}
 return{store,get size(){return records.size},get head(){return head},get writes(){return writes},failInsert:()=>{failInsert=true},failRead:()=>{failRead=true}}
}
test('manual approval is mandatory; observation publication is idempotent and does not mutate players',async()=>{
 const m=memory();await assert.rejects(()=>publishAcceptedRosterObservation(m.store,{...input(),approved:false}),/APPROVAL/)
 const first=await publishAcceptedRosterObservation(m.store,input()),second=await publishAcceptedRosterObservation(m.store,input())
 assert.equal(first.receiptId,second.receiptId);assert.equal(m.size,1);assert.equal(m.writes,0);assert.equal(first.playerMutations,0)
 const r=await m.store.read(first.receiptId);assert.equal(r?.decisionReference,'TEST_ONLY_APPROVAL')
})
test('failed transaction keeps selection and history intact',async()=>{
 const m=memory();m.failInsert();await assert.rejects(()=>publishAcceptedRosterObservation(m.store,input()),/INSERT_FAILED/);assert.equal(m.size,0);assert.equal(m.head,null)
})
test('only the exact normalized EA Ratings patch reaches the existing accepted-rating writer port',async()=>{
 const m=memory(),player:NormalizedPlayer={externalId:'1',source:'ea-ratings',name:'Synthetic',dateOfBirth:new Date('2000-01-01'),position:'GOL',secondaryPositions:[],officialOverall:70,attributes:{acceleration:60},playStyles:[]}
 const s=makeRosterSnapshot({...snapshot,scope:{...snapshot.scope,kind:'EA_RATINGS'},players:trackNormalizedEaPlayers([player])})
 const data={...input(),snapshot:s,summary:{...summary,snapshotId:s.id,kind:'EA_RATINGS'},approved:{decisionReference:'SYNTHETIC_RATINGS_APPROVAL',snapshotId:s.id},ratings:[player]}
 await publishAcceptedRosterObservation(m.store,data);assert.equal(m.writes,1)
 await assert.rejects(()=>publishAcceptedRosterObservation(m.store,{...data,ratings:[{...player,officialOverall:71}]}),/NOT_BOUND_TO_SNAPSHOT/)
 assert.equal(m.writes,1)
 const wrong=memory();await assert.rejects(()=>publishAcceptedRosterObservation(wrong.store,{...input(),ratings:[player]}),/SOURCE_KIND_MISMATCH/);assert.equal(wrong.writes,0)
})
test('a competing expected head cannot publish another observation',async()=>{
 const m=memory();await publishAcceptedRosterObservation(m.store,input())
 await assert.rejects(()=>publishAcceptedRosterObservation(m.store,{...input(),approved:{decisionReference:'DIFFERENT_APPROVAL',snapshotId:snapshot.id}}),/HEAD_CONFLICT/);assert.equal(m.size,1)
})
test('independent-read failure requires read-only reconciliation and never repeats writing',async()=>{
 const m=memory();m.failRead();await assert.rejects(()=>publishAcceptedRosterObservation(m.store,input()),/CONNECTION_LOST/);assert.equal(m.size,1)
 const receipt=m.head!;const readable:TrackingPublicationStore={...m.store,read:async id=>({id} as TrackingPublication)}
 assert.equal((await reconcileRosterPublication(readable,receipt)).writes,0);assert.equal(m.size,1)
})
test('rollback selects only the immediate parent and preserves immutable observations',async()=>{
 const m=memory(),a=await publishAcceptedRosterObservation(m.store,input()),b=await publishAcceptedRosterObservation(m.store,{...input(),expectedHead:a.receiptId,expectedHeadVersion:1,approved:{decisionReference:'SECOND_APPROVAL',snapshotId:snapshot.id}})
 const r=await rollbackRosterSelection(m.store,trackingScopeKey(snapshot.scope),b.receiptId,a.receiptId,2,'TEST_ROLLBACK',input().journal)
 assert.equal((await m.store.read(r.receiptId))?.snapshotId,(await m.store.read(a.receiptId))?.snapshotId);assert.equal(m.head,r.receiptId);assert.equal(m.size,3);assert.equal(m.writes,0)
 await assert.rejects(()=>rollbackRosterSelection(m.store,trackingScopeKey(snapshot.scope),b.receiptId,a.receiptId,2,'TEST_ROLLBACK',input().journal),/ROLLBACK_CONFLICT/)
})
test('final receipt publication failure preserves durable intent and prevents replay',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'ea-tracking-publication-'))
 try{
  const m=memory(),journal=fileRosterPublicationJournal(root,async()=>{throw Error('PUBLICATION_FAILED')})
  await assert.rejects(()=>publishAcceptedRosterObservation(m.store,{...input(),journal}),/PUBLICATION_FAILED/)
  assert.equal(m.size,1)
  const intent=JSON.parse(await fs.readFile(path.join(root,m.head!+'.json'),'utf8'))
  assert.equal(intent.status,'PENDING')
  await assert.rejects(()=>publishAcceptedRosterObservation(m.store,{...input(),journal}),/PENDING_RECONCILE/)
  assert.equal((await reconcileRosterPublication(m.store,m.head!)).writes,0)
 }finally{const resolved=path.resolve(root);if(path.dirname(resolved)!==path.resolve(os.tmpdir())||!path.basename(resolved).startsWith('ea-tracking-publication-'))throw Error('TEMP_PATH_INVALID');await fs.rm(resolved,{recursive:true,force:true})}
})
