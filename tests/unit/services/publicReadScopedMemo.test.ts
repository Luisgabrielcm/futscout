import test from 'node:test'
import assert from 'node:assert/strict'
import { AsyncLocalStorage } from 'node:async_hooks'
import * as React from 'react'
import { Prisma } from '../../../app/generated/prisma/client'
import * as projection from '../../../lib/publicReadProjection'
import * as codec from '../../../lib/publicReadCodec'
import * as queue from '../../../lib/publicReadRevisionQueue'
import * as prefetch from '../../../lib/publicReadPrefetch'
import * as memo from '../../../lib/publicRootProofMemo'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'

function fixture() {
  const counts = { shared: 0, computed: 0 }; let source = 1
  const blocks = new Map<string, projection.PublicReadRecord>()
  const service = loadCatalogModule<typeof import('../../../services/publicReadProjection.server')>('services/publicReadProjection.server.ts', {
    'server-only': {}, react: React, 'node:async_hooks': { AsyncLocalStorage },
    'next/cache': { unstable_cache: (fill: () => Promise<unknown>) => async () => { counts.shared++; return fill() } },
    '../app/generated/prisma/client': { Prisma }, '../lib/publicReadProjection': projection,
    '../lib/publicReadCodec': codec, '../lib/publicReadRevisionQueue': queue, '../lib/publicReadPrefetch': prefetch,
    '../lib/publicRootProofMemo': memo,
    '../lib/prisma': { prisma: { $queryRaw: async (...args: unknown[]) => {
      const first = args[0] as Prisma.Sql | TemplateStringsArray
      const sql = Array.isArray(first) ? first.join('?') : (first as Prisma.Sql).sql
      if (sql.includes('source_metadata')) return [{ namespace: 'synthetic', schema_version: 2, sources: { version: source }, structure: 'synthetic', covered: true }]
      if (sql.includes('input_hash=ANY')) { const wanted = args[args.length - 1] as string[]; return [...blocks].filter(([input]) => wanted.includes(input)).map(([input, row]) => ({ input, ...row })) }
      if (sql.includes('public_projection')) return []
      throw Error('UNEXPECTED_QUERY')
    } } },
  }, { process: { env: { FUTSCOUT_PUBLIC_PROJECTION_READS: '1', FUTSCOUT_PUBLIC_READ_BUILD_ID: 'synthetic-build' } }, Buffer })
  return { service, counts, blocks, change: () => { source++ } }
}

test('114 prepared blocks validate bytes/expiry before lookup; no remote shared-cache read per block', async () => {
  const f = fixture(), args = Array.from({ length: 114 }, (_, i) => ['approved-scope', i * 200] as const)
  for (const value of args) f.blocks.set(projection.publicReadHash(codec.encodePublicRead(value)), projection.publicReadRecord([value[1]], new Date()))
  const count = await f.service.projectPublicRead('players:page', [], () => f.service.withPreparedMembershipBlocks(args, async () => {
    let n = 0
    for (const value of args) {
      const row = await f.service.projectPublicRead<number[]>('membership:directory-block', value, async () => { throw Error('PREPARED_BLOCK_NOT_USED') })
      assert.equal(row[0], value[1]); n++
    }
    return n
  }))
  assert.equal(count, 114); assert.equal(f.counts.shared, 1)
})

test('one root proof serves parallel and sequential blocks only within the same source-bookended read', async () => {
  const f = fixture()
  const read = () => f.service.projectPublicRead('players:page', [], async () => {
    for (let wave = 0; wave < 57; wave++) await Promise.all([0, 1].map(() => f.service.projectPublicRead('membership:root-proof', ['approved'], async () => { f.counts.computed++; return 'verified' })))
    return true
  })
  assert.equal(await read(), true); assert.equal(f.counts.computed, 1); assert.equal(f.counts.shared, 2)
  await read(); assert.equal(f.counts.computed, 2)
})

test('corrupt prefetched metadata fails closed, without consulting a permissive cache', async () => {
  const f = fixture(), args = ['scope', 0] as const, key = projection.publicReadHash(codec.encodePublicRead(args))
  const record = projection.publicReadRecord([0], new Date()); f.blocks.set(key, { ...record, payload: 'corrupt' })
  await assert.rejects(f.service.projectPublicRead('players:page', [], () => f.service.withPreparedMembershipBlocks([args], () => f.service.projectPublicRead('membership:directory-block', args, async () => [99]))), /INTEGRITY/)
  assert.equal(f.counts.shared, 1)
})

test('a source change during the parent read still rejects all nested prepared results', async () => {
  const f = fixture()
  await assert.rejects(f.service.collectPublicReadProjections(async () => { f.change(); return 1 }), /RACED/)
})

test('missing or expired prepared blocks use the original reader without accepting stale metadata', async () => {
  for (const expired of [false, true]) {
    const f = fixture(), args = ['scope', 0] as const, key = projection.publicReadHash(codec.encodePublicRead(args))
    if (expired) f.blocks.set(key, projection.publicReadRecord([0], new Date(Date.now() - 86_400_000)))
    const result = await f.service.projectPublicRead('players:page', [], () => f.service.withPreparedMembershipBlocks([args], () => f.service.projectPublicRead('membership:directory-block', args, async () => [99])))
    assert.deepEqual(result, [99]); assert.equal(f.counts.shared, 2)
  }
})
