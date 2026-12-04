import test from 'node:test'
import assert from 'node:assert/strict'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'

test('catalogue reader forwards existing Game exclusion without suppressing salaries or permitted references', async () => {
  const tx = {} as Parameters<typeof import('../../../services/fc27CatalogRead.server').readCatalogEconomics>[0]
  const players = [{ id: 'joint-excluded', gameEconomicsExcluded: true },
    { id: 'native-excluded', gameEconomicsExcluded: true }, { id: 'allowed', gameEconomicsExcluded: false }]
  const reader = loadCatalogModule<typeof import('../../../services/fc27CatalogRead.server')>('services/fc27CatalogRead.server.ts', {
    'server-only': {},
    './fc27EconomicRead.server': { readFC27EconomicBatch: async (received: unknown) => { assert.equal(received, tx); return new Map() } },
    './adminEconomic.server': { readManualEconomics: async () => new Map(), manualWage: () => undefined },
    './researchEconomicRead.server': { readResearchEconomics: async (_ids: unknown, received: unknown) => {
      assert.equal(received, tx)
      return new Map(players.map(p => [p.id, { contract: { until: '2034', precision: 'YEAR' },
        clause: { status: 'YES', amount: '1234', currency: 'EUR', conditions: null, validUntil: null },
        salary: { value: { weeklyAmount: '300', weeklyEur: '300', currency: 'EUR', taxType: 'UNKNOWN', composition: 'UNKNOWN', season: '2026' }, sourceUrl: 'https://example.test/source', sourcePublishedOn: null } }]))
    } },
    '../lib/genericGameWage.server': { readGenericGameWage: () => undefined },
  })
  const values = await reader.readCatalogEconomics(tx, players, 'GAME', 'en')
  for (const p of players.slice(0, 2)) {
    assert.equal(values.get(p.id)?.weeklyEur, 300)
    assert.equal(values.get(p.id)?.contractYear, null)
    assert.equal(values.get(p.id)?.clauseEur, null)
  }
  assert.equal(values.get('allowed')?.contractYear, 2034)
  assert.equal(values.get('allowed')?.clauseEur, 1234)
})
