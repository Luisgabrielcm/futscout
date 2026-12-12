import test from 'node:test'
import assert from 'node:assert/strict'
import { Prisma } from '../../../app/generated/prisma/client'
import { approvedReviewReferences, publicationHoldFor, marketValueHeldEaIds } from '../../../lib/economicData/publicationHolds'
import { readEconomicMarketValue } from '../../../lib/economicData/read'
import { marketValueWhere, marketValueSql } from '../../../lib/economicData/catalog'
import { prepareCurrentSelection } from '../../../services/playerEconomicPersistence'

// Synthetic amounts; no dependency on private datasets or real valuations.
const refs = approvedReviewReferences.filter(ref => ref.provider === 'LIVE_FOOTBALL').map(ref => ({ ...ref, observedAt: '2026-12-08T21:15:00.000Z',
  state: { playerId: ref.playerId, provider: 'LIVE_FOOTBALL', field: 'MARKET_VALUE' as const,
    context: 'REAL_WORLD' as const, presence: 'VALUE' as const, status: 'VALID' as const,
    confidence: 'HIGH' as const, matchState: 'MATCHED' as const, currency: 'EUR', amount: new Prisma.Decimal('1234.00') } }))
test('only five exact references supersede legacy estimate review, without removing holds', () => {
  assert.equal(refs.length, 5)
  for (const ref of refs) {
    const hold = publicationHoldFor(ref.state.playerId, ref.eaId)
    assert.equal(hold?.reviewRequired, true)
    assert(marketValueHeldEaIds.includes(ref.eaId))
    assert.equal(publicationHoldFor(ref.state.playerId, ref.eaId, { provider: 'LIVE_FOOTBALL', contentHash: ref.contentHash })?.reviewRequired, false)
    for (const state of [{ provider: 'FUTSCOUT_VALUE', contentHash: ref.contentHash }, { provider: 'LIVE_FOOTBALL', contentHash: 'other' }])
      assert.equal(publicationHoldFor(ref.state.playerId, ref.eaId, state)?.reviewRequired, true)
    assert.notEqual(publicationHoldFor(ref.state.playerId, 'other', { provider: 'LIVE_FOOTBALL', contentHash: ref.contentHash })?.reviewRequired, false)
  }
  assert(!approvedReviewReferences.some(x => x.provider === 'LIVE_FOOTBALL' && ['191856', '238263'].includes(x.eaId)))
  assert.equal(publicationHoldFor(undefined, '191856')?.reviewRequired, true)
  assert.equal(publicationHoldFor(undefined, '238263')?.reviewRequired, true)
})
test('reader, filters, ordering SQL and selection use the same reference hashes', () => {
  const where = JSON.stringify(marketValueWhere(1, 2000000))
  for (const ref of refs) {
    const current = { policyVersion: 'value-experimental-publication-v1', observation: {
      observedAt: new Date(ref.observedAt), state: { ...ref.state, contentHash: ref.contentHash },
    } }
    const player = { id: ref.state.playerId, externalId: ref.eaId, economicCurrents: [current] }
    assert.equal(readEconomicMarketValue(player).marketValue, Number(ref.state.amount))
    assert.equal(readEconomicMarketValue({ ...player, economicCurrents: [{ ...current, observation: { ...current.observation,
      state: { ...current.observation.state, contentHash: 'other' } } }] }).marketValueReadState, 'PUBLICATION_HELD')
    assert(where.includes(ref.contentHash)); assert(marketValueSql.values.includes(ref.contentHash))
    const record = { playerId: player.id, eaId: ref.eaId, valueEur: Number(ref.state.amount), currency: 'EUR' as const,
      type: 'PROVIDER' as const, method: 'LIVE_FOOTBALL_EXISTING_CURRENT', context: 'COMPLETE' as const,
      eligibility: 'EXISTING_READER_POLICY' as const,
      publication: { existingReaderEligible: true, modelApproved: false as const, action: 'NOT_EXECUTED' as const },
      rights: { providerTraining: 'UNKNOWN' as const, parameterCommercialUse: 'UNKNOWN' as const, display: 'EXISTING_POLICY_ONLY' as const } }
    const command = { record, observationId: 'TEST_OBSERVATION', stateId: 'TEST_STATE', contentHash: ref.contentHash,
      before: null, selectedAt: '2026-12-08T21:15:00.000Z', operationId: 'TEST_ONLY' }
    assert(prepareCurrentSelection(command).decision.eligible)
    assert.throws(() => prepareCurrentSelection({ ...command, contentHash: 'other' }), /DATA_REVIEW_REQUIRED/)
    assert.throws(() => prepareCurrentSelection({ ...command, record: { ...record, dataReview: { activityHold: true, reviewRequired: false } } }), /ACTIVITY_EVIDENCE_HOLD/)
  }
})
