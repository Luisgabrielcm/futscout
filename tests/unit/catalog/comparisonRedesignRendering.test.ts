import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import type { SelectedPlayer } from '../../../types/playerSelection'
import * as comparison from '../../../lib/playerComparison'

const player = (slug: string, extra: Partial<SelectedPlayer> = {}): SelectedPlayer => ({
  id: slug, slug, name: 'Player ' + slug, position: 'ATA', age: 25, club: 'Verified club', clubSlug: 'verified-club',
  nationality: 'France', confirmedAdditionalNationalities: ['IT'], additionalNationalitySources: { IT: 'Wikidata' },
  league: 'Verified league', leagueSlug: 'verified-league', baseOverall: 80, potential: 90, dynamicOverall: null,
  marketValue: 1000000, form: null, valueTrend: null,
  attributes: { pace: 80, shooting: 81, passing: 82, dribbling: 83, defending: 84, physical: 85 }, ...extra,
})
const Comparison = loadCatalogModule<typeof import('../../../app/components/PlayerComparison')>('app/components/PlayerComparison.tsx', { '../../lib/playerComparison': comparison }).default
const Summary = loadCatalogModule<typeof import('../../../app/components/ComparisonPlayerSummary')>('app/components/ComparisonPlayerSummary.tsx', {}).default

for (const locale of ['pt', 'en'] as const) test(locale + ': compact three-column main table precedes closed complementary sections', () => {
  const html = renderToStaticMarkup(createElement(Comparison, { locale, players: [player('a'), player('b')] }))
  const main = html.slice(html.indexOf('<table'), html.indexOf('</table>') + 8)
  assert.deepEqual([...main.matchAll(/data-indicator="([^"]+)"/g)].map(row => row[1]),
    ['overall','potential','age','market','salary','pace','shooting','passing','dribbling','defending','physical'])
  assert.match(main, /<th scope="col">Player a<\/th><th scope="col">[^<]+<\/th><th scope="col">Player b<\/th>/)
  assert.match(main, /data-indicator="overall"><td>80<\/td><th scope="row">OVR EA<\/th><td>80<\/td>/)
  assert.doesNotMatch(main, /data-indicator="contract"|data-indicator="clause"|comparisonPhoto|comparisonRadarGrid|PlayStyles|FC IQ/)
  assert.deepEqual([...html.matchAll(/data-comparison-section="([^"]+)"/g)].map(row => row[1]), ['radar','attributes','playstyles','fciq','contract','actions'])
  assert.equal((html.match(/<details\b/g) ?? []).length, 6)
  assert.doesNotMatch(html, /<details[^>]*\bopen(?:=|\s|>)/)
  assert.match(html, /data-indicator="contract"/); assert.match(html, /data-indicator="clause"/)
})

test('age, salary and market value remain neutral while greater sporting ratings retain their original highlight', () => {
  const html = renderToStaticMarkup(createElement(Comparison, { players: [player('a', { age: 40, marketValue: 99000000, baseOverall: 95,
    careerEconomicCells: { salary: { value: '€900000/semana', source: 'EA SPORTS FC 27' }, contract: null, clause: null } }), player('b', { age: 20 })] }))
  for (const metric of ['age','market','salary']) {
    const row = html.match(new RegExp('<tr[^>]+data-indicator="' + metric + '"[^>]*>([\\s\\S]*?)</tr>'))?.[1]
    assert(row); assert.doesNotMatch(row, /comparisonHigher|Maior valor|Melhor/)
  }
  assert.match(html, /data-indicator="overall"><td class="comparisonHigher">95/)
})

for (const context of ['GAME','REAL'] as const) test(context + ': identity retains verified nationalities and entity links without duplicating age or overall', () => {
  const html = renderToStaticMarkup(createElement(Summary, { player: player('a'), locale: 'pt', context }))
  assert.match(html, new RegExp('href="/pt/jogadores/a' + (context === 'REAL' ? '/vida-real' : '') + '"'))
  assert.match(html, new RegExp('href="/pt/clubes/verified-club\\?membershipContext=' + context + '"'))
  assert.match(html, new RegExp('href="/pt/ligas/verified-league\\?membershipContext=' + context + '"'))
  assert.match(html, /Fonte: Wikidata/)
  assert.doesNotMatch(html, /OVR EA|25 anos|convocados|call-ups/)
})
