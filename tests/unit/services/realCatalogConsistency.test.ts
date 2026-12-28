import assert from 'node:assert/strict'
import test from 'node:test'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import { hasEconomicFilters } from '../../../lib/fc27CatalogEconomics'
import { realPublicEconomics } from '../../../lib/realPublicEconomics'

test('selecting Real economics alone does not request a catalogue-wide economic filter scan', () => {
  assert.equal(hasEconomicFilters({ membershipContext: 'REAL', economicContext: 'REAL' }), false)
  assert.equal(hasEconomicFilters({ economicContext: 'REAL', minWeeklyWage: 0 }), true)
  assert.equal(hasEconomicFilters({ sort: 'wage-desc' }), true)
})

for (const locale of ['pt', 'en'] as const) {
  test(`${locale}: economic filtering resolves only missing Game references in the same snapshot`, async () => {
    const tx = {}, calls: { tx: unknown; ids: string[]; context: string }[] = []
    const salary = { amount: 1234, currency: 'EUR', period: 'WEEK' as const }
    const game = { salary, contractYear: 2031, clause: { status: 'UNKNOWN' as const, amount: null, currency: null }, source: 'EA SPORTS FC 27' as const }
    const selected = { available: true, club: { eaId: '1', name: 'Club', shirt: null }, lastVersion: '1202', gameFreeAgent: undefined }
    const service = loadCatalogModule<typeof import('../../../services/fc27CatalogRead.server')>('services/fc27CatalogRead.server.ts', {
      'server-only': {},
      './fc27EconomicRead.server': { readFC27EconomicBatch: async (client: unknown, ids: string[], context: string) => {
        calls.push({ tx: client, ids, context })
        return context === 'GAME' ? new Map(ids.map(id => [id, game])) : new Map()
      } },
      './adminEconomic.server': { readManualEconomics: async () => new Map(), manualWage: () => undefined },
      './researchEconomicRead.server': { readResearchEconomics: async () => new Map() },
      '../lib/researchEconomic': { researchWage: () => undefined },
      '../lib/genericGameWage.server': { readGenericGameWage: () => undefined },
      '../lib/selectedEaCatalog.server': { selectedEaPlayer: () => selected },
      './realEconomicGapReferences.server': { readRealEconomicGapReference: () => ({ salary: null, contract: null, clause: null }), readReviewedRealClub: () => null },
    })
    const rows = await service.readCatalogEconomics(tx as never, [{ id: 'missing', externalId: '1', dateOfBirth: new Date('2000-01-01'), confirmedRealClub: 'Club' }], 'REAL', locale)
    assert.deepEqual(calls.map(c => c.context), ['REAL', 'GAME'])
    assert(calls.every(c => c.tx === tx))
    assert.deepEqual(Array.from(calls[1].ids), ['missing'])
    assert.equal(rows.get('missing')?.weeklyEur, 1234)
    assert.equal(rows.get('missing')?.contractYear, 2031)
    assert.match(rows.get('missing')!.cells.salary!.source, /Game reference|Referência Game/)
    assert.equal(salary.amount, 1234)
  })

  test(`${locale}: a selected Real estimate retains its classification even when FC27 has a salary`, () => {
    const result = realPublicEconomics({ id: 'p', locale, references: { salary: null, contract: null, clause: null },
      manual: undefined, research: undefined,
      wage: { playerId: 'p', weeklyEur: 567000, kind: 'ESTIMATE', source: 'FutScout', period: null, confidence: 'LOW', contractVerified: false },
      game: { source: 'EA SPORTS FC 27', salary: { amount: 615600, currency: 'EUR', period: 'WEEK' }, contractYear: 2034, clause: { status: 'UNKNOWN', amount: null, currency: null } } })
    assert.equal(result.weeklyEur, 567000)
    assert.equal(result.salaryEstimated, true)
  })
}
