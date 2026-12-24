import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import { catalogPlayer } from '../../fixtures/catalogPlayer'
import { mapDatabasePlayer } from '../../../mappers/mapDatabasePlayer'
import { formatCompactCurrency, formatCurrency } from '../../../utils/formatCurrency'
import * as fc27 from '../../../lib/fc27Economics'
import * as research from '../../../lib/researchEconomic'
import { visualText } from '../../../lib/i18n/visualRevision'

test('enabled policy preserves an absent-save Game salary while disabled policy retains Production representation', () => {
  const { default: Header } = loadCatalogModule<typeof import('../../../app/components/PlayerHeader')>('app/components/PlayerHeader.tsx', {
    '../../utils/getOverallDifference': { getOverallDifference: () => 0 }, '../../utils/formatCurrency': { formatCurrency },
  })
  const player = { ...mapDatabasePlayer(catalogPlayer()), gameSalaryZero: true }
  const wage = { playerId: player.id, weeklyEur: 1234, kind: 'ESTIMATE' as const, source: 'FutScout' as const,
    period: null, confidence: 'LOW' as const, contractVerified: false as const }
  const active = renderToStaticMarkup(React.createElement(Header, { player, wage, careerEconomics: { active: true } }))
  const inactive = renderToStaticMarkup(React.createElement(Header, { player, wage, careerEconomics: { active: false } }))
  assert.match(active, /1,2K/)
  assert.doesNotMatch(active, /data-game-salary="zeroed"/)
  assert.match(inactive, /data-game-salary="zeroed"/)
})

test('active Game policy does not copy Real contract or clause into an excluded absent-save context', () => {
  const { default: Header } = loadCatalogModule<typeof import('../../../app/components/PlayerHeader')>('app/components/PlayerHeader.tsx', {
    '../../utils/getOverallDifference': { getOverallDifference: () => 0 }, '../../utils/formatCurrency': { formatCurrency },
  })
  const player = { ...mapDatabasePlayer(catalogPlayer()), transferContexts: { game: null, real: null, gameEconomicsZero: true } }
  const economicOverlay = { contract: { until: '2034', precision: 'YEAR' as const },
    clause: { status: 'YES' as const, amount: '1234', currency: 'EUR', conditions: 'REAL_ONLY_CONDITION', validUntil: null } }
  const render = (active: boolean) => renderToStaticMarkup(React.createElement(Header, { player, economicOverlay, careerEconomics: { active } }))
  const field = (html: string, label: string) => [...html.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt><dd[^>]*>([\s\S]*?)<\/dd>/g)].find(m => m[1] === label)?.[2]
  const active = render(true), inactive = render(false)
  assert.equal(field(active, visualText('pt', 'contractUntil')), '—')
  assert.equal(field(active, visualText('pt', 'releaseClause')), '—')
  assert.doesNotMatch(active, /data-game-economics="free-agent-zeroed"/)
  assert.doesNotMatch(active, /REAL_ONLY_CONDITION/)
  assert.equal(field(inactive, visualText('pt', 'contractUntil')), 'Sem contrato de clube')
  assert.equal(field(inactive, visualText('pt', 'releaseClause')), formatCompactCurrency(0, 'pt'))
  assert.match(inactive, /data-game-economics="free-agent-zeroed"/)
  const empty = renderToStaticMarkup(React.createElement(Header, { player, careerEconomics: { active: true } }))
  assert.equal(field(empty, visualText('pt', 'contractUntil')), '—')
  assert.equal(field(empty, visualText('pt', 'releaseClause')), '—')
  const eligible = renderToStaticMarkup(React.createElement(Header, { player: { ...player, transferContexts: undefined }, economicOverlay, careerEconomics: { active: true } }))
  assert.equal(field(eligible, visualText('pt', 'contractUntil')), '2034')
  assert.equal(field(eligible, visualText('pt', 'releaseClause')), formatCompactCurrency(1234, 'pt'))
  assert.doesNotMatch(eligible, /condicional|REAL_ONLY_CONDITION/)
  const fromSave = renderToStaticMarkup(React.createElement(Header, { player, economicOverlay, careerEconomics: { active: true,
    view: { source: 'EA SPORTS FC 27', salary: { amount: 321, currency: 'EUR', period: 'WEEK' }, contractYear: 2030,
      clause: { status: 'UNKNOWN', amount: null, currency: null } } } }))
  assert.match(field(fromSave, visualText('pt', 'contractUntil'))!, /2030/)
  assert.match(field(fromSave, visualText('pt', 'releaseClause'))!, />—<\/span>/)
  assert.doesNotMatch(fromSave, /REAL_ONLY_CONDITION/)
  assert.doesNotMatch(fromSave, /2034/)
})

test('new Real eligibility preserves confirmed contract and clause even outside the old reader ID scope', async () => {
  let oldReads = 0
  const game: fc27.CareerEconomicView = { source: 'EA SPORTS FC 27', salary: { amount: 321, currency: 'EUR', period: 'WEEK' },
    contractYear: 2029, clause: { status: 'YES', amount: 1000, currency: 'EUR' } }
  const approved = { ...fc27.FC27_POLICY, enabled: true, artifactHash: 'a'.repeat(64),
    commercialRights: 'CONFIRMED' as const, rightsEvidence: 'SYNTHETIC_TEST_ONLY' }
  const { default: Component } = loadCatalogModule<typeof import('../../../app/components/PlayerPublishedEconomics')>('app/components/PlayerPublishedEconomics.tsx', {
    'next/server': { connection: async () => {} },
    '../../lib/realEconomicReadGate': { canReadRealEconomics: () => false },
    '../../lib/fc27Economics': { ...fc27, FC27_POLICY: approved },
    '../../lib/researchEconomic': research,
    '../../services/fc27EconomicRead.server': { readFC27Economics: async () => game },
    '../../services/adminEconomic.server': { readManualEconomics: async () => new Map(), manualWage: () => undefined },
    '../../services/researchEconomicRead.server': { readResearchEconomics: async () => {
      oldReads++
      return new Map([['p', { contract: { until: '2034', precision: 'YEAR' },
        clause: { status: 'NO', amount: null, currency: null, conditions: null, validUntil: null } }]])
    } },
  })
  const html = renderToStaticMarkup(await Component({ playerId: 'p', eaId: '123', locale: 'pt' }))
  assert.equal(oldReads, 1)
  assert.match(html, /2034/); assert.doesNotMatch(html, />2029</)
  assert.match(html, /Sem cláusula/); assert.match(html, /321/)
  assert.doesNotMatch(html, /EA SPORTS FC 27|\/semana/)
})
