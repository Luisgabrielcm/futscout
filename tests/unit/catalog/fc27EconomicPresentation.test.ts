import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import { catalogPlayer } from '../../fixtures/catalogPlayer'
import { mapDatabasePlayer } from '../../../mappers/mapDatabasePlayer'
import { formatCurrency } from '../../../utils/formatCurrency'
import { careerEconomicCells, type CareerEconomicView } from '../../../lib/fc27Economics'

const { default: Header } = loadCatalogModule<typeof import('../../../app/components/PlayerHeader')>('app/components/PlayerHeader.tsx', {
  '../../utils/getOverallDifference': { getOverallDifference: () => 0 }, '../../utils/formatCurrency': { formatCurrency },
})
const { default: Career } = loadCatalogModule<typeof import('../../../app/components/PlayerCareer')>('app/components/PlayerCareer.tsx', {})
const view: CareerEconomicView = { source: 'EA SPORTS FC 27', salary: { amount: 1234, currency: 'EUR', period: 'WEEK' },
  contractYear: 2029, clause: { status: 'UNKNOWN', amount: null, currency: null } }
test('Game integration preserves exact existing market markup and displays year only, without a zero clause', () => {
  const player = { ...mapDatabasePlayer(catalogPlayer()), marketValue: 3000000 }
  const before = renderToStaticMarkup(React.createElement(Header, { player }))
  const after = renderToStaticMarkup(React.createElement(Header, { player, careerEconomics: { active: true, view } }))
  const market = (html: string) => html.match(/<dd class="playerHeaderMarketValue">[\s\S]*?<\/dd>/)?.[0]
  assert.equal(market(before), market(after))
  assert(after.includes('2029')); assert(!after.includes('01/01/2029')); assert(!after.includes('Sem cláusula'))
  assert(after.includes('EA SPORTS FC 27'))
})
test('Real principal FC27 salary carries explicit provenance without claiming a real contract', () => {
  for (const locale of ['pt', 'en'] as const) {
    const html = renderToStaticMarkup(React.createElement(Career, { locale, catalogClub: null,
      economics: careerEconomicCells(view, locale, 'REAL'), data: { source: 'verified-real', salary: {
        nature: 'OBSERVED', publicationAllowed: true, amount: 9876, currency: 'EUR', period: 'week', source: 'Verified real' } } }))
    assert(!html.includes('Verified real')); assert(html.includes('2029')); assert(html.includes('EA SPORTS FC 27'))
    assert(html.includes(locale === 'pt' ? 'não é contrato real confirmado' : 'not a verified real contract'))
  }
})

test('existing Game wage is preserved when the player is absent from the save', () => {
  const player = mapDatabasePlayer(catalogPlayer())
  const wage = { playerId: player.id, weeklyEur: 1234, kind: 'ESTIMATE' as const, source: 'FutScout' as const,
    period: null, confidence: 'LOW' as const, contractVerified: false as const }
  const html = renderToStaticMarkup(React.createElement(Header, { player, wage, careerEconomics: { active: true } }))
  assert(html.includes('FutScout')); assert(html.includes('1.234'))
})
