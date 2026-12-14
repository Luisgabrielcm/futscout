import test from 'node:test'
import assert from 'node:assert/strict'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import * as policy from '../../../lib/fc27Economics'
import { catalogPlayer } from '../../fixtures/catalogPlayer'
import * as mapper from '../../../mappers/mapDatabasePlayer'
import * as order from '../../../lib/playerCatalogOrder'

for (const sort of ['overall-desc', 'name-asc', 'potential-asc', 'potential-desc', 'value-asc', 'value-desc'] as const) {
  test(`navigation ${sort}: preserves exclusion and page order without card relations or artwork`, async () => {
    let ranked = 0
    const service = loadCatalogModule<typeof import('../../../services/playerService')>('services/playerService.ts', {
      'server-only': {}, '../mappers/mapDatabasePlayer': mapper, '../lib/playerCatalogOrder': order,
      '../lib/prisma': { prisma: {
        player: {
          count: async (args: { where: { slug: { not: string } } }) => {
            assert.equal(args.where.slug.not, 'origin'); return 30
          },
          findMany: async (args: { select: unknown; include?: unknown; where: { id?: { in: string[] }; slug?: { not: string } }; skip?: number; take?: number }) => {
            assert.deepEqual(JSON.parse(JSON.stringify(args.select)), { id: true, slug: true })
            assert.equal(args.include, undefined)
            if (args.where.id) return [{ id: 'b', slug: 'second' }, { id: 'a', slug: 'first' }]
            assert.equal(args.where.slug?.not, 'origin'); assert.equal(args.skip, 2); assert.equal(args.take, 2)
            return [{ id: 'a', slug: 'first' }, { id: 'b', slug: 'second' }]
          },
        },
        $queryRaw: async (q: { values: unknown[] }) => { ranked++; assert.ok(q.values.includes('origin')); return [{ id: 'a' }, { id: 'b' }] },
      } },
      './brandAssetReadService': { getBrandAssetsForEntities: () => { throw Error('NAVIGATION_MUST_NOT_READ_ARTWORK') } },
    })
    const page = await service.getPlayerNavigationPage({ sort, excludeSlug: 'origin', page: 2, pageSize: 2 }, 'en')
    assert.deepEqual(Array.from(page.slugs), ['first', 'second']); assert.equal(page.totalPages, 15)
    assert.equal(ranked, sort.startsWith('potential-') || sort.startsWith('value-') ? 1 : 0)
  })
}

for (const context of ['GAME', 'REAL'] as const) {
  test(`${context} economic navigation uses the full eligible set and existing numeric precedence before pagination`, async () => {
    const candidates = ['a', 'b', 'c'].map(id => catalogPlayer({ id, slug: `player-${id}` }))
    let scans = 0, pages = 0
    const service = loadCatalogModule<typeof import('../../../services/playerService')>('services/playerService.ts', {
      'server-only': {}, '../mappers/mapDatabasePlayer': mapper, '../lib/playerCatalogOrder': order, '../lib/prisma': { prisma: {} },
      '../lib/fc27Economics': { ...policy, FC27_POLICY: { ...policy.FC27_POLICY, enabled: true } },
      '../lib/prismaReadOnly': { withPrismaReadOnly: async (_db: unknown, read: (tx: unknown) => unknown) => read({
        player: { findMany: async (args: { where: { id?: { in: string[] } }; select: { slug?: boolean }; include?: unknown }) => {
          assert.equal(args.include, undefined)
          if (args.where.id) { pages++; assert.deepEqual(Array.from(args.where.id.in), ['c']); assert.equal(args.select.slug, true); return [candidates[2]] }
          scans++; return candidates
        } },
      }) },
      './fc27CatalogRead.server': { readCatalogEconomics: async (_tx: unknown, rows: { id: string }[], received: string) => {
        assert.equal(received, context); assert.deepEqual(Array.from(rows, r => r.id), ['a', 'b', 'c'])
        return new Map([['a', { weeklyEur: null, contractYear: null, clauseEur: null, cells: {} }],
          ['b', { weeklyEur: 300, contractYear: null, clauseEur: null, cells: {} }],
          ['c', { weeklyEur: 200, contractYear: null, clauseEur: null, cells: {} }]])
      } },
      './brandAssetReadService': { getBrandAssetsForEntities: () => { throw Error('NAVIGATION_MUST_NOT_DECORATE_CARDS') } },
    })
    const page = await service.getPlayerNavigationPage({ economicContext: context, minWeeklyWage: 150, sort: 'wage-desc', page: 2, pageSize: 1 }, 'pt')
    assert.deepEqual(Array.from(page.slugs), ['player-c']); assert.equal(page.totalPages, 2)
    assert.equal(scans, 1); assert.equal(pages, 1)
  })
}
