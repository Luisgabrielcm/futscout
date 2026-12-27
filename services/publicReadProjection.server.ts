import { createPublicRootProofMemo } from '../lib/publicRootProofMemo'
import 'server-only'
import { cache } from 'react'
import { AsyncLocalStorage } from 'node:async_hooks'
import { unstable_cache } from 'next/cache'
import { prisma } from '../lib/prisma'
import { Prisma } from '../app/generated/prisma/client'
import type { PoolClient } from 'pg'
import { createPublicProjectionReader, publicReadRevision, publicReadHash, publicReadRecord, publicReadValue, type PublicReadRecord, type PublicReadRevision } from '../lib/publicReadProjection'
import { decodePublicRead, encodePublicRead } from '../lib/publicReadCodec'
import {futureReadQueue,keyedFutureReadQueue} from '../lib/publicReadRevisionQueue'
import {prefetchPublicRecords,verifiedPrefetchProof,type PublicBlockProof} from '../lib/publicReadPrefetch'

type Compilation = { revision: PublicReadRevision; records: Map<string, { kind: string; input: string; record: PublicReadRecord; revision: string }>; pending: Map<string, Promise<unknown>>; skipped: string[]; healthy: boolean }
const rootProofMemo = createPublicRootProofMemo()
const compilation = new AsyncLocalStorage<Compilation>()
const scopes = new AsyncLocalStorage<PublicReadRevision>()
const entries = new AsyncLocalStorage<PublicReadRevision>()
const health = new AsyncLocalStorage<{ healthy: boolean }>()
const validity = new AsyncLocalStorage<{ until: number }>()
const prefetched = new AsyncLocalStorage<{revision:string;kind:string;records:Map<string,PublicReadRecord|null>}>()
/** Reuse authentication certificates only inside a source-bookended public read. */
export function publicRootProofScope() { return Boolean(scopes.getStore()||compilation.getStore()) }
export function publicReadScopeRevision() { return compilation.getStore()?.revision??scopes.getStore()??null }
export function publicReadCompiling() { return Boolean(compilation.getStore()) }
function observeExpiry(date: Date) {
  const state=validity.getStore(),until=date.getTime()
  if(state&&Number.isFinite(until))state.until=Math.min(state.until,until)
}
export function markPublicReadUncacheable() {
  const state = health.getStore(); if (state) state.healthy = false
  const run = compilation.getStore(); if (run) run.healthy = false
}

type RevisionRows={ namespace: string; schema_version: number; sources: unknown; structure: string; covered: boolean }[]
const sourceRevisionSql = Prisma.sql`
    SELECT m.namespace::text,m.schema_version,COALESCE((SELECT jsonb_object_agg(e.source_table,jsonb_build_array(e.high,e.n))
      FROM (SELECT source_table,max(id)::text high,count(*)::text n FROM futscout_read.source_event GROUP BY source_table) e),'{}'::jsonb) sources,
      COALESCE((SELECT md5(string_agg(n.nspname||'.'||c.relname||':'||c.oid::text||':'||a.attnum::text||':'||a.attname||':'||a.atttypid::text||':'||a.atttypmod::text||':'||a.attnotnull::text,',' ORDER BY n.nspname,c.relname,a.attnum))
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
        WHERE c.relkind IN ('r','p') AND n.nspname NOT LIKE 'pg_%' AND n.nspname NOT IN ('information_schema','futscout_catalog')
        AND NOT(n.nspname='futscout_read' AND c.relname IN ('source_event','source_metadata','public_projection'))),'') ||
      COALESCE((SELECT md5(string_agg(d.definition,',' ORDER BY d.identity)) FROM (
        SELECT 'view:'||c.oid::text identity,pg_get_viewdef(c.oid,true) definition FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
          WHERE c.relkind IN ('v','m') AND n.nspname NOT LIKE 'pg_%' AND n.nspname NOT IN ('information_schema','futscout_catalog')
        UNION ALL
        SELECT 'function:'||p.oid::text,pg_get_functiondef(p.oid) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
          WHERE p.prokind='f' AND n.nspname NOT LIKE 'pg_%' AND n.nspname NOT IN ('information_schema','futscout_catalog')
      ) d),'') structure,
      NOT EXISTS(SELECT 1 FROM futscout_read.public_source_tables c
        WHERE NOT EXISTS(SELECT 1 FROM pg_trigger t WHERE t.tgrelid=c.oid AND t.tgname='futscout_public_source_changed'
          AND NOT t.tgisinternal AND t.tgenabled='O')
        OR c.scoped AND NOT EXISTS(SELECT 1 FROM pg_trigger t WHERE t.tgrelid=c.oid AND t.tgname='futscout_public_row_changed'
          AND NOT t.tgisinternal AND t.tgenabled='O')) covered
    FROM futscout_read.source_metadata m WHERE m.id=1`
const sharedRevisionRows=futureReadQueue(()=>prisma.$queryRaw<RevisionRows>(sourceRevisionSql))
const sharedScopedRows=keyedFutureReadQueue<{sources:unknown;relevant:unknown}[]>()

export async function currentPublicReadRevision(db?: Pick<PoolClient,'query'>): Promise<PublicReadRevision | null> {
  if (process.env.FUTSCOUT_PUBLIC_PROJECTION_READS !== '1') return null
  if (process.env.FUTSCOUT_PREVIEW_SCHEMA) return null
  const build = process.env.VERCEL_DEPLOYMENT_ID ?? process.env.FUTSCOUT_PUBLIC_READ_BUILD_ID
  if (!build) return null
  let rows:RevisionRows
  // Caller-owned transactions retain their own snapshot and visibility.
  try { rows = db ? (await db.query(sourceRevisionSql.text,sourceRevisionSql.values)).rows : await sharedRevisionRows() } catch (error) {
    const text = error instanceof Error ? error.message : ''
    if (/source_(metadata|event|tables).*does not exist|relation.*source_(metadata|event|tables)/.test(text)) return null
    throw error
  }
  const row = rows[0]
  if (!row || row.schema_version !== 2 || !row.covered) return null
  return publicReadRevision(row.namespace, [row.structure, row.sources], build, new Date())
}

const requestRevision = cache(currentPublicReadRevision)
export const publicReadVersion = async () => (await requestRevision())?.token ?? null

async function storedRecord(revision: string, kind: string, input: string) {
  const batch=prefetched.getStore()
  if(batch?.revision===revision&&batch.kind===kind&&batch.records.has(input))return batch.records.get(input)??null
  const [record] = await prisma.$queryRaw<{ payload: string; digest: string; validUntil: string }[]>`
    SELECT payload,payload_digest AS digest,
      to_char(valid_until AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "validUntil"
    FROM futscout_read.public_projection
    WHERE revision=${revision} AND kind=${kind} AND input_hash=${input}`
  return record ?? null
}

/** Fixed membership-block reader only. This is not a remote query interface. */
async function preparedMembershipRecords(inputs:readonly string[],revision:string){
  const kind='membership:directory-block'
  return prefetchPublicRecords(inputs,async keys=>prisma.$queryRaw<(PublicReadRecord&{input:string})[]>`
    SELECT input_hash AS input,payload,payload_digest AS digest,
      to_char(valid_until AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "validUntil"
    FROM futscout_read.public_projection
    WHERE revision=${revision} AND kind=${kind} AND input_hash=ANY(${keys}::text[])`)
}
export function compiledMembershipProof(args:readonly (readonly [string,number])[]):PublicBlockProof[]|null{
  const run=compilation.getStore();if(!run)return null
  const proof:PublicBlockProof[]=[]
  for(const value of args){const input=publicReadHash(encodePublicRead(value)),entry=run.records.get(`${run.revision.token}:membership:directory-block:${input}`);if(!entry)return null;proof.push({input,digest:entry.record.digest})}
  return proof
}
export async function captureCompiledMembership(proof:readonly PublicBlockProof[]):Promise<boolean>{
  const run=compilation.getStore(),kind='membership:directory-block';if(!run||!proof.length)return false
  const records=await preparedMembershipRecords(proof.map(row=>row.input),run.revision.token)
  const captured=verifiedPrefetchProof(records,proof,new Date());if(!captured)return false
  for(const {input,record} of captured){observeExpiry(new Date(record.validUntil));run.records.set(`${run.revision.token}:${kind}:${input}`,{revision:run.revision.token,kind,input,record})}
  return true
}
export async function withPreparedMembershipBlocks<T>(args:readonly (readonly [string,number])[],compute:()=>Promise<T>):Promise<T>{
  const revision=publicReadScopeRevision(),kind='membership:directory-block'
  if(!revision)return compute()
  const inputs=args.map(value=>publicReadHash(encodePublicRead(value)))
  const records=await preparedMembershipRecords(inputs,revision.token)
  return prefetched.run({revision:revision.token,kind,records},compute)
}

const read = createPublicProjectionReader({
  revision: async () => entries.getStore() ?? compilation.getStore()?.revision ?? scopes.getStore() ?? requestRevision(),
  freshRevision: currentPublicReadRevision,
  cacheable: () => health.getStore()?.healthy !== false,
  observeExpiry,
  now: () => new Date(),
  stored: storedRecord,
  shared: async (key, fill) => {
    return unstable_cache(fill, ['public-read-v1', key], { revalidate: false, tags: ['public-read-v1'] })()
  },
})

/** Player-owned changes invalidate dependent profiles, while global sources remain dependencies. */
export async function scopedPublicReadRevision(base: PublicReadRevision, kind: string, args: unknown): Promise<PublicReadRevision> {
  if (!['player:game','player:real','economics:manual','economics:research','economics:career','statistics:players','players:selected','squads:members'].includes(kind)) return base
  if (!Array.isArray(args)) return base
  const requested: unknown = ['player:game','player:real','economics:career'].includes(kind) ? [args[0]] : args[0]
  if (!Array.isArray(requested) || !requested.length || requested.length > 200 || requested.some(v => typeof v !== 'string')) return base
  const ids = [...new Set(requested as string[])].sort()
  const [row] = await sharedScopedRows(publicReadHash(JSON.stringify([base.token,ids])),()=>prisma.$queryRaw<{ sources: unknown; relevant: unknown }[]>`
    WITH players AS MATERIALIZED (
      SELECT p.id,p."externalId" FROM public."Player" p
      WHERE p.id::text=ANY(${ids}::text[]) OR p.slug=ANY(${ids}::text[]) OR p."externalId"=ANY(${ids}::text[])
    ), wanted AS (
      SELECT 'player:'||p.id::text AS key FROM players p
      UNION SELECT 'ea:'||p."externalId" FROM players p
      UNION SELECT 'ea:'||v FROM unnest(${ids}::text[]) v
      UNION SELECT 'slug:'||v FROM unnest(${ids}::text[]) v
      UNION SELECT 'player:'||v FROM unnest(${ids}::text[]) v
    ), relevant AS (
      SELECT source_table,max(id)::text high,count(*)::text n FROM futscout_read.source_event
      WHERE scope_keys='{}'::text[] OR scope_keys && ARRAY(SELECT key FROM wanted WHERE key IS NOT NULL)
      GROUP BY source_table
    ), all_sources AS (SELECT source_table,max(id)::text high,count(*)::text n FROM futscout_read.source_event GROUP BY source_table)
    SELECT COALESCE((SELECT jsonb_object_agg(source_table,jsonb_build_array(high,n)) FROM all_sources),'{}'::jsonb) sources,
      COALESCE((SELECT jsonb_object_agg(source_table,jsonb_build_array(high,n)) FROM relevant),'{}'::jsonb) relevant`)
  const [structure] = decodePublicRead<unknown[]>(base.sources)
  if (!row || encodePublicRead([structure,row.sources]) !== base.sources) throw Error('PUBLIC_READ_SOURCE_CHANGED')
  return { ...publicReadRevision(base.namespace,[structure,row.relevant],base.build,new Date(base.day+'T00:00:00Z')), basis: base.token }
}

/** Shared by all public readers, never by transaction-owned or administrative reads. */
export async function projectPublicRead<T>(kind: string, args: unknown, compute: () => Promise<T>, deadline?: (value: T) => Date | undefined): Promise<T> {
  const parent=validity.getStore(),own={until:Infinity}
  return validity.run(own,async()=>{
    const effective=(value:T)=>{
      const explicit=deadline?.(value)
      const until=Math.min(own.until,explicit?.getTime()??Infinity)
      return Number.isFinite(until)?new Date(until):undefined
    }
    const revision = publicReadScopeRevision()
    let value: T
    if (kind === 'membership:root-proof' && revision && !publicReadCompiling()) {
      const proof = await rootProofMemo.read(revision.token + ':' + publicReadHash(encodePublicRead(args)), async () => {
        const value = await projectPublicReadWithRetry(kind,args,compute,effective)
        return { value, until: own.until }
      }, proof => Date.now() < proof.until)
      own.until = Math.min(own.until, proof.until)
      value = proof.value
    } else value = await projectPublicReadWithRetry(kind,args,compute,effective)
    if(parent)parent.until=Math.min(parent.until,own.until)
    return value
  })
}

async function projectPublicReadWithRetry<T>(kind: string, args: unknown, compute: () => Promise<T>, deadline?: (value: T) => Date | undefined): Promise<T> {
  const nested = Boolean(scopes.getStore() || compilation.getStore())
  try { return await projectPublicReadAttempt(kind,args,compute,deadline) }
  catch (error) {
    if (!nested && error instanceof Error && error.message === 'PUBLIC_READ_SOURCE_CHANGED') {
      const next = await currentPublicReadRevision()
      // Retry the whole read once, never independent children from mixed versions.
      return next ? scopes.run(next,()=>projectPublicReadAttempt(kind,args,compute,deadline)) : compute()
    }
    throw error
  }
}

async function projectPublicReadAttempt<T>(kind: string, args: unknown, compute: () => Promise<T>, deadline?: (value: T) => Date | undefined): Promise<T> {
  const base = compilation.getStore()?.revision ?? scopes.getStore() ?? await requestRevision()
  if (!base) return compute()
  const revision = await scopedPublicReadRevision(base,kind,args)
  const run = compilation.getStore()
  if (run) {
    const input = publicReadHash(encodePublicRead(args)), key = `${revision.token}:${kind}:${input}`
    let pending = run.pending.get(key)
    if (!pending) {
      pending = (async () => {
        const existing = await storedRecord(revision.token,kind,input)
        const prepared = existing && publicReadValue<T>(existing,new Date())
        if (existing && prepared) {
          observeExpiry(new Date(existing.validUntil))
          run.records.set(key,{kind,input,record:existing,revision:revision.token})
          return prepared.value
        }
        const value = await compute()
        const expires=deadline?.(value)
        if(expires)observeExpiry(expires)
        try {
          const record = publicReadRecord(value, new Date(), expires)
          if (Date.parse(record.validUntil)>Date.now()&&Buffer.byteLength(JSON.stringify(record)) <= 1_800_000) {
            observeExpiry(new Date(record.validUntil))
            run.records.set(key, { kind, input, record, revision: revision.token })
          }
          else run.skipped.push(kind)
        } catch { run.skipped.push(kind) }
        return value
      })()
      run.pending.set(key, pending)
    }
    const value=await pending as T
    const prepared=run.records.get(key)
    if(prepared)observeExpiry(new Date(prepared.record.validUntil))
    return value
  }
  const prepared = prefetched.getStore()
  if (prepared?.revision === revision.token && prepared.kind === kind) {
    const record = prepared.records.get(publicReadHash(encodePublicRead(args)))
    const value = record && publicReadValue<T>(record, new Date())
    if (value) { observeExpiry(new Date(record!.validUntil)); return value.value }
  }
  return rootProofMemo.run(() => health.run(health.getStore() ?? { healthy: true }, () => scopes.run(base, () => entries.run(revision, () => read(kind, args, compute, deadline)))))
}

export async function collectPublicReadProjections<T>(compute: () => Promise<T>) {
  const revision = await currentPublicReadRevision()
  if (!revision) throw Error('PUBLIC_READ_COMPILATION_DISABLED')
  const run: Compilation = { revision, records: new Map(), pending: new Map(), skipped: [], healthy: true }
  const value = await compilation.run(run, compute)
  if ((await currentPublicReadRevision())?.token !== revision.token) throw Error('PUBLIC_READ_COMPILATION_RACED')
  if (!run.healthy) throw Error('PUBLIC_READ_COMPILATION_DEGRADED')
  return { revision, records: [...run.records.values()], skipped: run.skipped, value }
}

export function publicReadTemporalDeadline(value: unknown): Date | undefined {
  let limit = Infinity
  function visit(v: unknown, depth = 0) {
    if (!v || typeof v !== 'object' || depth > 12 || v instanceof Date) return
    if (Array.isArray(v)) { for (const row of v) visit(row, depth + 1); return }
    const row = v as Record<string, unknown>
    if (row.final !== true && row.fetchedAt) {
      const time = new Date(row.fetchedAt as string).getTime()
      if (Number.isFinite(time)) limit = Math.min(limit, time + 48 * 60 * 60 * 1000)
    }
    for (const child of Object.values(row)) visit(child, depth + 1)
  }
  visit(value)
  return Number.isFinite(limit) ? new Date(limit) : undefined
}
