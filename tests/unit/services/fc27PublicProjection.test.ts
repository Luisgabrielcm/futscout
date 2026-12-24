import test from 'node:test'
import assert from 'node:assert/strict'
import { projectFC27PublicEconomics } from '../../../lib/fc27PublicProjection'
import type { CareerEconomicView } from '../../../lib/fc27Economics'
import { matchesCatalogEconomics, compareCatalogEconomics } from '../../../lib/fc27CatalogEconomics'
import { zeroGameFreeAgentEconomics } from '../../../lib/publicEconomicOverlay'
import type { ClubContexts } from '../../../lib/clubContexts'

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

test('actual joint and native Game exclusions block Real-only fallback, without changing salary or valid save priority', () => {
  const native: ClubContexts = { eaPlayerId: '990001', game: { status: 'NG_FA', club: null, nativeTeamIds: ['111592'], nativeClubTeamIds: [],
    authenticity: 'REAL_CONFIRMED', evidenceHash: 'a'.repeat(64), snapshot: { id: 'fixture', gameVersion: 'FC27', origin: 'GAME_SQUAD_FILE', sourceUrl: 'https://example.test/squads',
      contentHash: 'a'.repeat(64), observedAt: '2026-12-01T00:00:00Z', effectiveAt: null, effectiveDateEvidence: null, platform: null, gameBuild: null, rosterVersion: null, approvedForCareer: false } },
    real: { status: 'CLUB', club: { name: 'Real club', eaId: '1' }, sourceUrl: 'https://example.test/club', observedAt: '2026-12-01T00:00:00Z', effectiveAt: null, evidenceHash: 'b'.repeat(64) } }
  const bindings = [ { transferContexts: { game: null, real: null, gameEconomicsZero: true } }, { clubContexts: native } ]
  const research = { contract: { until: '2034', precision: 'YEAR' as const }, clause: { status: 'YES' as const, amount: '2000', currency: 'EUR', conditions: null, validUntil: null } }
  const wage = { playerId: 'p', weeklyEur: 300, kind: 'ESTIMATE' as const, source: 'FutScout' as const, period: null, confidence: 'LOW' as const, contractVerified: false as const }
  for (const binding of bindings) {
    const excluded = zeroGameFreeAgentEconomics(binding, 'GAME')
    assert.equal(excluded, true)
    const absent = projectFC27PublicEconomics('GAME', undefined, undefined, research, wage, 'p', 'en', false, excluded)
    assert.equal(absent.weeklyEur, 300)
    assert.equal(absent.contractYear, null); assert.equal(absent.cells.contract, null)
    assert.equal(absent.clauseEur, null); assert.equal(absent.cells.clause, null)
    assert.equal(matchesCatalogEconomics(absent, { minContractYear: 2020 }), false)
    const saved = projectFC27PublicEconomics('GAME', game, undefined, research, wage, 'p', 'en', false, excluded)
    assert.equal(saved.contractYear, 2030); assert.equal(saved.clauseEur, 1000)
    const real = projectFC27PublicEconomics('REAL', undefined, undefined, research, wage, 'p', 'en', false, excluded)
    assert.equal(real.contractYear, 2034); assert.equal(real.clauseEur, 2000)
  }
})
