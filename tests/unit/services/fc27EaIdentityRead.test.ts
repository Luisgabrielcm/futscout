import * as birthIdentity from '../../../lib/fc27BirthReferencePolicy'
import { createHash } from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import * as fc27 from '../../../lib/fc27Economics'
import * as identity from '../../../lib/fc27EaIdentityPolicy'
import { prepareFC27Writes } from '../../../services/fc27EconomicPreparation'
function fixture() {
  const birth = '2000-01-02', gate = { ...fc27.fc27ReleaseGate(true), artifactHash: 'a'.repeat(64) }
  const locals = [{ id: 'new-real', externalId: '990001', birthDate: birth, hasRealIdentity: false }, { id: 'old-real', externalId: '990002', birthDate: birth, hasRealIdentity: true }, { id: 'fictional', externalId: '990003', birthDate: birth, hasRealIdentity: false }]
  const source = locals.map(p => ({ eaId: Number(p.externalId), birthDate: birth, wageOriginalRaw: 100, contractValidUntilRaw: 2030, releaseClauseRaw: 0, fictionalEvidence: p.id === 'fictional' ? 'explicit-source' : null }))
  const decimal = (n: string) => ({ toString: () => n, greaterThan: (v: number) => Number(n) > v })
  const base = prepareFC27Writes(source, locals, gate, '2026-12-03T14:00:00Z').writes.map(w => ({ ...w.state, amount: w.state.amount === null ? null : decimal(w.state.amount), contractUntil: w.state.contractUntil ? new Date(w.state.contractUntil) : null }))
  const amended = base.filter(r => r.playerId === 'new-real').map(r => ({ ...r, metadata: { ...r.metadata, evidenceRef: identity.FC27_EA_IDENTITY_POLICY.artifactHash, fc27IdentityClass: 'GAME_AND_REAL', fc27RealIdentityRef: 'c'.repeat(64) } }))
  const rows = [...base, ...amended]
  const tx = { player: { findMany: async () => locals.map(p => ({ id: p.id, externalId: p.externalId, dateOfBirth: new Date(birth) })) }, playerEconomicState: { findMany: async () => rows } } as unknown as Parameters<typeof import('../../../services/fc27EconomicRead.server').readFC27EconomicBatch>[0]
  const reader = loadCatalogModule<typeof import('../../../services/fc27EconomicRead.server')>('services/fc27EconomicRead.server.ts', { 'server-only': {}, '../lib/fc27BirthReferencePolicy': birthIdentity,  '../lib/fc27Economics': fc27, '../lib/fc27EaIdentityPolicy': identity, '../lib/prismaReadOnly': {} })
  return { gate, locals, tx, reader, rows, base }
}
test('separate switch preserves old Production behavior', async () => {
  const f = fixture(), real = await f.reader.readFC27EconomicBatch(f.tx, f.locals.map(p => p.id), 'REAL', f.gate, false)
  assert.deepEqual([...real.keys()], ['old-real'])
})
test('exact authorized amendment enables Real without changing Game or zero-clause semantics', async () => {
  const f = fixture(), ids = f.locals.map(p => p.id), real = await f.reader.readFC27EconomicBatch(f.tx, ids, 'REAL', f.gate, true)
  assert.deepEqual([...real.keys()], ['new-real', 'old-real'])
  assert.deepEqual(await f.reader.readFC27EconomicBatch(f.tx, ids, 'GAME', f.gate, true), await f.reader.readFC27EconomicBatch(f.tx, ids, 'GAME', f.gate, false))
  assert.equal(real.get('new-real')?.clause.status, 'UNKNOWN')
  assert.match(fc27.careerEconomicCells(real.get('new-real'), 'pt', 'REAL').salary!.source, /não é contrato real confirmado/)
})
test('wrong artifact, birth and fictional amendments never authorize the held person', async () => {
  for (const change of [{ evidenceRef: 'b'.repeat(64) }, { fc27BirthDate: '2001-01-02' }, { fc27IdentityClass: 'FICTIONAL_GAME_PLAYER' }]) {
    const f = fixture()
    for (const r of f.rows) if (r.metadata.evidenceRef === identity.FC27_EA_IDENTITY_POLICY.artifactHash) Object.assign(r.metadata, change)
    assert.deepEqual([...(await f.reader.readFC27EconomicBatch(f.tx, f.locals.map(p => p.id), 'REAL', f.gate, true)).keys()], ['old-real'])
  }
})
test('incomplete amendment does not mask an existing valid Real triple', async () => {
  const f = fixture(), row = f.base.find(r => r.playerId === 'old-real' && r.field === 'CONTRACT_UNTIL')!
  f.rows.push({ ...row, metadata: { ...row.metadata, evidenceRef: identity.FC27_EA_IDENTITY_POLICY.artifactHash } })
  assert((await f.reader.readFC27EconomicBatch(f.tx, f.locals.map(p => p.id), 'REAL', f.gate, true)).has('old-real'))
})

test('birth-reference amendment requires its own switch and identical exception/person proof in both contexts', async () => {
  const f = fixture(), ids = f.locals.map(p => p.id)
  const personRef = createHash('sha256').update('c'.repeat(64)).digest('hex')
  for (const r of f.rows) if (r.metadata.evidenceRef === identity.FC27_EA_IDENTITY_POLICY.artifactHash) Object.assign(r.metadata, {
    evidenceRef: birthIdentity.FC27_BIRTH_REFERENCE_POLICY.artifactHash,
    fc27SourceBirthDate: '2000-02-02', fc27BirthExceptionRef: 'c'.repeat(64), fc27RealIdentityRef: personRef,
  })
  for (const context of ['GAME', 'REAL'] as const) {
    const disabled = await f.reader.readFC27EconomicBatch(f.tx, ids, context, f.gate, true, false)
    const enabled = await f.reader.readFC27EconomicBatch(f.tx, ids, context, f.gate, true, true)
    assert.equal(enabled.get('new-real')?.salary?.amount, 100)
    if (context === 'REAL') assert.equal(disabled.has('new-real'), false)
    for (const r of f.rows) if (r.metadata.evidenceRef === birthIdentity.FC27_BIRTH_REFERENCE_POLICY.artifactHash) r.metadata.fc27RealIdentityRef = 'd'.repeat(64)
    const rejected = await f.reader.readFC27EconomicBatch(f.tx, ids, context, f.gate, true, true)
    assert.equal(rejected.has('new-real'), disabled.has('new-real'))
    for (const r of f.rows) if (r.metadata.evidenceRef === birthIdentity.FC27_BIRTH_REFERENCE_POLICY.artifactHash) r.metadata.fc27RealIdentityRef = personRef
  }
})
