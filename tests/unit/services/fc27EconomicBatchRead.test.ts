import * as birthIdentity from '../../../lib/fc27BirthReferencePolicy'
import test from 'node:test'
import assert from 'node:assert/strict'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import * as eaIdentity from '../../../lib/fc27EaIdentityPolicy'
import * as fc27 from '../../../lib/fc27Economics'
import { prepareFC27Writes } from '../../../services/fc27EconomicPreparation'

test('multi-player reader uses one SQL IN predicate and filters unapproved fields without relaxing identity guards', async () => {
  const gate = { ...fc27.fc27ReleaseGate(true), artifactHash: 'a'.repeat(64) }
  let transactionActive = false
  let projectAfterRelease = false
  const reader = loadCatalogModule<typeof import('../../../services/fc27EconomicRead.server')>('services/fc27EconomicRead.server.ts', {
    'server-only': {}, './relationalRead.server':{relationalReadClient:()=>{throw Error('CALLER_OWNED_SNAPSHOT_SWITCHED_CLIENT')}}, '../lib/fc27BirthReferencePolicy': birthIdentity,  '../lib/fc27EaIdentityPolicy': eaIdentity, '../lib/fc27Economics': { ...fc27, FC27_POLICY: gate },
    '../lib/prismaReadOnly': { withPrismaReadOnly: async (tx: unknown, read: (tx: unknown) => Promise<unknown>) => {
      transactionActive = true
      try { return await read(tx) } finally { transactionActive = false }
    } },
  })
  const birth = '2000-01-02'
  const locals = [
    { id: 'real', externalId: '990001', birthDate: birth, hasRealIdentity: true },
    { id: 'game-only', externalId: '990002', birthDate: birth, hasRealIdentity: false },
    { id: 'wrong-proof', externalId: '990003', birthDate: birth, hasRealIdentity: true },
    { id: 'extra-only', externalId: '990004', birthDate: birth, hasRealIdentity: true },
  ]
  const source = locals.map(p => ({ eaId: Number(p.externalId), birthDate: birth, wageOriginalRaw: 100,
    contractValidUntilRaw: 2030, releaseClauseRaw: 0, fictionalEvidence: null }))
  const decimal = (n: string) => ({ toString: () => {
    if (projectAfterRelease) assert.equal(transactionActive, false)
    return n
  }, greaterThan: (v: number) => Number(n) > v })
  const states = prepareFC27Writes(source, locals, gate, '2026-12-03T14:00:00Z').writes.map(w => ({ ...w.state,
    amount: w.state.amount === null ? null : decimal(w.state.amount), contractUntil: w.state.contractUntil ? new Date(w.state.contractUntil) : null }))
  const rawRows = states.filter(r => r.playerId !== 'extra-only').map(r => r.playerId === 'wrong-proof' && r.field === 'WAGE_WEEKLY'
    ? { ...r, metadata: { ...r.metadata, evidenceRef: 'b'.repeat(64) } } : r)
  rawRows.push(...states.filter(r => r.playerId === 'extra-only').map(r => ({ ...r, field: 'MARKET_VALUE' as const })))
  rawRows.push({ ...states[0], field: 'MARKET_VALUE' })
  let queries = 0
  const tx = {
    player: { findMany: async () => locals.map(p => ({ id: p.id, externalId: p.externalId, dateOfBirth: new Date(birth) })) },
    playerEconomicState: { findMany: async (args: { where: Record<string, unknown> }) => {
      queries++
      assert.deepEqual(JSON.parse(JSON.stringify(args.where)), { playerId: { in: locals.map(p => p.id) }, provider: 'FC27_CAREER', context: 'EA_CAREER', snapshotVersion: 'economico-a-v1' })
      assert.equal(Object.hasOwn(args.where, 'field'), false)
      return rawRows
    } },
  } as unknown as Parameters<typeof reader.readFC27EconomicBatch>[0]
  const game = await reader.readFC27EconomicBatch(tx, locals.map(p => p.id), 'GAME', gate)
  assert.deepEqual([...game.keys()], ['real', 'game-only'])
  assert.equal(game.get('real')?.salary?.amount, 100)
  assert.equal(game.get('real')?.clause.status, 'UNKNOWN')
  const real = await reader.readFC27EconomicBatch(tx, locals.map(p => p.id), 'REAL', gate)
  assert.deepEqual([...real.keys()], ['real'])
  assert.equal(queries, 2)
  projectAfterRelease = true
  const publicRead = await reader.readPublishedFC27EconomicBatch(
    tx as unknown as Parameters<typeof reader.readPublishedFC27EconomicBatch>[0], locals.map(p => p.id), 'REAL')
  assert.deepEqual([...publicRead], [...real])
  assert.equal(queries, 3)
})
