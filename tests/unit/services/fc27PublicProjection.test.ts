import test from 'node:test'
import assert from 'node:assert/strict'
import { projectFC27PublicEconomics } from '../../../lib/fc27PublicProjection'
import type { CareerEconomicView } from '../../../lib/fc27Economics'

const game: CareerEconomicView = { source: 'EA SPORTS FC 27', salary: { amount: 123, currency: 'EUR', period: 'WEEK' },
  contractYear: 2030, clause: { status: 'YES', amount: 1000, currency: 'EUR' } }
test('current Research contract precision and explicit NO survive principal FC27 salary', () => {
  const value = projectFC27PublicEconomics('REAL', game, undefined, { contract: { until: '2032', precision: 'YEAR' },
    clause: { status: 'NO', amount: null, currency: null, conditions: null, validUntil: null } }, undefined, 'p', 'pt')
  assert.equal(value.weeklyEur, 123)
  assert.equal(value.contractYear, 2032); assert.equal(value.cells.contract?.value, '2032')
  assert.equal(value.clauseEur, null); assert.equal(value.cells.clause?.value, 'Sem cláusula')
  assert(!('marketValue' in value))
})
test('only explicit confirmed retirement yields Real sporting salary zero; Game history and unknowns survive', () => {
  assert.equal(projectFC27PublicEconomics('REAL', game, undefined, undefined, undefined, 'p', 'pt', true).weeklyEur, 0)
  assert.equal(projectFC27PublicEconomics('GAME', game, undefined, undefined, undefined, 'p', 'pt', true).weeklyEur, 123)
  assert.equal(projectFC27PublicEconomics('REAL', undefined, undefined, undefined, undefined, 'p', 'pt').weeklyEur, null)
})
