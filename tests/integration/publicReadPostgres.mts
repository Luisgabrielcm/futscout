import assert from 'node:assert/strict'
import fs from 'node:fs'
import pg from 'pg'
import { AsyncLocalStorage } from 'node:async_hooks'
import { Prisma } from '../../app/generated/prisma/client'
import { loadCatalogModule } from '../helpers/loadCatalogModule'
import * as projection from '../../lib/publicReadProjection'
import * as codec from '../../lib/publicReadCodec'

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
await db.query(fs.readFileSync('prisma/migrations/20261225090000_public_read_projections/migration.sql', 'utf8'))
process.env.DATABASE_URL = url.toString()
delete process.env.DIRECT_URL
process.env.FUTSCOUT_PUBLIC_PROJECTION_READS = '1'
process.env.FUTSCOUT_PUBLIC_READ_BUILD_ID = 'isolated-public-reader-test'
delete process.env.VERCEL_DEPLOYMENT_ID
delete process.env.VERCEL_ENV
// Execute the exact service SQL against PostgreSQL. Next's server-only/cache
// imports are supplied explicitly, as in the existing offline domain fixtures.
const { currentPublicReadRevision, scopedPublicReadRevision } = loadCatalogModule<typeof import('../../services/publicReadProjection.server')>('services/publicReadProjection.server.ts', {
  'server-only': {}, 'react': { cache: (fn: unknown) => fn }, 'next/cache': { unstable_cache: (fn: unknown) => fn },
  'node:async_hooks': { AsyncLocalStorage }, '../lib/publicReadProjection': projection, '../lib/publicReadCodec': codec,
  '../lib/prisma': { prisma: { $queryRaw: async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const sql = Prisma.sql(strings, ...values as Parameters<typeof Prisma.sql>[1][])
    return (await db.query(sql.text, sql.values)).rows
  } } },
}, { process: { env: { FUTSCOUT_PUBLIC_PROJECTION_READS: '1', FUTSCOUT_PUBLIC_READ_BUILD_ID: 'isolated-public-reader-test' } } })
const events = async () => (await db.query("SELECT max(id)::text high,count(*)::int n FROM futscout_read.source_event WHERE source_table='public.\"Player\"'")).rows[0]
const started = Date.now()
try {
  const baseline = await currentPublicReadRevision(); assert(baseline)
  const playerA = await scopedPublicReadRevision(baseline,'player:game',['a'])
  await a.query('BEGIN'); await a.query('UPDATE public."Player" SET name=\'A1\' WHERE id=\'a\'')
  await b.query('BEGIN'); await b.query('UPDATE public."Player" SET name=\'B1\' WHERE id=\'b\''); await b.query('COMMIT')
  const laterCommit = await currentPublicReadRevision(), e1 = await events()
  assert.notEqual(laterCommit?.token, baseline.token)
  assert.equal((await scopedPublicReadRevision(laterCommit!,'player:game',['a'])).token,playerA.token)
  await a.query('COMMIT')
  const earlierCommit = await currentPublicReadRevision(), e2 = await events()
  assert.equal(e1.high, e2.high); assert.equal(e2.n, e1.n + 1)
  assert.notEqual(earlierCommit?.token, laterCommit?.token)
  assert.notEqual((await scopedPublicReadRevision(earlierCommit!,'player:game',['a'])).token,playerA.token)
  await assert.rejects(scopedPublicReadRevision(baseline,'player:game',['a']),/SOURCE_CHANGED/)
  await a.query('BEGIN'); await a.query('UPDATE public."Player" SET name=\'discard\' WHERE id=\'a\''); await a.query('ROLLBACK')
  assert.equal((await currentPublicReadRevision())?.token, earlierCommit?.token)
  await db.query('CREATE TABLE public."NewSource"(id integer PRIMARY KEY)')
  assert.equal(await currentPublicReadRevision(), null, 'Unregistered sources must disable cache reuse')
  await db.query('INSERT INTO public."NewSource" VALUES(1)')
  await db.query('SELECT futscout_read.register_public_sources()')
  const registered = await currentPublicReadRevision(); assert(registered)
  assert.notEqual(registered.token, earlierCommit?.token)
  await db.query('ALTER TABLE public."NewSource" ADD COLUMN future_field text')
  assert.notEqual((await currentPublicReadRevision())?.token, registered.token)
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
  const receipt = { database: name, isolated: true, elapsedMs: Date.now() - started, outOfOrderCommits: true, rollback: true,
    newSourceCoverage: true, schemaChanges: true, appendOnly: true, projectionWritesDoNotInvalidate: true, pass: true }
  fs.writeFileSync('../../audit/output/public-projections-implementation/postgres-isolation.json', JSON.stringify(receipt, null, 2))
  console.log(JSON.stringify(receipt))
} finally {
  await a.query('ROLLBACK').catch(() => {}); await b.query('ROLLBACK').catch(() => {})
  await Promise.all([db.end(), a.end(), b.end()])
}
