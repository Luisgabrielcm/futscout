import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import { comparisonIdentity } from '../../../lib/comparisonFlow'
import type { SelectedPlayer } from '../../../types/playerSelection'

for (const locale of ['pt', 'en'] as const) for (const context of ['GAME', 'REAL'] as const) {
  test(`${locale}/${context}: comparison citizenship retains its identified non-official source`, () => {
    const Identity = loadCatalogModule<typeof import('../../../app/components/ComparisonPlayerIdentity')>('app/components/ComparisonPlayerIdentity.tsx', {}).default
    const player = comparisonIdentity({ slug: 'fixture', name: 'Fixture', nationality: 'France', confirmedAdditionalNationalities: ['FR', 'IT'],
      additionalNationalitySources: { FR: 'Wikidata', IT: 'Wikidata' }, club: null, position: 'ATA', secondaryPositions: [], age: 25, baseOverall: 80 } as unknown as SelectedPlayer, context)
    const html = renderToStaticMarkup(createElement(Identity, { player, locale, context }))
    assert.match(html, locale === 'pt' ? /Fonte: Wikidata/ : /Source: Wikidata/)
    assert.ok(html.includes(`/${locale}/selecoes/it?economicContext=${context}&amp;membershipContext=${context}`))
    assert.match(html, locale === 'pt' ? /Todos os jogadores/ : /All players/)
    assert.doesNotMatch(html, /convoc|call.up|sourceHash|statementId|OFFICIAL_CITIZENSHIP|EA_SQUADS/)
    assert.equal(html.includes('OVR EA 80'), context === 'GAME')
  })
}
