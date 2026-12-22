import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import { catalogPlayer } from '../../fixtures/catalogPlayer'
import { mapDatabasePlayer } from '../../../mappers/mapDatabasePlayer'
import { formatCurrency, formatCompactCurrency } from '../../../utils/formatCurrency'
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
  const market = (html: string) => html.match(/data-economic-field="marketValue">[\s\S]*?<\/dd>/)?.[0]
  assert.ok(market(before))
  assert.equal(market(before), market(after))
  assert(after.includes('2029')); assert(!after.includes('01/01/2029')); assert(!after.includes('Sem cláusula'))
  assert.match(after, /1,2K/); assert.doesNotMatch(after, /EA SPORTS FC 27|\/semana/)
})
test('Real principal FC27 salary keeps the published amount without showing provenance', () => {
  for (const locale of ['pt', 'en'] as const) {
    const html = renderToStaticMarkup(React.createElement(Career, { locale, catalogClub: null,
      economics: careerEconomicCells(view, locale, 'REAL'), data: { source: 'verified-real', salary: {
        nature: 'OBSERVED', publicationAllowed: true, amount: 9876, currency: 'EUR', period: 'week', source: 'Verified real' } } }))
    assert.match(html, /2029/); assert.match(html, locale === 'pt' ? /1,2K/ : /1\.2K/)
    assert.doesNotMatch(html, /Verified real|EA SPORTS FC 27|\/(?:semana|week)/)
  }
})

test('existing Game wage is preserved when the player is absent from the save', () => {
  const player = mapDatabasePlayer(catalogPlayer())
  const wage = { playerId: player.id, weeklyEur: 1234, kind: 'ESTIMATE' as const, source: 'FutScout' as const,
    period: null, confidence: 'LOW' as const, contractVerified: false as const }
  const html = renderToStaticMarkup(React.createElement(Header, { player, wage, careerEconomics: { active: true } }))
  assert.match(html, /1,2K/); assert.doesNotMatch(html, /FutScout|\/semana|economicDetails/)
})

test('Game keeps the Career contract and keeps the squad year in its source metadata', () => {
  const player = {
    ...mapDatabasePlayer(catalogPlayer()), transferContext: 'GAME' as const,
    nativeGameProfile: {
      eaId: '1', dateOfBirth: '2000-01-01', eaPotential: 80, weightKg: 72, internationalReputation: 2,
      rosterVersion: '1202', rosterContractYear: 2031, gameClub: null,
      gameClubShirtNumber: null, shirtNumberStatus: 'UNKNOWN', goalkeeperGeneralAttributes: null,
    }
  }
  const render = (p: typeof player | (Omit<typeof player, 'transferContext'> & { transferContext: 'REAL' })) =>
    renderToStaticMarkup(React.createElement(Header, { player: p, careerEconomics: { active: true, view } }))
  assert.match(render(player), /2029/)
  assert.doesNotMatch(render(player), /data-squad-contract-year|2031/)
  assert.equal(player.nativeGameProfile.rosterContractYear, 2031)
  assert.doesNotMatch(render({ ...player, nativeGameProfile: { ...player.nativeGameProfile, rosterContractYear: 2029 } }), /data-squad-contract-year/)
  assert.doesNotMatch(render({ ...player, transferContext: 'REAL' }), /data-squad-contract-year/)
})

test('a corroborated weekly roster wage leaves the principal Game wage and Real display unchanged', () => {
  const player = {
    ...mapDatabasePlayer(catalogPlayer()), transferContext: 'GAME' as const,
    nativeGameProfile: {
      eaId: '1', dateOfBirth: '2000-01-01', eaPotential: 80, weightKg: 72, internationalReputation: 2,
      rosterVersion: '1202', rosterWeeklyWageEur: 6923, gameClub: null,
      gameClubShirtNumber: null, shirtNumberStatus: 'UNKNOWN', goalkeeperGeneralAttributes: null,
    }
  }
  const render = (p: typeof player | (Omit<typeof player, 'transferContext'> & { transferContext: 'REAL' })) =>
    renderToStaticMarkup(React.createElement(Header, { player: p, careerEconomics: { active: true, view } }))
  assert.match(render(player), /1,2K/)
  assert.doesNotMatch(render(player), /data-squad-weekly-wage|6,9K/)
  assert.equal(player.nativeGameProfile.rosterWeeklyWageEur, 6923)
  assert.doesNotMatch(render({ ...player, nativeGameProfile: { ...player.nativeGameProfile, rosterWeeklyWageEur: 1234 } }), /data-squad-weekly-wage/)
  assert.doesNotMatch(render({ ...player, transferContext: 'REAL' }), /data-squad-weekly-wage/)
})

test('a verified Career market observation fills the Game gap while the published market value takes precedence', () => {
  const player = {
    ...mapDatabasePlayer(catalogPlayer()), transferContext: 'GAME' as 'GAME' | 'REAL', marketValue: 8800000,
    nativeGameProfile: {
      eaId: '1', dateOfBirth: '2000-01-01', eaPotential: 80, weightKg: 72, internationalReputation: 2,
      rosterVersion: '1202', careerMoney: { MARKET_VALUE: { amount: 3200000, rosterVersion: '1202', currency: 'USD' as const },
        RELEASE_CLAUSE: { amount: 0, rosterVersion: '1202', releaseClauseAbsent: true as const } },
      gameClub: null, gameClubShirtNumber: null, shirtNumberStatus: 'UNKNOWN', goalkeeperGeneralAttributes: null,
    },
  }
  for (const locale of ['pt', 'en'] as const) {
    const render = (transferContext: 'GAME' | 'REAL', marketValue: number | null = player.marketValue) =>
      renderToStaticMarkup(React.createElement(Header, { locale, player: { ...player, marketValue, transferContext } }))
    const game = render('GAME')
    assert(game.includes(formatCompactCurrency(8800000, locale)))
    const observed = formatCompactCurrency(3200000, locale, 'USD')
    assert(observed)
    assert(!game.includes(observed))
    assert(render('GAME', null).includes(observed))
    assert(!render('REAL', null).includes(observed))
    assert.doesNotMatch(game, /data-game-career-money|data-career-clause-absent|data não confirmada|date unverified/)
    assert.equal(player.nativeGameProfile.careerMoney.RELEASE_CLAUSE.releaseClauseAbsent, true)
  }
})
