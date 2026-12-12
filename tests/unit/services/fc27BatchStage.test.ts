import test from 'node:test'
import assert from 'node:assert/strict'
import { prepareFC27StageBatch } from '../../../services/fc27EconomicBatchStage'
import { prepareFC27Writes } from '../../../services/fc27EconomicPreparation'
import type { EconomicAuthorization } from '../../../services/playerEconomicPersistence'

const gate = { enabled: true, currency: 'EUR', period: 'WEEK' as const, unitEvidence: 'FIXTURE',
  commercialRights: 'CONFIRMED' as const, rightsEvidence: 'FIXTURE', artifactHash: 'a'.repeat(64) }
const plans = prepareFC27Writes([{ eaId: 1, birthDate: '2000-01-01', wageOriginalRaw: 42,
  contractValidUntilRaw: 2029, releaseClauseRaw: 0, fictionalEvidence: null }],
[{ id: 'fixture', externalId: '1', birthDate: '2000-01-01', hasRealIdentity: true }], gate, '2026-12-04T00:00:00Z').writes
const grants: EconomicAuthorization[] = ['WAGE_WEEKLY', 'CONTRACT_UNTIL', 'RELEASE_CLAUSE'].map(field => ({
  provider: 'FC27_CAREER', context: 'EA_CAREER', field: field as EconomicAuthorization['field'], evidenceRef: 'fc27/' + gate.artifactHash }))

test('bounded batch shares economic fingerprint validation and clones immutable plans', () => {
  const prepared = prepareFC27StageBatch(plans, grants)
  assert.equal(prepared.length, 3)
  assert(prepared.every(p => /^[a-f0-9]{64}$/.test(p.contentHash)))
  assert.notEqual(prepared[0].plan, plans[0])
  assert.equal(prepared[2].plan.state.presence, 'ABSENT')
  assert.equal(prepared[2].plan.state.status, 'MISSING')
})

test('stage batch rejects current selection, wrong identity, grant, duplicates and over-limit inputs', () => {
  assert.throws(() => prepareFC27StageBatch([{ ...plans[0], selectCurrent: true }], grants), /SCOPE/)
  assert.throws(() => prepareFC27StageBatch([{ ...plans[0], expectedEaId: '2' }], grants), /SCOPE/)
  assert.throws(() => prepareFC27StageBatch(plans, []), /UNAUTHORIZED/)
  assert.throws(() => prepareFC27StageBatch(plans, grants.map(g => ({ ...g, evidenceRef: 'fc27/' + 'b'.repeat(64) }))), /UNAUTHORIZED/)
  assert.throws(() => prepareFC27StageBatch([plans[0], plans[0]], grants), /DUPLICATE/)
  assert.throws(() => prepareFC27StageBatch([], grants), /LIMIT/)
  assert.throws(() => prepareFC27StageBatch(Array(301).fill(plans[0]), grants), /LIMIT/)
})
