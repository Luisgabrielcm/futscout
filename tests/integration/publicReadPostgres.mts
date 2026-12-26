import assert from 'node:assert/strict'
import fs from 'node:fs'
import pg from 'pg'
import { PrismaPg } from '@prisma/adapter-pg'
import { AsyncLocalStorage } from 'node:async_hooks'
import { PrismaClient } from '../../app/generated/prisma/client'
import { loadCatalogModule } from '../helpers/loadCatalogModule'
import * as projection from '../../lib/publicReadProjection'
import * as codec from '../../lib/publicReadCodec'
import {futureReadQueue,keyedFutureReadQueue} from '../../lib/publicReadRevisionQueue'
import * as prefetch from '../../lib/publicReadPrefetch'

// A new, named disposable database. No inherited DSN or Production credentials.
const adminUrl = 'postgresql://perf@127.0.0.1:55438/perf_catalog_utf8'
const name = 'futscout_public_read_lab_' + Date.now()
assert(/^futscout_public_read_lab_\d+$/.test(name))
const admin = new pg.Client({ connectionString: adminUrl, connectionTimeoutMillis: 4000 })
await admin.connect()
const { rows: [guard] } = await admin.query("SELECT current_database() db,inet_server_addr()::text host,inet_server_port() port")
assert.deepEqual(guard, { db: 'perf_catalog_utf8', host: '127.0.0.1/32', port: 55438 })
await admin.query(`CREATE DATABASE "${name}"`)
await admin.end()
const url = new URL(adminUrl); url.pathname = '/' + name
const db = new pg.Client({ connectionString: url.toString() }), a = new pg.Client({ connectionString: url.toString() }), b = new pg.Client({ connectionString: url.toString() })
await Promise.all([db.connect(), a.connect(), b.connect()])
await db.query('CREATE TABLE public."Player"(id text PRIMARY KEY,name text NOT NULL,slug text,"externalId" text); INSERT INTO public."Player" VALUES(\'a\',\'A\',\'a\',\'1\'),(\'b\',\'B\',\'b\',\'2\')')
await db.query('CREATE TABLE public."PlayerClubContextSelection"("playerId" text PRIMARY KEY,version integer); INSERT INTO public."PlayerClubContextSelection" VALUES(\'b\',1)')
await db.query(fs.readFileSync('prisma/migrations/20261225090000_public_read_projections/migration.sql', 'utf8'))
process.env.DATABASE_URL = url.toString()
const realPrisma=new PrismaClient({adapter:new PrismaPg({connectionString:url.toString(),max:2})})
delete process.env.DIRECT_URL
process.env.FUTSCOUT_PUBLIC_PROJECTION_READS = '1'
process.env.FUTSCOUT_PUBLIC_READ_BUILD_ID = 'isolated-public-reader-test'
delete process.env.VERCEL_DEPLOYMENT_ID
delete process.env.VERCEL_ENV
// Execute the exact service SQL against PostgreSQL. Next's server-only/cache
// imports are supplied explicitly, as in the existing offline domain fixtures.
const cacheRecords = new Map<string,Promise<unknown>>()
const { currentPublicReadRevision, scopedPublicReadRevision, projectPublicRead, collectPublicReadProjections } = loadCatalogModule<typeof import('../../services/publicReadProjection.server')>('services/publicReadProjection.server.ts', {
  '../lib/publicReadRevisionQueue':{futureReadQueue,keyedFutureReadQueue},
  '../lib/publicReadPrefetch':prefetch,
  'server-only': {}, 'react': { cache: (fn: unknown) => fn }, 'next/cache': { unstable_cache: (fn:()=>Promise<unknown>,parts:string[]) => async()=> {
    const key=parts.join(':')
    if(!cacheRecords.has(key))cacheRecords.set(key,fn().catch(error=>{cacheRecords.delete(key);throw error}))
    return cacheRecords.get(key)
  } },
  'node:async_hooks': { AsyncLocalStorage }, '../lib/publicReadProjection': projection, '../lib/publicReadCodec': codec,
  '../lib/prisma': { prisma: realPrisma },
}, { Error, Buffer, process: { env: { FUTSCOUT_PUBLIC_PROJECTION_READS: '1', FUTSCOUT_PUBLIC_READ_BUILD_ID: 'isolated-public-reader-test' } } })
const events = async () => (await db.query("SELECT max(id)::text high,count(*)::int n FROM futscout_read.source_event WHERE source_table='public.\"Player\"'")).rows[0]
const started = Date.now()
try {
  const baseline = await currentPublicReadRevision(); assert(baseline)
  const playerA = await scopedPublicReadRevision(baseline,'player:game',['a'])
  const eaPlayerA = await scopedPublicReadRevision(baseline,'economics:career',['1'])
  await a.query('BEGIN'); await a.query('UPDATE public."Player" SET name=\'A1\' WHERE id=\'a\'')
  await b.query('BEGIN'); await b.query('UPDATE public."Player" SET name=\'B1\' WHERE id=\'b\''); await b.query('COMMIT')
  const laterCommit = await currentPublicReadRevision(), e1 = await events()
  assert.notEqual(laterCommit?.token, baseline.token)
  assert.equal((await scopedPublicReadRevision(laterCommit!,'player:game',['a'])).token,playerA.token)
  assert.equal((await scopedPublicReadRevision(laterCommit!,'economics:career',['1'])).token,eaPlayerA.token)
  await a.query('COMMIT')
  const earlierCommit = await currentPublicReadRevision(), e2 = await events()
  assert.equal(e1.high, e2.high); assert.equal(e2.n, e1.n + 1)
  assert.notEqual(earlierCommit?.token, laterCommit?.token)
  assert.notEqual((await scopedPublicReadRevision(earlierCommit!,'player:game',['a'])).token,playerA.token)
  assert.notEqual((await scopedPublicReadRevision(earlierCommit!,'economics:career',['1'])).token,eaPlayerA.token,'EA-ID readers must invalidate when the authoritative player changes')
  await assert.rejects(scopedPublicReadRevision(baseline,'player:game',['a']),/SOURCE_CHANGED/)
  await a.query('BEGIN'); await a.query('UPDATE public."Player" SET name=\'discard\' WHERE id=\'a\''); await a.query('ROLLBACK')
  assert.equal((await currentPublicReadRevision())?.token, earlierCommit?.token)
  const beforeRootChange = await scopedPublicReadRevision(earlierCommit!,'player:game',['a'])
  await db.query('UPDATE public."PlayerClubContextSelection" SET version=2 WHERE "playerId"=\'b\'')
  const rootChanged = await currentPublicReadRevision(); assert(rootChanged)
  assert.notEqual((await scopedPublicReadRevision(rootChanged,'player:game',['a'])).token,beforeRootChange.token,'A signed root depends on every member, not only the displayed player')
  await db.query('CREATE TABLE public."NewSource"(id integer PRIMARY KEY)')
  assert.equal(await currentPublicReadRevision(), null, 'Unregistered sources must disable cache reuse')
  await db.query('INSERT INTO public."NewSource" VALUES(1)')
  await db.query('SELECT futscout_read.register_public_sources()')
  const registered = await currentPublicReadRevision(); assert(registered)
  assert.notEqual(registered.token, earlierCommit?.token)
  await db.query('ALTER TABLE public."NewSource" ADD COLUMN future_field text')
  assert.notEqual((await currentPublicReadRevision())?.token, registered.token)
  await db.query('CREATE VIEW public.future_projection AS SELECT id FROM public."NewSource"')
  const beforeViewChange=await currentPublicReadRevision()
  await db.query('CREATE OR REPLACE VIEW public.future_projection AS SELECT id FROM public."NewSource" WHERE id>0')
  assert.notEqual((await currentPublicReadRevision())?.token,beforeViewChange?.token)
  await db.query("CREATE FUNCTION public.future_rule() RETURNS integer LANGUAGE sql AS 'SELECT 1'")
  const beforeRuleChange=await currentPublicReadRevision()
  await db.query("CREATE OR REPLACE FUNCTION public.future_rule() RETURNS integer LANGUAGE sql AS 'SELECT 2'")
  assert.notEqual((await currentPublicReadRevision())?.token,beforeRuleChange?.token)
  await db.query('CREATE SCHEMA future_business; CREATE TABLE future_business.evidence(id integer PRIMARY KEY)')
  assert.equal(await currentPublicReadRevision(), null)
  await db.query('SELECT futscout_read.register_public_sources()')
  const future = await currentPublicReadRevision(); assert(future)
  await db.query('INSERT INTO future_business.evidence VALUES(1)')
  assert.notEqual((await currentPublicReadRevision())?.token, future.token)
  await assert.rejects(db.query('DELETE FROM futscout_read.source_event'), /APPEND_ONLY/)
  const beforeProjection = await currentPublicReadRevision()
  await db.query(`INSERT INTO futscout_read.public_projection(revision,kind,input_hash,payload,payload_digest,valid_until)
    VALUES($1,'test',$1,'{}',$1,now()+interval '1 day')`, ['a'.repeat(64)])
  assert.equal((await currentPublicReadRevision())?.token, beforeProjection?.token, 'Materializing read results must not invalidate the sources')
  const beforePrivateCommit=await currentPublicReadRevision(b)
  await db.query('BEGIN');await db.query('UPDATE public."Player" SET name=\'pending-private\' WHERE id=\'a\'')
  assert.notEqual((await currentPublicReadRevision(db))?.token,beforePrivateCommit?.token)
  assert.equal((await currentPublicReadRevision(b))?.token,beforePrivateCommit?.token)
  await db.query('ROLLBACK')
  assert.equal((await currentPublicReadRevision(b))?.token,beforePrivateCommit?.token)
  let builds=0
  const computed=()=>Promise.resolve({n:++builds,missing:null,date:new Date('2026-12-25T01:02:03Z')})
  const first=await projectPublicRead('test:database',['fixture'],computed)
  const again=await projectPublicRead('test:database',['fixture'],computed)
  assert.equal(first.n,1);assert.equal(again.n,1);assert.equal(builds,1)
  await db.query('UPDATE public."Player" SET name=\'refreshed\' WHERE id=\'a\'')
  assert.equal((await projectPublicRead('test:database',['fixture'],computed)).n,2)
  let raced=0
  await projectPublicRead('test:retry',['fixture'],async()=>{
    raced++;if(raced===1)await db.query('UPDATE public."Player" SET name=\'race\' WHERE id=\'a\'')
    return {n:raced}
  })
  assert.equal(raced,2,'A source race retries the whole public reader exactly once')
  const prepared=await collectPublicReadProjections(()=>projectPublicRead('test:prepared',['fixture'],computed))
  assert.equal(prepared.records.length,1)
  const entry=prepared.records[0], record=entry.record
  await db.query('INSERT INTO futscout_read.public_projection(revision,kind,input_hash,payload,payload_digest,valid_until) VALUES($1,$2,$3,$4,$5,$6)',
    [entry.revision,entry.kind,entry.input,record.payload,record.digest,record.validUntil])
  cacheRecords.clear()
  const restored=await projectPublicRead('test:prepared',['fixture'],async()=>{throw Error('SOURCE_MUST_NOT_BE_REBUILT')})
  assert.equal((restored as typeof first).n,3)
  assert.equal((restored as typeof first).date.toISOString(),first.date.toISOString())
  const resumed=await collectPublicReadProjections(()=>projectPublicRead('test:prepared',['fixture'],async()=>{throw Error('SOURCE_MUST_NOT_BE_REBUILT')}))
  assert.equal(resumed.records[0].record.validUntil,record.validUntil,'Driver timezone conversion must not change the immutable manifest expiry')
  const expires=new Date(Date.now()+60000)
  const temporal=await collectPublicReadProjections(()=>projectPublicRead('test:parent',['temporal'],()=>
    projectPublicRead('test:child',['temporal'],async()=>({available:true}),()=>expires)))
  const child=temporal.records.find(row=>row.kind==='test:child')!,parent=temporal.records.find(row=>row.kind==='test:parent')!
  assert.equal(parent.record.validUntil,child.record.validUntil,'A prepared parent cannot outlive a time-sensitive child')
  await db.query('INSERT INTO futscout_read.public_projection(revision,kind,input_hash,payload,payload_digest,valid_until) VALUES($1,$2,$3,$4,$5,$6)',
    [child.revision,child.kind,child.input,child.record.payload,child.record.digest,child.record.validUntil])
  const temporalResume=await collectPublicReadProjections(()=>projectPublicRead('test:parent',['resumed-temporal'],()=>
    projectPublicRead('test:child',['temporal'],async()=>{throw Error('TEMPORAL_CHILD_MUST_REUSE_PREPARATION')},()=>expires)))
  assert.equal(temporalResume.records.find(row=>row.kind==='test:parent')!.record.validUntil,child.record.validUntil,
    'Stored child validity must propagate without recomputing its source')
  const {pruneExpiredPublicReadProjections}=await import('../../lib/publicReadRetention')
  const {persistPublicReadBatch}=await import('../../lib/publicReadPersistence')
  const bulk=Array.from({length:17},(_,i)=>({revision:entry.revision,kind:'bulk:fixture',input:String(i).padStart(64,'0'),record}))
  await persistPublicReadBatch(db,bulk);await persistPublicReadBatch(db,bulk)
  const {rows:[bulkCount]}=await db.query(`SELECT count(*)::int n FROM futscout_read.public_projection WHERE kind='bulk:fixture'`)
  assert.equal(bulkCount.n,17,'Bulk preparation remains idempotent')
  const fresh={...bulk[0],input:'f'.repeat(64)}
  await db.query('BEGIN')
  await assert.rejects(persistPublicReadBatch(db,[fresh,{...bulk[0],record:{...record,digest:'e'.repeat(64)}}]),/NONDETERMINISTIC/)
  await db.query('ROLLBACK')
  const {rows:[rolledBulk]}=await db.query(`SELECT count(*)::int n FROM futscout_read.public_projection WHERE kind='bulk:fixture' AND input_hash=$1`,[fresh.input])
  assert.equal(rolledBulk.n,0,'A conflicting digest must roll back new records in the caller transaction')
  const beforePrune=await currentPublicReadRevision()
  await db.query(`INSERT INTO futscout_read.public_projection(revision,kind,input_hash,payload,payload_digest,valid_until)
    SELECT repeat('c',64),'retention-fixture',repeat(md5(i::text),2),'{}',repeat('d',64),now()-interval '4 days' FROM generate_series(1,201) i`)
  await db.query(`INSERT INTO futscout_read.public_projection(revision,kind,input_hash,payload,payload_digest,valid_until)
    VALUES(repeat('c',64),'retention-recent',repeat('e',64),'{}',repeat('d',64),now()-interval '1 day')`)
  await b.query('BEGIN')
  await b.query(`SELECT 1 FROM futscout_read.public_projection WHERE kind='retention-fixture' AND input_hash=repeat(md5('1'),2) FOR UPDATE`)
  assert.equal(await pruneExpiredPublicReadProjections(db),200,'Pruning is bounded and skips another transaction\'s locks')
  await b.query('COMMIT')
  assert.equal(await pruneExpiredPublicReadProjections(db),1)
  const {rows:[retained]}=await db.query(`SELECT count(*)::int n FROM futscout_read.public_projection WHERE kind='retention-recent'`)
  assert.equal(retained.n,1,'Recently expired cache and active preparation must remain untouched')
  assert.equal((await currentPublicReadRevision())?.token,beforePrune?.token,'Pruning cache never changes the source generation')
  const receipt = { database: name, isolated: true, elapsedMs: Date.now() - started, outOfOrderCommits: true, rollback: true,
    newSourceCoverage: true, schemaChanges: true, appendOnly: true, projectionWritesDoNotInvalidate: true,
    authenticatedRootIsGlobal:true,eaIdentityScopedInvalidation:true,transactionOwnedRevision:true,sourceRaceRetry:true,preparedResultRestored:true,sharedAdapterReuse:true,realPrismaDriver:true,boundedCacheRetention:true,pass: true }
  fs.writeFileSync('../../audit/output/public-projections-implementation/postgres-isolation.json', JSON.stringify(receipt, null, 2))
  console.log(JSON.stringify(receipt))
} finally {
  await a.query('ROLLBACK').catch(() => {}); await b.query('ROLLBACK').catch(() => {})
  await Promise.all([db.end(), a.end(), b.end(),realPrisma.$disconnect()])
}
