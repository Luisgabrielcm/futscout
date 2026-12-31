import assert from 'node:assert/strict'
import test from 'node:test'
import { selectComparisonPlayer, comparisonContext, comparisonIdentity } from '../../../lib/comparisonFlow'
import type { SelectedPlayer } from '../../../types/playerSelection'

test('selection fills free spaces in order and a full pair requires an explicit replacement', () => {
  assert.deepEqual(selectComparisonPlayer([], 'haaland'), { slugs: ['haaland'], status: 'added' })
  assert.deepEqual(selectComparisonPlayer(['haaland'], 'mbappe'), { slugs: ['haaland', 'mbappe'], status: 'added' })
  assert.deepEqual(selectComparisonPlayer(['haaland', 'mbappe'], 'keeper'), { slugs: ['haaland', 'mbappe'], status: 'full' })
  assert.deepEqual(selectComparisonPlayer(['haaland', 'mbappe'], 'keeper', 'haaland'), { slugs: ['keeper', 'mbappe'], status: 'replaced' })
  assert.deepEqual(selectComparisonPlayer(['haaland', 'mbappe'], 'keeper', 'mbappe'), { slugs: ['haaland', 'keeper'], status: 'replaced' })
})

test('duplicates, invalid identities and stale replacement intents cannot mutate the pair', () => {
  const pair = ['haaland', 'mbappe']
  assert.equal(selectComparisonPlayer(pair, 'haaland', 'mbappe').status, 'duplicate')
  assert.deepEqual(selectComparisonPlayer(pair, 'keeper', 'removed'), { slugs: pair, status: 'stale' })
  for (const slug of ['../private', 'javascript:alert(1)', '', 'a,b']) assert.equal(selectComparisonPlayer(pair, slug).status, 'invalid')
  assert.deepEqual(pair, ['haaland', 'mbappe'])
})

test('global context follows explicit route identity, then saved catalog, then workspace', () => {
  assert.equal(comparisonContext('/pt/jogadores/a/vida-real', new URLSearchParams('context=GAME'), 'GAME'), 'REAL')
  assert.equal(comparisonContext('/pt/jogadores/a/vida-real/historico', new URLSearchParams(), 'GAME'), 'REAL')
  assert.equal(comparisonContext('/pt/jogadores/a', new URLSearchParams({ catalog: 'membershipContext=REAL' }), 'REAL'), 'GAME')
  assert.equal(comparisonContext('/en/comparar', new URLSearchParams('context=REAL'), 'GAME'), 'REAL')
  assert.equal(comparisonContext('/pt/jogadores', new URLSearchParams('membershipContext=GAME'), 'REAL'), 'GAME')
  assert.equal(comparisonContext('/pt/clubes/a', new URLSearchParams({ catalog: 'membershipContext=REAL' }), 'GAME'), 'REAL')
  assert.equal(comparisonContext('/pt', new URLSearchParams(), 'REAL'), 'REAL')
})

test('compact DTO preserves verified presentation but excludes economics, sources and raw identifiers', () => {
  const player = { slug: 'haaland', name: 'Erling Haaland', image: '/fixture.svg', nationality: 'Norway',
    confirmedAdditionalNationalities: ['GB-ENG'], club: 'Fixture club', position: 'ATA', secondaryPositions: ['PE'],
    additionalNationalitySources: { 'GB-ENG': 'Wikidata', sourceHash: 'secret', unrelated: 'Wikidata' },
    age: 25, baseOverall: 90, marketValue: 123456, individualAttributes: { privateValue: 999 },
    transferContexts: { sourceHash: 'secret' }, externalId: '123', apiFootballId: 456 } as unknown as SelectedPlayer
  const game = comparisonIdentity(player, 'GAME'), real = comparisonIdentity(player, 'REAL')
  assert.equal(game.overall, 90); assert.equal(real.overall, null)
  assert.deepEqual(game.additionalNationalities, ['GB-ENG'])
  assert.deepEqual(game.additionalSources, { 'GB-ENG': 'Wikidata' })
  assert.deepEqual(Object.keys(game).sort(), ['additionalNationalities', 'additionalSources', 'age', 'club', 'clubImageUrl', 'image', 'name', 'nationality', 'overall', 'position', 'secondaryPositions', 'slug'].sort())
  assert.doesNotMatch(JSON.stringify(game), /marketValue|privateValue|sourceHash|secret|externalId|apiFootballId/)
})
