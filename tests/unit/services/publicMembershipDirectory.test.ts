import {test} from 'node:test'
import assert from 'node:assert/strict'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import {directoryJointSelection} from '../../../lib/publicMembershipProjection'
import {jointFixture} from '../../fixtures/jointTransfer'
import {jointTransferViews} from '../../../lib/jointTransferContexts'

function fixture() {
  const ids=Array.from({length:401},(_,i)=>String(800001+i))
  const pairs=new Map(ids.map(id=>{const payload=jointFixture(id);return [id,{payload,views:jointTransferViews(payload,'2026-11-17','EA_SNAPSHOT')}] as const}))
  const reads:string[][]=[],blocks:number[]=[],records=new Map<string,unknown>()
  let token='first',compiling=false,change=false,missing=false,reusable=false
  const reader=loadCatalogModule<typeof import('../../../services/publicMembershipDirectory.server')>('services/publicMembershipDirectory.server.ts',{
    'server-only':{},
    '../lib/jointTransferContexts':{jointHash:JSON.stringify,jointReadConfiguration:()=>({source:'DATABASE_INDEX',eaIds:ids,manifestHash:'approved'})},
    '../lib/publicMembershipProjection':{directoryJointSelection},
    './jointTransferRead.server':{readJointTransferSelections:async(batch:string[])=>{reads.push(batch);if(change)token='changed';return new Map(batch.filter((_,i)=>!missing||i>0).map(id=>[id,pairs.get(id)]))}},
    './publicReadProjection.server':{
      withPreparedMembershipBlocks:async(_args:unknown,compute:()=>Promise<unknown>)=>compute(),
      compiledMembershipProof:()=>compiling?[{input:'proof',digest:'verified'}]:null,
      captureCompiledMembership:async()=>reusable,
      publicReadScopeRevision:()=>({token}),currentPublicReadRevision:async()=>({token}),publicReadCompiling:()=>compiling,
      projectPublicRead:async(kind:string,args:unknown[],compute:()=>Promise<unknown>)=>{
        assert.equal(kind,'membership:directory-block');blocks.push(Number(args[1]))
        const key=token+JSON.stringify(args);if(!records.has(key))records.set(key,await compute());return structuredClone(records.get(key))
      },
    },
  })
  return {reader,reads,blocks,records,setToken:(v:string)=>{token=v},compile:()=>{compiling=true},reuse:()=>{reusable=true},change:()=>{change=true},missing:()=>{missing=true}}
}

test('directory bounds source reads, deduplicates concurrent work and reuses an immutable generation',async()=>{
  const f=fixture(),[first,second]=await Promise.all([f.reader.readPublicMembershipDirectory(),f.reader.readPublicMembershipDirectory()])
  assert.equal(first,second);assert.equal(first.size,401);assert.deepEqual(f.reads.map(r=>r.length),[200,200,1])
  assert.doesNotMatch(JSON.stringify([...first.values()]),/evidenceHash|sourceUrl|snapshot|history/)
  assert.throws(()=>(first as Map<string,unknown>).clear(),/READ_ONLY/)
  assert(Object.isFrozen(first.get('800001')!.views))
  assert.equal(await f.reader.readPublicMembershipDirectory(),first);assert.equal(f.reads.length,3)
  f.compile();await f.reader.readPublicMembershipDirectory();assert.equal(f.blocks.length,6,'Compiler must capture all blocks even after process warming')
  f.setToken('next');await f.reader.readPublicMembershipDirectory();assert.equal(f.reads.length,6,'Source changes must rebuild every block')
})

test('directory rejects incomplete identities and a source change during preparation',async()=>{
  const missing=fixture();missing.missing();await assert.rejects(missing.reader.readPublicMembershipDirectory(),/INCOMPLETE/)
  const changed=fixture();changed.change();await assert.rejects(changed.reader.readPublicMembershipDirectory(),/SOURCE_CHANGED/)
})

test('chunk preparation uses only approved fixed offsets and creates the same reusable blocks',async()=>{
  const f=fixture();f.compile()
  assert.deepEqual(Array.from(await f.reader.publicMembershipChunks()),['membership-000000'])
  await f.reader.preparePublicMembershipChunk('membership-000000')
  assert.deepEqual(f.reads.map(r=>r.length),[200,200,1])
  await f.reader.readPublicMembershipDirectory();assert.equal(f.reads.length,3,'Directory must consume the prepared blocks')
  for(const slug of ['membership-000001','membership-002000','../../private'])await assert.rejects(f.reader.preparePublicMembershipChunk(slug),/CHUNK_INVALID/)
})

test('a compiler reuses an immutable directory only after capturing every already verified block',async()=>{
  const f=fixture();f.compile();const first=await f.reader.readPublicMembershipDirectory();assert.equal(f.blocks.length,3)
  f.reuse();assert.equal(await f.reader.readPublicMembershipDirectory(),first);assert.equal(f.blocks.length,3)
  f.setToken('next');await f.reader.readPublicMembershipDirectory();assert.equal(f.blocks.length,6,'A different source generation cannot reuse the old proof')
})

test('catalogue-sized cold directory overlaps at most two transports and preserves every ordered identity', async () => {
  const ids = Array.from({ length: 22808 }, (_, i) => String(900000 + i))
  let active = 0, peak = 0, reads = 0, fail = false
  const reader = loadCatalogModule<typeof import('../../../services/publicMembershipDirectory.server')>('services/publicMembershipDirectory.server.ts', {
    'server-only': {},
    '../lib/jointTransferContexts': { jointHash: JSON.stringify, jointReadConfiguration: () => ({ source: 'DATABASE_INDEX', eaIds: ids, manifestHash: 'synthetic' }) },
    '../lib/publicMembershipProjection': { directoryJointSelection: (value: unknown) => value },
    './jointTransferRead.server': { readJointTransferSelections: async (batch: string[]) => {
      reads++; active++; peak = Math.max(peak, active)
      try {
        await new Promise(resolve => setImmediate(resolve))
        if (fail) throw Error('CORRUPT_IDENTITY')
        return new Map(batch.map(eaId => [eaId, { eaId, game: null, real: null, excludedGame: false, views: { game: null, real: null } }]))
      } finally { active-- }
    } },
    './publicReadProjection.server': {
      publicReadScopeRevision: () => ({ token: 'synthetic' }), currentPublicReadRevision: async () => ({ token: 'synthetic' }),
      publicReadCompiling: () => false, withPreparedMembershipBlocks: async (_args: unknown, work: () => Promise<unknown>) => work(),
      compiledMembershipProof: () => null, captureCompiledMembership: async () => false,
      projectPublicRead: async (_kind: string, _args: unknown, work: () => Promise<unknown>) => work(),
    },
  })
  fail = true
  await assert.rejects(reader.readPublicMembershipDirectory(), /CORRUPT_IDENTITY/)
  assert.equal(active, 0); assert.equal(reads, 2, 'Do not dispatch more blocks after a failure')
  fail = false; reads = 0
  const result = await reader.readPublicMembershipDirectory()
  assert.equal(result.size, 22808); assert.deepEqual([...result.keys()], ids)
  assert.equal(reads, Math.ceil(ids.length / 200)); assert.equal(peak, 2); assert.equal(active, 0)
})
