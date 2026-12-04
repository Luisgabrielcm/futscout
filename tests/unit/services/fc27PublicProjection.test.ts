import test from 'node:test'
import assert from 'node:assert/strict'
import { projectFC27PublicEconomics } from '../../../lib/fc27PublicProjection'
import type { CareerEconomicView } from '../../../lib/fc27Economics'
import { matchesCatalogEconomics, compareCatalogEconomics } from '../../../lib/fc27CatalogEconomics'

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

test('absent-save Game contracts and clauses remain filterable with original precision', () => {
  const research = { contract: { until: '2031-06', precision: 'MONTH' as const },
    clause: { status: 'YES' as const, amount: '2000', currency: 'EUR', conditions: null, validUntil: null } }
  const value = projectFC27PublicEconomics('GAME', undefined, undefined, research, undefined, 'p', 'en')
  assert.equal(value.contractYear, 2031)
  assert.equal(value.cells.contract?.value, '2031-06')
  assert.equal(value.clauseEur, 2000)
  assert.equal(matchesCatalogEconomics(value, { minContractYear: 2031, maxReleaseClause: 2000 }), true)
  assert(compareCatalogEconomics(value, { ...value, contractYear: 2032 }, 'contract-asc') < 0)
  const fromSave = projectFC27PublicEconomics('GAME', game, undefined, research, undefined, 'p', 'en')
  assert.equal(fromSave.contractYear, 2030)
  assert.equal(fromSave.clauseEur, 1000)
})

test('preserved non-EUR, explicit NO and unknown clauses are not invented as EUR amounts', () => {
  const clause = { status: 'YES' as const, amount: '2000', currency: 'USD', conditions: null, validUntil: null }
  const foreign = projectFC27PublicEconomics('GAME', undefined, undefined, { clause }, undefined, 'p', 'en')
  assert.equal(foreign.clauseEur, null)
  assert.match(foreign.cells.clause!.value, /2,000/)
  assert.equal(matchesCatalogEconomics(foreign, { minReleaseClause: 0 }), false)
  const none = projectFC27PublicEconomics('GAME', undefined, undefined,
    { clause: { ...clause, status: 'NO', amount: null, currency: null } }, undefined, 'p', 'en')
  assert.equal(none.cells.clause?.value, 'No clause')
  assert.equal(none.clauseEur, null)
  assert.equal(projectFC27PublicEconomics('GAME', undefined, undefined, undefined, undefined, 'p', 'en').cells.clause, null)
})
