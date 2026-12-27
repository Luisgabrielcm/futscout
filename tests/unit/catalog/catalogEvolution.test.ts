import assert from 'node:assert/strict'
import test from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { realPublicEconomics, economicCellEur } from '../../../lib/realPublicEconomics'
import { playerCardEconomics } from '../../../lib/playerCardEconomics'
import { parsePlayerCatalogParams, playerCatalogQuery } from '../../../lib/playerCatalogParams'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import type { Player } from '../../../types/player'

const blank = { salary: null, contract: null, clause: null }
for (const locale of ['pt', 'en'] as const) {
  test(`${locale}: Real published reference wins over Game fallback in display and ordering`, () => {
    const wage = { playerId: 'p', weeklyEur: 567000, kind: 'ESTIMATE' as const, source: 'FutScout' as const,
      confidence: 'LOW' as const, contractVerified: false as const, period: null }
    const result = realPublicEconomics({ id: 'p', locale, wage, manual: undefined, research: undefined, references: blank,
      game: { salary: { amount: 615600, currency: 'EUR', period: 'WEEK' }, source: 'EA SPORTS FC 27', contractYear: 2034,
        clause: { amount: null, currency: null, status: 'UNKNOWN' } } })
    assert.equal(result.weeklyEur, 567000)
    assert.match(result.cells.salary!.value, /567/)
    const player = { id: 'p', transferContext: 'REAL', marketValue: null, careerEconomicCells: result.cells } as Player
    assert.equal(playerCardEconomics(player, locale).salary, '€ 567K')
  })
  test(`${locale}: currencies, unknowns, zero and provenance are preserved`, () => {
    const result = realPublicEconomics({ id: 'p', locale, manual: undefined, research: undefined, wage: undefined,
      references: { ...blank, salary: { value: locale === 'pt' ? 'GBP 95.000/semana' : 'GBP 95,000/week', source: 'Historical reference' } } })
    assert.equal(result.weeklyEur, null)
    assert.match(result.cells.salary!.value, /GBP/)
    assert.equal(economicCellEur('€ NaN', locale), null)
    assert.equal(economicCellEur('—', locale), null)
    assert.equal(economicCellEur('€ 0', locale), 0)
    assert.equal(result.cells.salary!.source, 'Historical reference')
  })
}
test('numeric bounds round-trip through URLs without losing economic or membership context', () => {
  const params = parsePlayerCatalogParams({ minAge: 18, maxAge: 23, minOverall: 75, maxOverall: 85,
    maxWeeklyWage: 100000, membershipContext: 'REAL' })
  assert.deepEqual(parsePlayerCatalogParams(Object.fromEntries(new URLSearchParams(playerCatalogQuery(params)))), params)
  assert.equal(parsePlayerCatalogParams({ minAge: -1, maxOverall: 100 }).maxOverall, undefined)
})
test('compact rows and cards share the economic presenter; filters do not load the full catalogue into the client', () => {
  const list = readFileSync('app/components/CatalogPlayerList.tsx', 'utf8')
  const card = readFileSync('app/components/PlayerCard.tsx', 'utf8')
  const views = readFileSync('app/components/CatalogViews.tsx', 'utf8')
  assert.doesNotMatch(list, /data-profile-card-link/)
  assert.match(list, /playerCardEconomics\(p, locale\)/)
  assert.match(card, /playerCardEconomics\(/)
  assert.doesNotMatch(views, /fetch\(|Player\[\]|getPlayers\(/)
  assert.match(views, /useSyncExternalStore/)
})
test('profile context precedes the header and shortcuts target actual sections', () => {
  for (const file of ['app/[locale]/jogadores/[slug]/page.tsx', 'app/[locale]/jogadores/[slug]/vida-real/page.tsx']) {
    const source = readFileSync(file, 'utf8')
    const body = source.slice(source.indexOf('return <main', source.includes('vida-real') ? 0 : source.indexOf('const header =')))
    assert(body.indexOf('<PlayerExperienceNav') < body.indexOf('id="profile-summary"'))
  }
  const Nav = loadCatalogModule<typeof import('../../../app/components/ProfileSectionLinks')>('app/components/ProfileSectionLinks.tsx', {}).default
  const html = renderToStaticMarkup(React.createElement(Nav, { locale: 'en', sections: [{ id: 'attributes', pt: 'Atributos', en: 'Attributes' }] }))
  assert.match(html, /href="#attributes"/)
  assert.match(html, /Attributes/)
  assert.doesNotMatch(html, /statistics|alternatives/)
})
