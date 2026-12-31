import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createHash } from 'node:crypto'
import { getCountryFlag } from '../../../lib/countryFlags'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import { catalogPlayer } from '../../fixtures/catalogPlayer'
import { mapDatabasePlayer } from '../../../mappers/mapDatabasePlayer'

for (const locale of ['pt', 'en'] as const) for (const context of ['GAME', 'REAL'] as const) {
  test(`${locale}/${context}: header flags are unique, primary first and link to the full citizenship directory`, () => {
    const { default: Flags } = loadCatalogModule<typeof import('../../../app/components/PlayerNationalityFlags')>('app/components/PlayerNationalityFlags.tsx', {})
    const render = (additional: readonly string[] = [], primary: string | null = 'France') => renderToStaticMarkup(createElement(Flags, { locale, context, primary, confirmedAdditional: additional }))
    const urls = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map(([,u]) => new URL(u.replaceAll('&amp;', '&'), 'https://test.invalid'))
    assert.equal(urls(render()).length, 1)
    const dual = render(['FR', 'Italy', 'IT'])
    assert.deepEqual(urls(dual).map(u => u.pathname), [`/${locale}/selecoes/fr`, `/${locale}/selecoes/it`])
    for (const u of urls(dual)) { assert.equal(u.searchParams.get('membershipContext'), context); assert.equal(u.searchParams.get('economicContext'), context); assert(!u.searchParams.has('squad')) }
    assert.equal((dual.match(/width="24" height="18"/g) ?? []).length, 2)
    assert.equal((dual.match(/aria-label=/g) ?? []).length, 2)
    assert.equal(render([], null), '')
    const player = mapDatabasePlayer(catalogPlayer({ nationality: 'France', externalId: null }))
    const header = context === 'GAME'
      ? createElement(loadCatalogModule<typeof import('../../../app/components/PlayerHeader')>('app/components/PlayerHeader.tsx', {}).default, { locale, player, confirmedAdditionalNationalities: ['Italy'] })
      : createElement(loadCatalogModule<typeof import('../../../app/components/PlayerRealLifeHeader')>('app/components/PlayerRealLifeHeader.tsx', {}).default, { locale, player: { ...player, imageUrl: null, eaCatalogClub: null, approvedCurrentClub: null }, economics: createElement('div'), confirmedAdditionalNationalities: ['Italy'] })
    assert.equal(urls(renderToStaticMarkup(header)).filter(u => u.pathname.includes('/selecoes/')).length, 2)
  })
}

test('profile citizenship projection shares the existing source/hash, identity and context checks without inferring a team', () => {
  const proof = { playerId: 'p', eaId: '123', birthDate: '2000-01-01', countryCode: 'IT', context: 'REAL', kind: 'CITIZENSHIP', status: 'VERIFIED', sourceKind: 'OFFICIAL_CITIZENSHIP', sourceUrl: 'https://official.invalid/citizenship', sourceSha256: 'a'.repeat(64), observedAt: '2026-01-01T00:00:00Z' }
  const bytes = Buffer.from(JSON.stringify({ schemaVersion: 1, records: [proof] }))
  const { profileNationalityCodes } = loadCatalogModule<typeof import('../../../services/nationalityEvidence.server')>('services/nationalityEvidence.server.ts', { 'server-only': {}, '../lib/countryFlags': { getCountryFlag }, '../lib/selectedEaCatalog.server': { selectedEaCatalog: () => null }, 'node:fs': { readFileSync: (p: string) => p.endsWith('binding.json') ? Buffer.from(JSON.stringify({ sha256: createHash('sha256').update(bytes).digest('hex') })) : bytes } })
  const owner = { id: 'p', eaId: '123', dateOfBirth: '2000-01-01' }
  assert.deepEqual([...profileNationalityCodes(owner, 'REAL')], ['IT'])
  assert.equal(profileNationalityCodes(owner, 'GAME').length, 0)
  for (const invalid of [{ ...owner, eaId: '124' }, { ...owner, id: 'other' }, { ...owner, dateOfBirth: '2001-01-01' }, { ...owner, dateOfBirth: 'invalid' }, { id: 'p' }]) assert.equal(profileNationalityCodes(invalid, 'REAL').length, 0)
})
