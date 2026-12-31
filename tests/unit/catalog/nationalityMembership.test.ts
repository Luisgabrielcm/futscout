import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { nationalityMemberships, gameNationalityLabel } from '../../../lib/nationalityMembership'
import { nationalityHref } from '../../../lib/connectedNavigation'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import { createHash } from 'node:crypto'
import { getCountryFlag } from '../../../lib/countryFlags'

test('nationality union includes non-called-up players and proven additional citizenship once', () => {
  const primary = Array.from({ length: 65 }, (_, i) => ({ id: String(i), nationality: i === 0 ? 'France' : 'Norway' }))
  const countries = nationalityMemberships(primary, [
    { id: '0', nationality: 'NO' }, { id: '1', nationality: 'Noruega' }, { id: '1', nationality: 'Norway' },
    { id: 'ineligible', nationality: 'Norway' },
  ])
  const norway = countries.find(country => country.slug === 'no')!
  assert.equal(norway.total, 65)
  assert.equal(new Set(norway.playerIds).size, 65)
  assert.equal(norway.playerIds.includes('ineligible'), false)
  assert.equal(norway.playerIds.slice(0, 24).length, 24)
  assert.equal(norway.playerIds.slice(48).length, 17)
  assert.equal(nationalityMemberships([{ id: '1', nationality: null }]).length, 0)
})

test('native country IDs resolve ambiguous Game labels without guessing', () => {
  assert.equal(gameNationalityLabel('Congo', 107, 'FC27'), 'Republic of the Congo')
  assert.equal(gameNationalityLabel('Congo', 107, 'FC28'), 'Congo')
  assert.equal(gameNationalityLabel('Congo', 107), 'Congo')
  assert.equal(gameNationalityLabel('Congo', 110), 'Congo')
  assert.equal(gameNationalityLabel('Congo'), 'Congo')
  assert.equal(gameNationalityLabel('France', 107), 'France')
  assert.equal(nationalityHref('pt', gameNationalityLabel('Congo', 107, 'FC27')!, 'GAME'), '/pt/selecoes/cg?economicContext=GAME&membershipContext=GAME')
})

test('identity and context mismatches never create additional nationality memberships', () => {
  const { provenAdditionalNationalities } = loadCatalogModule<typeof import('../../../services/nationalityEvidence.server')>(
    'services/nationalityEvidence.server.ts', { 'server-only': {}, 'node:fs': {}, '../lib/countryFlags': { getCountryFlag: () => null },
      '../lib/selectedEaCatalog.server': { selectedEaCatalog: () => null } })
  const identity = { id: 'player', externalId: '123', dateOfBirth: new Date('2000-01-01Z') }
  const evidence = { playerId: 'player', eaId: '123', birthDate: '2000-01-01', countryCode: 'NO', context: 'REAL' as const,
    kind: 'CITIZENSHIP' as const, status: 'VERIFIED' as const, sourceKind: 'OFFICIAL_CITIZENSHIP' as const,
    sourceUrl: 'https://official.invalid/proof', sourceSha256: 'a'.repeat(64), observedAt: '2026-01-01Z' }
  assert.equal(provenAdditionalNationalities([evidence], [identity], 'REAL').length, 1)
  assert.equal(provenAdditionalNationalities([evidence], [identity], 'GAME').length, 0)
  assert.equal(provenAdditionalNationalities([{ ...evidence, eaId: '124' }], [identity], 'REAL').length, 0)
  assert.equal(provenAdditionalNationalities([{ ...evidence, birthDate: '2001-01-01' }], [identity], 'REAL').length, 0)
})

test('optional evidence fails closed on corrupt bytes, wrong source/context and unverified citizenship', () => {
  const proof = { playerId: 'player', eaId: '123', birthDate: '2000-01-01', countryCode: 'NO', context: 'REAL',
    kind: 'CITIZENSHIP', status: 'VERIFIED', sourceKind: 'OFFICIAL_CITIZENSHIP', sourceUrl: 'https://official.invalid/proof',
    sourceSha256: 'b'.repeat(64), observedAt: '2026-01-01T00:00:00Z' }
  const reader = (record: object, corrupt = false) => {
    const bytes = Buffer.from(JSON.stringify({ schemaVersion: 1, records: [record] }))
    return loadCatalogModule<typeof import('../../../services/nationalityEvidence.server')>('services/nationalityEvidence.server.ts', {
      'server-only': {}, '../lib/countryFlags': { getCountryFlag },
      '../lib/selectedEaCatalog.server': { selectedEaCatalog: () => ({ sourceSha256: 'a'.repeat(64) }) },
      'node:fs': { readFileSync: (path: string) => path.endsWith('binding.json')
        ? Buffer.from(JSON.stringify({ sha256: corrupt ? '0'.repeat(64) : createHash('sha256').update(bytes).digest('hex') })) : bytes },
    }).readNationalityEvidence
  }
  assert.equal(reader(proof)().length, 1)
  assert.throws(reader(proof, true), /NATIONALITY_EVIDENCE_HASH/)
  assert.throws(reader({ ...proof, status: 'UNVERIFIED' }), /NATIONALITY_EVIDENCE_PROVENANCE/)
  assert.throws(reader({ ...proof, kind: 'NATIONAL_TEAM_APPEARANCE' }), /NATIONALITY_EVIDENCE_PROVENANCE/)
  assert.throws(reader({ ...proof, context: 'GAME' }), /NATIONALITY_EVIDENCE_CONTEXT/)
  assert.throws(reader({ ...proof, context: 'GAME', sourceKind: 'EA_SQUADS', gameSnapshotSha256: 'b'.repeat(64) }), /NATIONALITY_EVIDENCE_CONTEXT/)
  assert.equal(reader({ ...proof, context: 'GAME', sourceKind: 'EA_SQUADS', gameSnapshotSha256: 'a'.repeat(64) })().length, 1)
})

for (const locale of ['pt', 'en'] as const) for (const game of [true, false]) {
  test(`${locale}/${game ? 'GAME' : 'REAL'}: only confirmed national teams appear below the header`, () => {
    const { PlayerNationalContext } = loadCatalogModule<typeof import('../../../app/components/PlayerTeamDetails')>('app/components/PlayerTeamDetails.tsx', {})
    const html = renderToStaticMarkup(createElement(PlayerNationalContext, { locale, game, nationality: 'Norway', teams: [{ id: '1352', name: 'Norway' }] }))
    const urls = [...html.matchAll(/href="([^"]+)"/g)].map(([, value]) => new URL(value.replaceAll('&amp;', '&'), 'https://test.invalid'))
    assert.equal(urls.filter(url => !url.searchParams.has('squad')).length, 1)
    assert.equal(urls.filter(url => url.searchParams.has('squad')).length, 1)
    assert(!html.includes(locale === 'pt' ? '>Nacionalidade<' : '>Nationality<'))
    assert.equal((html.match(/class="gameTeamCompetition"/g) ?? []).length, 1)
    assert.equal(renderToStaticMarkup(createElement(PlayerNationalContext, { locale, game, nationality: 'Norway', teams: [] })), '')
    assert(html.includes(locale === 'pt' ? 'Ver seleção' : 'View national team'))
    assert.equal(nationalityHref(locale, 'Norway', game ? 'GAME' : 'REAL')?.includes('squad='), false)
  })
}
