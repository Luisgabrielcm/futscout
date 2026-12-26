import assert from 'node:assert/strict'
import { test } from 'node:test'
import { encodePublicRead, decodePublicRead } from '../../../lib/publicReadCodec'
import { createPublicProjectionReader, publicReadRevision, publicReadRecord, publicReadValue, type PublicReadRecord } from '../../../lib/publicReadProjection'

test('large public records compress losslessly and integrity also binds their validity boundary',()=>{
  const now=new Date('2026-12-25T10:00:00Z'),value={rows:Array.from({length:100},(_,id)=>({id,unknown:null,fields:'public observation '.repeat(20)}))}
  const record=publicReadRecord(value,now)
  assert(record.payload.startsWith('gzip-v1:'));assert(record.payload.length<encodePublicRead(value).length*.5)
  assert.deepEqual(publicReadValue(record,now)?.value,value)
  assert.throws(()=>publicReadValue({...record,validUntil:'2027-01-01T00:00:00.000Z'},now),/INTEGRITY/)
  assert.throws(()=>publicReadRecord('x'.repeat(1_800_001),now),/OVERSIZED/)
})

test('projection transport preserves dates, maps, missing fields, zero and bigint without prototype injection', () => {
  const value = { date: new Date('2026-12-25'), map: new Map([[1, { zero: 0, absent: undefined, unknown: null }]]), set: new Set(['a']), n: BigInt(17) }
  assert.deepEqual(decodePublicRead(encodePublicRead(value)), value)
  const malicious = Object.fromEntries([['__proto__', { polluted: true }]])
  const decoded = decodePublicRead<Record<string, unknown>>(encodePublicRead(malicious))
  assert(Object.hasOwn(decoded, '__proto__')); assert.equal(({} as { polluted?: boolean }).polluted, undefined)
  const cycle: { self?: unknown } = {}; cycle.self = cycle
  assert.throws(() => encodePublicRead(cycle), /UNSUPPORTED/)
})

function fixture() {
  let now = new Date('2026-12-25T10:00:00Z'), source: unknown = { player: [7, 3] }, builds = 0, storedReads = 0
  const shared = new Map<string, PublicReadRecord>()
  const revision = async () => publicReadRevision('db-a', source, 'deployment-a', now)
  const read = createPublicProjectionReader({ revision, freshRevision: revision, now: () => now,
    stored: async () => { storedReads++; return null },
    shared: async (key, fill) => { if (!shared.has(key)) shared.set(key, await fill()); return shared.get(key)! },
  })
  return { read, revision, shared, compute: async () => ({ n: ++builds }), counts: () => ({ builds, storedReads }),
    advance: (date: string) => { now = new Date(date) }, change: (s: unknown) => { source = s } }
}

test('repeated readers reuse shared computation across instances and detach consumer mutations', async () => {
  const f = fixture(), first = await f.read('player:game', ['a'], f.compute)
  first.n = 99
  assert.deepEqual(await f.read('player:game', ['a'], f.compute), { n: 1 })
  assert.deepEqual(f.counts(), { builds: 1, storedReads: 1 })
})

test('source updates, context, locale and rollback revisions never reuse an incompatible projection', async () => {
  const f = fixture()
  await f.read('player:game', ['a', 'pt'], f.compute)
  await f.read('player:real', ['a', 'pt'], f.compute)
  await f.read('player:game', ['a', 'en'], f.compute)
  f.change({ player: [8, 4] }); await f.read('player:game', ['a', 'pt'], f.compute)
  // A rollback is another committed source event, not a reuse of the old counter.
  f.change({ player: [9, 5] }); assert.deepEqual(await f.read('player:game', ['a', 'pt'], f.compute), { n: 5 })
})

test('out-of-order commits change the revision even when the maximum sequence is unchanged', () => {
  const now = new Date('2026-12-25')
  assert.notEqual(publicReadRevision('db', { table: [2, 1] }, 'build', now).token,
    publicReadRevision('db', { table: [2, 2] }, 'build', now).token)
})

test('a source change during compilation rejects the fill and cannot poison the shared cache', async () => {
  const f = fixture()
  await assert.rejects(f.read('player:game', ['a'], async () => { f.change({ player: [8, 4] }); return { n: 1 } }), /SOURCE_CHANGED/)
  assert.equal(f.shared.size, 0)
})

test('precise expiry and midnight do not return expired data or turn unknown into zero', async () => {
  const f = fixture(); let calls = 0
  const compute = async () => ({ missing: null, n: ++calls })
  await f.read('competition:club', ['a'], compute, () => new Date('2026-12-25T10:00:01Z'))
  f.advance('2026-12-25T10:00:02Z')
  assert.deepEqual(await f.read('competition:club', ['a'], compute), { missing: null, n: 2 })
  f.advance('2026-12-26T00:00:00Z')
  assert.deepEqual(await f.read('competition:club', ['a'], compute), { missing: null, n: 3 })
})

test('a persisted prepared value is loaded without executing the original data readers', async () => {
  const now = new Date('2026-12-25T10:00:00Z'), revision = publicReadRevision('db', [], 'build', now)
  const read = createPublicProjectionReader({ revision: async () => revision, now: () => now,
    stored: async () => publicReadRecord(new Map([['a', { x: null }]]), now), shared: async (_key, fill) => fill() })
  assert.deepEqual(await read('statistics', ['a'], async () => { throw Error('MUST_NOT_READ_SOURCE') }), new Map([['a', { x: null }]]))
})

test('failed readers and corrupted persisted results are not accepted as completed cache fills', async () => {
  const f = fixture()
  await assert.rejects(f.read('player:game', [], async () => { throw Error('SOURCE_FAILED') }), /SOURCE_FAILED/)
  assert.equal(f.shared.size, 0)
  const revision = await f.revision(), now = new Date('2026-12-25T10:00:00Z')
  const invalid = {...publicReadRecord({n:1},now),payload:'tampered'}
  const read = createPublicProjectionReader({revision:async()=>revision,now:()=>now,stored:async()=>invalid,shared:async(_key,fill)=>fill()})
  await assert.rejects(read('player:game',[],async()=>({n:2})),/INTEGRITY_FAILED/)
})

test('degraded, unsupported and oversized results remain available without becoming cached success', async () => {
  const now = new Date('2026-12-25T10:00:00Z'), revision = publicReadRevision('db',[],'build',now)
  for (const fixture of [{value:{data:'x'.repeat(1000)},healthy:true},{value:new URL('https://example.org'),healthy:true},{value:{data:0},healthy:false}]) {
    const shared = new Map<string,PublicReadRecord>(); let builds=0
    const read = createPublicProjectionReader({revision:async()=>revision,now:()=>now,cacheable:()=>fixture.healthy,maxBytes:200,
      stored:async()=>null,shared:async(key,fill)=>{const value=await fill();shared.set(key,value);return value}})
    assert.deepEqual(await read('player:game',[],async()=>{builds++;return fixture.value}),fixture.value)
    assert.deepEqual(await read('player:game',[],async()=>{builds++;return fixture.value}),fixture.value)
    assert.equal(builds,2);assert.equal(shared.size,0)
  }
})
