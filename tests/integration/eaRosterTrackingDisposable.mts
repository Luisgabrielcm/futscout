// Explicit isolated loopback cluster only. Never loads dotenv or project connections.
import fs from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import {randomUUID,createHash} from 'node:crypto'
import {Client,Pool} from 'pg'
import {PrismaPg} from '@prisma/adapter-pg'
import {PrismaClient} from '../../app/generated/prisma/client'
import {makeRosterSnapshot,compareRosterSnapshots,trackingHash,trackingScopeKey} from '../../lib/eaRosterTracking'
import {prismaRosterPublicationStore} from '../../services/eaRosterPublicationStore'
import {publishAcceptedRosterObservation,rollbackRosterSelection,reconcileRosterPublication} from '../../services/eaRosterPublication'
import {fileRosterPublicationJournal} from '../../services/eaRosterPublicationJournal'
import {readSelectedEaGameProjection} from '../../services/eaGameProjectionRead'
import type {TrackingDashboard} from '../../services/eaRosterTrackingStore'
const root=path.resolve('audit/output/ea-roster-disposable-20261204'),connection={host:'127.0.0.1',port:55439,user:'ea_tracking_test',connectionTimeoutMillis:5000}
assert.equal((await fs.readFile(path.join(root,'data/PG_VERSION'),'utf8')).trim(),'14')
const admin=new Client({...connection,database:'postgres'});await admin.connect()
const database='ea_roster_'+randomUUID().replaceAll('-','')
const identity=(await admin.query('SELECT host(inet_server_addr()) AS host,current_user AS role')).rows[0]
assert.equal(identity.host,'127.0.0.1');assert.equal(identity.role,'ea_tracking_test')
await admin.query(`CREATE DATABASE "${database}"`);await admin.end()
const pg=new Pool({...connection,database}),db=new PrismaClient({adapter:new PrismaPg({...connection,database})}),store=prismaRosterPublicationStore(db)
try{
 const ddl=await fs.readFile('audit/ea-roster-tracking-metadata.candidate.sql','utf8');await pg.query(ddl)
 await pg.query('CREATE TABLE "Player" (id text PRIMARY KEY,"externalId" text UNIQUE,"dateOfBirth" timestamptz,protected jsonb NOT NULL)')
 for(const id of['1','2'])await pg.query('INSERT INTO "Player" VALUES ($1,$1,$2,$3)',[id,'2000-01-01',JSON.stringify({marketGame:123,marketReal:456,salary:789,futscoutPotential:88,realClub:'SENTINEL',attributes:{pace:60}})])
 const protectedHash=async()=>trackingHash((await pg.query('SELECT * FROM "Player" ORDER BY id')).rows)
 const before=await protectedHash(),journal=fileRosterPublicationJournal(path.join(root,'journals',database))
 const snap=(day:number,remove=false)=>makeRosterSnapshot({scope:{edition:'FC27',kind:'SQUADS',platform:'pc64',population:'MEN',lineage:'synthetic-official'},fileSha256:trackingHash({day,remove}),rosterVersion:String(day),updatedAt:`2026-11-${String(day).padStart(2,'0')}`,detectedAt:`2026-12-04T18:00:${String(day).padStart(2,'0')}.000Z`,proof:{complete:true,expectedPlayers:remove?1:2,parserValidated:true,errors:[]},players:(remove?['1']:['1','2']).map(eaId=>({eaId,birthDate:'2000-01-01',gender:'0',fields:{overall:70+day,potential:90,salary:{raw:2000},contract:{year:2030},clause:{raw:1234},club:5,attributes:{pace:80+day}}}))})
 const input=(s:ReturnType<typeof snap>,previous:ReturnType<typeof snap>|null,head:string|null,version:number,decision:string)=>({approved:{decisionReference:decision,snapshotId:s.id},expectedHead:head,expectedHeadVersion:version,snapshot:s,previous,ratings:[],gameEaIds:['1','2'],journal,
  source:{provider:'ea-ratings' as const,endpoint:'SYNTHETIC_NOT_A_PROVIDER_CALL',eaGameVersion:'FC27',gameVersionEvidence:null,gameVersionEvidenceUrl:null,catalogVersion:s.rosterVersion,sourceUpdatedAt:null,observedAt:new Date(s.detectedAt),responseDate:null,etag:null,lastModified:null,locale:'pt-BR',gender:0,requestOffset:0,requestLimit:2,totalItems:s.players.length},
  summary:{schemaVersion:1,currentEdition:'FC27',lastDetectedAt:s.detectedAt,lastSyncAt:null,status:'SYNTHETIC_TEST',snapshotId:s.id,observationId:s.id,edition:'FC27',kind:'SQUADS',rosterVersion:s.rosterVersion,updatedAt:s.updatedAt,players:s.players.length,counts:compareRosterSnapshots(previous,s).counts,changedFields:{},conflicts:[],writeEnabled:false,availabilityScope:'SELECTED_ROSTER_ONLY',coverage:null} as TrackingDashboard})
 const a=snap(1),b=snap(2,true),scope=trackingScopeKey(a.scope)
 const first=await publishAcceptedRosterObservation(store,input(a,null,null,0,'SYNTHETIC_A'))
 const secondInput=input(b,a,first.receiptId,1,'SYNTHETIC_B'),second=await publishAcceptedRosterObservation(store,secondInput)
 assert.equal((await publishAcceptedRosterObservation(store,secondInput)).receiptId,second.receiptId)
 const projected=await readSelectedEaGameProjection(db,scope,'1','GAME');assert.equal(projected?.projection.players.find(p=>p.eaId==='1')?.fields.overall,72)
 assert(!('salary' in projected!.projection.players[0].fields));assert.equal(projected!.projection.players[0].fields.eaPotential,90)
 assert.equal((await readSelectedEaGameProjection(db,scope,'2','GAME'))?.projection.players.find(p=>p.eaId==='2')?.available,false)
 assert.equal(await readSelectedEaGameProjection(db,scope,'1','REAL'),null)
 const rollback=await rollbackRosterSelection(store,scope,second.receiptId,first.receiptId,2,'SYNTHETIC_ROLLBACK',journal)
 assert.equal((await readSelectedEaGameProjection(db,scope,'1','GAME'))?.projection.players.find(p=>p.eaId==='1')?.fields.overall,71)
 assert.equal((await readSelectedEaGameProjection(db,scope,'2','GAME'))?.projection.players.find(p=>p.eaId==='2')?.available,true)
 assert.equal(await protectedHash(),before)
 await assert.rejects(()=>pg.query('UPDATE "EaRosterTrackingPublication" SET "scopeKey"=$1 WHERE id=$2',['other',first.receiptId]),/immutable/)
 await assert.rejects(()=>pg.query('INSERT INTO "EaRosterTrackingHead" VALUES ($1,$2,1)',['wrong-scope',first.receiptId]),/foreign key/)
 await pg.query(`CREATE FUNCTION test_fail_publication() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.payload->>'decisionReference'='SIMULATED_FAILURE' THEN RAISE EXCEPTION 'SIMULATED_FAILURE'; END IF; RETURN NEW; END $$; CREATE TRIGGER test_fail BEFORE INSERT ON "EaRosterTrackingPublication" FOR EACH ROW EXECUTE FUNCTION test_fail_publication()`)
 const cRaw=snap(3),c=makeRosterSnapshot({...cRaw,players:cRaw.players.map(p=>({...p,fields:{overall:73}}))}),fail=input(c,a,rollback.receiptId,3,'SIMULATED_FAILURE')
 await assert.rejects(()=>publishAcceptedRosterObservation(store,fail),/SIMULATED_FAILURE/)
 assert.equal((await store.readHead(scope))?.id,rollback.receiptId);assert.equal(await protectedHash(),before)
 const concurrent=await Promise.allSettled(['CONCURRENT_A','CONCURRENT_B'].map(decision=>publishAcceptedRosterObservation(store,input(c,a,rollback.receiptId,3,decision))))
 assert.equal(concurrent.filter(r=>r.status==='fulfilled').length,1);assert.equal(concurrent.filter(r=>r.status==='rejected').length,1)
 const winner=concurrent.find(r=>r.status==='fulfilled') as PromiseFulfilledResult<{receiptId:string}>
 assert.equal((await reconcileRosterPublication(store,winner.value.receiptId)).state,'SELECTED');assert.equal(await protectedHash(),before)
 const retained=await readSelectedEaGameProjection(db,scope,'1','GAME');assert.deepEqual(retained?.projection.players[0].fields.attributes,{pace:81});assert.equal(retained?.projection.players[0].fields.eaPotential,90)
 const indexes=(await pg.query('SELECT indexname FROM pg_indexes WHERE tablename IN ($1,$2) ORDER BY indexname',['EaRosterTrackingPublication','EaRosterTrackingHead'])).rows
 const constraints=(await pg.query('SELECT conname,contype::text FROM pg_constraint WHERE conrelid IN ($1::regclass,$2::regclass) ORDER BY conname',['"EaRosterTrackingPublication"','"EaRosterTrackingHead"'])).rows
 const receipt={status:'PASS',environment:'ISOLATED_SYNTHETIC_POSTGRESQL_14_LOOPBACK',database,ddlSha256:createHash('sha256').update(ddl).digest('hex'),checks:['DDL','indexes','constraints','game_only_writer','identity_preconditions','idempotence','removal_without_delete','rollback_selection','immutable_history','forced_failure_atomicity','concurrency_one_winner','independent_confirmation','missing_fields_preserve_previous_Game_state','Real_and_protected_fields_unchanged'],indexes,constraints,protectedHashBefore:before,protectedHashAfter:await protectedHash(),productionWrites:0}
 await fs.writeFile(path.join(root,`receipt-${database}.json`),JSON.stringify(receipt,null,2));await fs.writeFile(path.join(root,'receipt.json'),JSON.stringify(receipt,null,2));console.log(JSON.stringify(receipt))
}finally{await db.$disconnect();await pg.end()}
