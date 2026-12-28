import test from 'node:test'
import assert from 'node:assert/strict'
import { catalogEconomics, effectiveEconomicParams, matchesCatalogEconomics, compareCatalogEconomics } from '../../../lib/fc27CatalogEconomics'
import { parsePlayerCatalogParams, playerCatalogQuery } from '../../../lib/playerCatalogParams'
import { type CareerEconomicView } from '../../../lib/fc27Economics'
import * as policy from '../../../lib/fc27Economics'
import { projectFC27PublicEconomics } from '../../../lib/fc27PublicProjection'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import * as mapper from '../../../mappers/mapDatabasePlayer'
import { catalogPlayer } from '../../fixtures/catalogPlayer'
import * as order from '../../../lib/playerCatalogOrder'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const game: CareerEconomicView = { source: 'EA SPORTS FC 27', salary: { amount: 120, currency: 'EUR', period: 'WEEK' },
  contractYear: 2030, clause: { status: 'UNKNOWN', amount: null, currency: null } }
const cells = catalogEconomics('GAME', game, undefined, undefined, 'p')

test('official squad contract is a year-only Game fallback with no changes to other economic cells', () => {
  const squad: CareerEconomicView = {
    source: 'EA SPORTS FC 27', salary: null, contractYear: null, squadContractYear: 2028,
    clause: { status: 'UNKNOWN', amount: null, currency: null },
  }
  const clause = { status: 'YES' as const, amount: '500', currency: 'EUR', conditions: null, validUntil: null }
  const old = { revisions: {}, clause }
  const pt = projectFC27PublicEconomics('GAME', squad, old, undefined, undefined, 'id', 'pt')
  assert.deepEqual(pt.cells.contract, { value: '2028', source: 'EA SPORTS FC 27 · Elenco oficial' })
  assert.equal(pt.contractYear, 2028)
  assert.equal(pt.clauseEur, 500)
  assert.equal(pt.cells.salary, null)
  const existing = { ...old, contract: { start: null, until: '2027-06-30', renewed: null } }
  assert.equal(projectFC27PublicEconomics('GAME', squad, existing, undefined, undefined, 'id', 'en').contractYear, 2027)
  assert.equal(projectFC27PublicEconomics('GAME', squad, old, undefined, undefined, 'id', 'en', false, true).contractYear, null)
  assert.equal(projectFC27PublicEconomics('REAL', squad, old, undefined, undefined, 'id', 'en').contractYear, null)
})

test('economic URL parsing is bounded, preserves market filters and rejects malformed inputs', () => {
  const parsed = parsePlayerCatalogParams({ minWeeklyWage: '120', maxContractYear: '2030', minReleaseClause: '0', maxValue: '500', economicContext: 'REAL', sort: 'wage-desc' })
  const query = playerCatalogQuery(parsed)
  assert.match(query, /maxValue=500/); assert.match(query, /economicContext=REAL/); assert.match(query, /sort=wage-desc/)
  assert.equal(parsePlayerCatalogParams({ minWeeklyWage: '-1', maxContractYear: '2030.5' }).minWeeklyWage, undefined)
  assert.equal(parsePlayerCatalogParams({ maxContractYear: '2030.5' }).maxContractYear, undefined)
  const closed = effectiveEconomicParams(parsed, false)
  assert.equal(closed.minWeeklyWage, undefined); assert.equal(closed.economicContext, undefined)
  assert.equal(closed.sort, 'overall-desc'); assert.equal(closed.maxValue, 500)
})
test('unknown clause does not become zero, nulls sort last in both directions and bounds are inclusive', () => {
  assert.equal(matchesCatalogEconomics(cells, { minReleaseClause: 0 }), false)
  assert.equal(matchesCatalogEconomics(cells, { minWeeklyWage: 120, maxWeeklyWage: 120, maxContractYear: 2030 }), true)
  assert.equal(matchesCatalogEconomics(cells, { minContractYear: 2031 }), false)
  for (const sort of ['wage-asc', 'wage-desc', 'contract-asc', 'clause-desc']) assert.equal(compareCatalogEconomics(undefined, cells, sort), sort.startsWith('clause-') ? 0 : 1)
})
test('Real FC27 salary is principal while manual contract and clause precedence remain intact', () => {
  const manual = { revisions: {}, salary: { weeklyEur: '300', taxType: 'GROSS' as const, composition: 'BASE' as const },
    contract: { start: null, until: '2028-06-30', renewed: null },
    clause: { status: 'NO' as const, amount: null, currency: null, conditions: null, validUntil: null } }
  const wage = { playerId: 'p', weeklyEur: 300, kind: 'MANUAL' as const, source: 'FutScout' as const, period: null,
    confidence: 'LOW' as const, contractVerified: false as const, classification: { taxType: 'GROSS' as const, composition: 'BASE' as const, method: 'MANUAL_ENTRY' as const } }
  const real = catalogEconomics('REAL', game, manual, wage, 'p', 'en')
  assert.equal(real.weeklyEur, 120); assert.equal(real.contractYear, 2028); assert.equal(real.clauseEur, null)
  assert.equal(real.cells.salary?.method, 'FC27_EXTRACTED')
  assert.equal(catalogEconomics('REAL', undefined, manual, wage, 'p').weeklyEur, 300)
  assert.equal(real.cells.clause?.value, 'No clause')
  const gbp = catalogEconomics('REAL', { ...game, clause: { status: 'YES', amount: 1000, currency: 'EUR' } },
    { ...manual, clause: { ...manual.clause, status: 'YES', amount: '500', currency: 'GBP' } }, wage, 'p')
  assert.equal(gbp.clauseEur, null)
  assert.match(gbp.cells.clause!.value, /GBP|£/)
  assert.equal(catalogEconomics('GAME', game, manual, wage, 'p').weeklyEur, 120)
})

test('service filters the whole candidate set before pagination and preserves market constraints in one read-only snapshot', async () => {
  const amounts = new Map([['a', 100], ['b', 300], ['c', 200]])
  let readonly = 0, queries = 0
  const service = loadCatalogModule<typeof import('../../../services/playerService')>('services/playerService.ts', {
    'server-only': {}, '../lib/prisma': { prisma: { $queryRaw: async (query: { text: string }) => {
      assert.match(query.text, /SELECT DISTINCT s\."contentHash"/)
      assert.match(query.text, /s\.provider='FUTSCOUT_VALUE'/)
      return []
    } } }, '../mappers/mapDatabasePlayer': mapper,
    'next/cache': { unstable_cache: (fn: unknown) => fn },
    '../lib/publicCacheVersion.server': { readPublicCacheVersion: async () => null },
    '../lib/playerCatalogOrder': order, '../lib/fc27Economics': { ...policy, FC27_POLICY: { ...policy.FC27_POLICY,
      enabled: true, commercialRights: 'CONFIRMED', rightsEvidence: 'TEST', artifactHash: 'a'.repeat(64) } },
    '../lib/prismaReadOnly': { withPrismaReadOnly: async (_: unknown, read: (tx: unknown) => unknown) => {
      readonly++
      return read({ player: { findMany: async (args: { where: { id?: { in: string[] } }; select?: unknown }) => {
        queries++
        if (args.select) { assert.match(JSON.stringify(args.where), /economicCurrents/); return ['a', 'b', 'c'].map(id => ({ id, apiFootballId: id === 'b' ? null : 1 })) }
        return args.where.id!.in.map(id => catalogPlayer({ id }))
      } } })
    } },
    './fc27CatalogRead.server': { readCatalogEconomics: async () => new Map([...amounts].map(([id, n]) => [id, { ...cells, weeklyEur: n }])) },
    './clubMembershipCatalog.server': { readDirectoryJointSelections: async () => new Map() },
    './brandAssetReadService': { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
  })
  const result = await service.getPlayers({ minWeeklyWage: 150, maxValue: 1000, sort: 'wage-desc', page: 2, pageSize: 1, economicContext: 'REAL' })
  assert.equal(result.total, 2); assert.equal(result.totalPages, 2); assert.equal(result.players[0].id, 'c')
  assert.equal(readonly, 1); assert.equal(queries, 2)
})

test('compact search uses one context and exposes both directions for every sortable column', () => {
  const { default: Search } = loadCatalogModule<typeof import('../../../app/components/PlayersSearch')>('app/components/PlayersSearch.tsx', {
    react: { ...React, useState: (initial: unknown) => [initial, () => {}], useTransition: () => [false, () => {}] },
    'next/navigation': { useRouter: () => ({ push: () => {} }) },
  })
  const html = renderToStaticMarkup(React.createElement(Search, { playerCount: 0, leagues: [], locale: 'en', applied: { membershipContext: 'REAL' } }))
  assert.match(html, /<option value="REAL" selected="">Real life/)
  for (const field of ['overall', 'potential', 'value', 'wage', 'age', 'name', 'position', 'nationality', 'club', 'league', 'contract'])
    for (const direction of ['asc', 'desc']) assert(html.includes(`value="${field}-${direction}"`))
  // Contract sorting is now an explicit PR #100 requirement. Keep unrelated
  // controls absent while positively checking both contract directions above.
  assert.doesNotMatch(html, /name="economicContext"|Minimum weekly salary|value="clause-desc"|More filters|Saved searches/)
})
