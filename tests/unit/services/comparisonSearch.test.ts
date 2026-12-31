import assert from 'node:assert/strict'
import test from 'node:test'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'

function fixture(fail = false) {
  const calls: unknown[][] = []
  const route = loadCatalogModule<typeof import('../../../app/api/comparison/players/route')>('app/api/comparison/players/route.ts', {
    '../../../../services/comparisonIdentity.server': {
      searchComparisonPlayers: async (...args: unknown[]) => { calls.push(args); if (fail) throw Error('private database address'); return { players: [], page: 1, totalPages: 1 } },
      selectedComparisonIdentities: async (...args: unknown[]) => { calls.push(args); if (fail) throw Error('private database address'); return [] },
    },
  }, { Response })
  return { calls, get: (query: string) => route.GET(new Request('https://fixture.invalid/api/comparison/players?' + query)) }
}

test('short queries and invalid requests do not read the catalogue', async () => {
  const f = fixture()
  assert.equal((await f.get('locale=pt&context=GAME&q=a')).status, 200)
  for (const query of ['locale=fr&context=GAME&q=abc', 'locale=pt&context=UT&q=abc', 'locale=pt&context=GAME&q=abc&page=-1',
    'locale=pt&context=GAME&q=abc&players=a,b', 'locale=pt&context=GAME&q=' + 'a'.repeat(121)]) assert.equal((await f.get(query)).status, 400)
  assert.deepEqual(f.calls, [])
})

test('search carries exact language/context/page to the shared reader; selected IDs stay bounded', async () => {
  const f = fixture()
  const result = await f.get('locale=en&context=REAL&q=Mbapp%C3%A9&page=2')
  assert.equal(result.headers.get('Cache-Control'), 'private, no-store')
  assert.deepEqual(await result.json(), { players: [], page: 1, totalPages: 1 })
  assert.deepEqual(f.calls[0], ['Mbappé', 'en', 'REAL', 2])
  await f.get('locale=pt&context=GAME&players=haaland,haaland,mbappe,extra')
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls[1])), [['haaland', 'mbappe'], 'pt', 'GAME'])
})

test('provider failures preserve a fixed error response without exposing private details', async () => {
  const f = fixture(true)
  for (const query of ['q=Haaland', 'players=haaland,mbappe']) {
    const result = await f.get('locale=pt&context=GAME&' + query)
    assert.equal(result.status, 503)
    assert.deepEqual(await result.json(), { error: 'COMPARISON_SEARCH_UNAVAILABLE' })
  }
})

test('typing uses the central eligible catalogue reader without economic expansion', async () => {
  const calls: unknown[][] = []
  const service = loadCatalogModule<typeof import('../../../services/comparisonIdentity.server')>('services/comparisonIdentity.server.ts', {
    'server-only': {}, './playerService': { getPlayers: async (...args: unknown[]) => { calls.push(args); return { players: [], page: 2, totalPages: 3 } } },
    './playerSelectionService': { getContextualSelectedPlayers: async (...args: unknown[]) => { calls.push(args); return [] } },
  })
  assert.deepEqual(JSON.parse(JSON.stringify(await service.searchComparisonPlayers('Haaland', 'pt', 'GAME', 2))), { players: [], page: 2, totalPages: 3 })
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0])), [{ search: 'Haaland', membershipContext: 'GAME', page: 2, pageSize: 12 }, { publicSearch: true, locale: 'pt', skipEconomics: true }])
  await service.selectedComparisonIdentities(['haaland', 'haaland', 'mbappe', 'extra'], 'en', 'REAL')
  assert.deepEqual(JSON.parse(JSON.stringify(calls[1])), [['haaland', 'mbappe'], 2, 'en', 'REAL'])
})
