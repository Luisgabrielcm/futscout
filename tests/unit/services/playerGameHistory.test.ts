import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { ratingHistoryRow } from '../../../lib/gameHistory'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'

test('rating history requires an explicit FC27 context and does not infer update date or availability', () => {
  const row = { sourceContext: JSON.stringify({ gameVersion: 'FC27', catalogVersion: '1199', endpoint: 'PRIVATE_ENDPOINT' }), createdAt: new Date('2026-12-05T00:00:00Z'), overall: 90, primaryPosition: 'MC' }
  const result = ratingHistoryRow(row)!
  assert.equal(result.version, '1199'); assert.equal(result.sourceDate, null); assert.equal(result.available, null)
  assert(!JSON.stringify(result).includes('PRIVATE_ENDPOINT'))
  assert.equal(ratingHistoryRow({ ...row, sourceContext: '{' }), null)
  assert.equal(ratingHistoryRow({ ...row, sourceContext: '{"gameVersion":"FC26"}' }), null)
})

test('history uses the read-only transaction, scopes player identity and bounds queries', async () => {
  let reads = 0
  const tx = {
    player: { findFirst: async (args: { where: { slug: string; eaImportVisibility: string } }) => { assert.equal(args.where.eaImportVisibility, 'PUBLIC'); return { id: 'local', externalId: '123', name: 'Example' } } },
    eaPlayerRatingSnapshot: { findMany: async (args: { where: unknown; take: number }) => { assert.equal(args.take, 50); assert.deepEqual(JSON.parse(JSON.stringify(args.where)), { playerId: 'local', externalId: '123' }); return [] } },
    $queryRaw: async (sql: TemplateStringsArray, id: string) => {
      reads++; assert.equal(id, '123'); assert.match(sql.join(''), /depth<24/); assert.match(sql.join(''), /LIMIT 25/)
      assert.match(sql.join(''), /IN \('SQUADS','EA_RATINGS'\)/)
      return [{ summary: { rosterVersion: '1199', edition: 'FC27', updatedAt: null, lastDetectedAt: '2026-12-05T00:00:00Z', kind: 'SQUADS', conflicts: ['PRIVATE'] }, state: null }]
    },
  }
  const service = loadCatalogModule<typeof import('../../../services/playerGameHistory.server')>('services/playerGameHistory.server.ts', {
    'server-only': {}, '../lib/prisma': { prisma: {} }, '../lib/gameHistory': { ratingHistoryRow },
    '../lib/prismaReadOnly': { withPrismaReadOnly: async (_db: unknown, fn: (tx: unknown) => unknown) => fn(tx) },
  }, { process: { env: { FUTSCOUT_EA_TRACKING_METADATA_READ_ENABLED: '1' } } })
  const result = await service.readPlayerGameHistory('example')
  assert.equal(reads, 1); assert.equal(result?.rows.length, 0); assert.equal(result?.roster?.version, '1199')
  assert(!JSON.stringify(result).includes('PRIVATE'))
})

for (const locale of ['pt', 'en'] as const) test(`${locale}: Game history is separate from Real Life and does not manufacture player changes`, async () => {
  const page = loadCatalogModule<typeof import('../../../app/[locale]/jogadores/[slug]/historico/page')>('app/[locale]/jogadores/[slug]/historico/page.tsx', {
    'next/navigation': { notFound: () => { throw Error('NOT_FOUND') } },
    '../../../../../services/playerGameHistory.server': { readPlayerGameHistory: async () => ({ name: 'Example', rows: [], roster: { edition: 'FC27', version: '1199', kind: 'SQUADS' } }) },
    '../../../../components/PlayerExperienceNav': () => null,
  })
  const html = renderToStaticMarkup(await page.default({ params: Promise.resolve({ slug: 'example', locale }) }))
  assert.match(html, locale === 'pt' ? /Histórico Game/ : /Game history/)
  assert.match(html, /1199/)
  assert.match(html, locale === 'pt' ? /Ainda não há alterações individuais FC27 publicadas/ : /No individual FC27 changes have been published/)
  assert.doesNotMatch(html, /PRIVATE|\/admin|location=/)
})

test('unknown or nonpublic history is 404', async () => {
  const page = loadCatalogModule<typeof import('../../../app/[locale]/jogadores/[slug]/historico/page')>('app/[locale]/jogadores/[slug]/historico/page.tsx', {
    'next/navigation': { notFound: () => { throw Error('NOT_FOUND') } },
    '../../../../../services/playerGameHistory.server': { readPlayerGameHistory: async () => null },
    '../../../../components/PlayerExperienceNav': () => null,
  })
  await assert.rejects(page.default({ params: Promise.resolve({ slug: 'private' }) }), /NOT_FOUND/)
})
