import test from 'node:test'
import assert from 'node:assert/strict'
import { liveFootballReferenceNotice } from '../../../lib/economicData/liveFootballNotice'
import { readEconomicMarketValue } from '../../../lib/economicData/read'
import { marketValueWhere } from '../../../lib/economicData/catalog'

test('LIVE_FOOTBALL notice identifies source, uncertain date and external Game reference', () => {
  assert.match(liveFootballReferenceNotice('LIVE_FOOTBALL', 1250000, 'pt')!, /Referência externa.*LIVE_FOOTBALL.*não confirmada.*Não é valor nativo FC27/)
  assert.match(liveFootballReferenceNotice('LIVE_FOOTBALL', 1250000, 'en')!, /External reference.*valuation date unconfirmed.*Not a native FC27/)
  for (const value of [null, undefined, 0, -1, NaN]) assert.equal(liveFootballReferenceNotice('LIVE_FOOTBALL', value, 'pt'), null)
  assert.equal(liveFootballReferenceNotice('FUTSCOUT_VALUE', 100, 'pt'), null)
  assert.equal(liveFootballReferenceNotice('TRANSFERMARKT_REFERENCE', 100, 'pt'), null)
})

function player(eaId = 'LF_TEST_EA') {
  return { id: 'lf_test_player', externalId: eaId, economicCurrents: [{ policyVersion: 'value-publication-decision-v1', observation: {
    observedAt: new Date('2026-12-08T17:00:00.000Z'), state: { field: 'MARKET_VALUE', context: 'REAL_WORLD', provider: 'LIVE_FOOTBALL', presence: 'VALUE', amount: { toString: () => '1250000.00' }, currency: 'EUR', confidence: 'HIGH', matchState: 'MATCHED', status: 'VALID' },
  } }] }
}
test('reader selects exact external value and retains existing review holds', () => {
  const p = player()
  assert.equal(readEconomicMarketValue(p as never, 'SOURCE').marketValue, 1250000)
  assert.equal(readEconomicMarketValue(p as never, 'EUR_ONLY').marketValue, 1250000)
  assert.equal(readEconomicMarketValue(p as never).economicMarketValue?.provider, 'LIVE_FOOTBALL')
  for (const id of ['181458', '210602', '192366', '199422']) assert.equal(readEconomicMarketValue(player(id) as never).marketValueReadState, 'PUBLICATION_HELD')
})
test('market filters retain supplier amounts, EUR and positive bounds', () => {
  const filter = JSON.stringify(marketValueWhere(1000000, 2000000))
  assert.match(filter, /LIVE_FOOTBALL/)
  assert.match(filter, /"currency":"EUR"/)
  assert.match(filter, /"gte":1000000/)
  assert.match(filter, /"lte":2000000/)
})
