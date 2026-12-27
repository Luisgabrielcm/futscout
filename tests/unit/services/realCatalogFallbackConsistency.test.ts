import test from 'node:test'
import assert from 'node:assert/strict'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import { realPublicEconomics } from '../../../lib/realPublicEconomics'
import { matchesCatalogEconomics } from '../../../lib/fc27CatalogEconomics'
import type { CareerEconomicView } from '../../../lib/fc27Economics'

for (const locale of ['pt','en'] as const) test(`${locale}: Real filtering resolves the same bounded Game fallback as the displayed card/profile`, async () => {
  const calls: { ids: string[]; context: string }[] = [], tx = {} as never
  const game: CareerEconomicView = { source: 'EA SPORTS FC 27', salary: { amount: 500, currency: 'EUR', period: 'WEEK' }, contractYear: 2030, clause: { status: 'YES', amount: 25000, currency: 'EUR' } }
  const selected = { available: true, club: { eaId: '1', name: 'Synthetic club', shirt: null }, lastVersion: 'synthetic' }
  const service = loadCatalogModule<typeof import('../../../services/fc27CatalogRead.server')>('services/fc27CatalogRead.server.ts', {
    'server-only': {},
    './fc27EconomicRead.server': { readFC27EconomicBatch: async (sameTx: unknown, ids: string[], context: string) => { assert.equal(sameTx, tx); calls.push({ ids, context }); return context === 'GAME' ? new Map(ids.map(id => [id, game])) : new Map() } },
    './adminEconomic.server': { readManualEconomics: async () => new Map(), manualWage: () => undefined },
    './researchEconomicRead.server': { readResearchEconomics: async () => new Map() },
    './realEconomicGapReferences.server': { readRealEconomicGapReference: () => ({ salary: null, contract: null, clause: null }), readReviewedRealClub: () => null },
    '../lib/selectedEaCatalog.server': { selectedEaPlayer: () => selected },
  })
  const players = [{ id: 'a', externalId: '900001', dateOfBirth: new Date('2000-01-01') }, { id: 'b', externalId: '900002', dateOfBirth: new Date('2000-01-01') }]
  const result = await service.readCatalogEconomics(tx, players, 'REAL', locale)
  const displayed = realPublicEconomics({ id: 'a', locale, manual: undefined, research: undefined, wage: undefined, selected: selected as never, gameFallback: game, references: { salary: null, contract: null, clause: null } })
  assert.equal(result.get('a')?.cells.salary?.value, displayed.cells.salary?.value)
  assert.equal(result.get('a')?.weeklyEur, 500); assert.equal(result.get('a')?.contractYear, 2030); assert.equal(result.get('a')?.clauseEur, 25000)
  assert.equal(matchesCatalogEconomics(result.get('a')!, { minWeeklyWage: 499, maxWeeklyWage: 501 }), true)
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [{ ids: ['a','b'], context: 'REAL' }, { ids: ['a','b'], context: 'GAME' }])
})
